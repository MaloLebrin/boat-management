import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import AuditLog from '#models/audit_log'
import User from '#models/user'
import UserSession from '#models/user_session'
import AuditLogService from '#services/audit_log_service'
import type EmailQueueService from '#services/email_queue_service'
import UserSessionService from '#services/user_session_service'
import {
  CannotRevokeCurrentSessionError,
  UserSessionNotFoundError,
} from '#exceptions/user_session_errors'
import {
  AUTH_SESSION_RECORD_KEY,
  SESSION_IDLE_DAYS,
  SESSION_RETENTION_DAYS,
  SESSION_TOUCH_INTERVAL_MINUTES,
} from '#shared/constants/auth'
import { DEMO_EMAIL } from '#shared/constants/demo'
import { takeIssuedRememberMeTokenId } from '#utils/tracked_remember_me_tokens_provider'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser } from '#tests/functional/helpers'

/**
 * `UserSessionService` (#885), testé en direct (#1070) : le registre qui
 * permet de lister et de couper les sessions d'un compte. Une erreur ici
 * laisse une session révoquée ouverte — d'où des cas au plus près du service,
 * sans passer par HTTP. Requête et session sont de simples doublures.
 */

const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36'
const WINDOWS_FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0'

interface FakeRequestOptions {
  userAgent?: string | null
  ip?: string
  rememberCookie?: string
}

function fakeRequest(options: FakeRequestOptions = {}) {
  return {
    header: (name: string) =>
      name === 'user-agent'
        ? options.userAgent === undefined
          ? MAC_CHROME
          : options.userAgent
        : null,
    ip: () => options.ip ?? '203.0.113.7',
    encryptedCookie: (name: string) =>
      name === 'remember_web' ? (options.rememberCookie ?? null) : null,
  }
}

function fakeCtx(options: FakeRequestOptions = {}) {
  const store: Record<string, unknown> = {}
  const ctx = {
    request: fakeRequest(options),
    session: {
      get: (key: string) => store[key],
      put: (key: string, value: unknown) => {
        store[key] = value
      },
    },
  }
  return {
    ctx: ctx as unknown as Parameters<UserSessionService['open']>[0],
    store,
  }
}

type SessionRequest = Parameters<UserSessionService['check']>[2]

interface Mailer {
  sent: Array<{ to: string; ipAddress: string | null; browser: string | null }>
  failWith?: Error
}

async function makeService(mailer: Mailer = { sent: [] }) {
  const email = {
    sendNewLogin: async (params: {
      to: string
      ipAddress: string | null
      device: { browser: string | null }
    }) => {
      if (mailer.failWith) throw mailer.failWith
      mailer.sent.push({
        to: params.to,
        ipAddress: params.ipAddress,
        browser: params.device.browser,
      })
    },
  } as unknown as EmailQueueService
  return new UserSessionService(await app.container.make(AuditLogService), email)
}

async function sessionRow(
  user: User,
  overrides: Partial<
    Pick<UserSession, 'lastSeenAt' | 'revokedAt' | 'rememberMeTokenId' | 'userAgent'>
  > = {}
) {
  return UserSession.create({
    id: randomUUID(),
    userId: user.id,
    rememberMeTokenId: null,
    ipAddress: '198.51.100.1',
    userAgent: MAC_CHROME,
    lastSeenAt: DateTime.now(),
    revokedAt: null,
    ...overrides,
  })
}

async function rememberMeToken(user: User) {
  const token = await User.rememberMeTokens.create(user, '30 days')
  // Le provider mémorise l'émission sur l'instance : on l'oublie ici pour que
  // seul le test décide de ce que le service reçoit.
  takeIssuedRememberMeTokenId(user)
  return token
}

async function tokenExists(id: number): Promise<boolean> {
  return (await db.from('remember_me_tokens').where('id', id).first()) !== null
}

test.group('UserSessionService — ouverture', () => {
  test('recense la session et pose son identifiant dans la session', async ({ assert }) => {
    const user = await UserFactory.create()
    const { ctx, store } = fakeCtx({ ip: '203.0.113.9' })
    const service = await makeService()

    await service.open(ctx, user, { notify: true })

    const rows = await UserSession.query().where('userId', user.id)
    assert.lengthOf(rows, 1)
    assert.equal(store[AUTH_SESSION_RECORD_KEY], rows[0].id)
    assert.equal(rows[0].ipAddress, '203.0.113.9')
    assert.equal(rows[0].userAgent, MAC_CHROME)
    assert.isNull(rows[0].revokedAt)
  })

  test('rattache le remember-me émis par le même login', async ({ assert }) => {
    const user = await UserFactory.create()
    const token = await User.rememberMeTokens.create(user, '30 days')
    const service = await makeService()

    await service.open(fakeCtx().ctx, user, { notify: false })

    const row = await UserSession.query().where('userId', user.id).firstOrFail()
    assert.equal(row.rememberMeTokenId, Number(token.identifier))
  })

  test('tronque un user-agent démesuré', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await makeService()

    await service.open(fakeCtx({ userAgent: 'x'.repeat(2000) }).ctx, user, { notify: false })

    const row = await UserSession.query().where('userId', user.id).firstOrFail()
    assert.lengthOf(row.userAgent!, 512)
  })

  test('le compte démo reste hors registre', async ({ assert }) => {
    // Transaction globale de la suite : un autre spec a pu créer le compte démo.
    const demo =
      (await User.findBy('email', DEMO_EMAIL)) ??
      (await UserFactory.merge({ email: DEMO_EMAIL }).create())
    const { ctx, store } = fakeCtx()
    const service = await makeService()

    assert.isFalse(service.isTracked(demo))
    await service.open(ctx, demo, { notify: true })

    assert.lengthOf(await UserSession.query().where('userId', demo.id), 0)
    assert.isUndefined(store[AUTH_SESSION_RECORD_KEY])
    assert.deepEqual(await service.settingsFor(demo, null), {
      sessions: [],
      orphanRememberedCount: 0,
      notifyNewLogin: false,
    })
  })
})

test.group('UserSessionService — alerte nouvel appareil', () => {
  test('première connexion silencieuse, appareil connu silencieux, nouvel appareil alerté', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const mailer: Mailer = { sent: [] }
    const service = await makeService(mailer)

    await service.open(fakeCtx().ctx, user, { notify: true })
    assert.lengthOf(mailer.sent, 0, 'sans historique, tout appareil serait inconnu')

    await service.open(fakeCtx().ctx, user, { notify: true })
    assert.lengthOf(mailer.sent, 0, 'même navigateur, même système')

    await service.open(fakeCtx({ userAgent: WINDOWS_FIREFOX, ip: '192.0.2.4' }).ctx, user, {
      notify: true,
    })
    assert.deepEqual(mailer.sent, [{ to: user.email, ipAddress: '192.0.2.4', browser: 'Firefox' }])
  })

  test('ni alerte sans `notify`, ni pour qui l’a désactivée', async ({ assert }) => {
    const mailer: Mailer = { sent: [] }
    const service = await makeService(mailer)

    const quiet = await UserFactory.create()
    await sessionRow(quiet)
    await service.open(fakeCtx({ userAgent: WINDOWS_FIREFOX }).ctx, quiet, { notify: false })

    const optedOut = await UserFactory.merge({ notifyNewLogin: false }).create()
    await sessionRow(optedOut)
    await service.open(fakeCtx({ userAgent: WINDOWS_FIREFOX }).ctx, optedOut, { notify: true })

    assert.lengthOf(mailer.sent, 0)
    assert.lengthOf(await UserSession.query().where('userId', optedOut.id), 2)
  })

  test('un e-mail en échec n’empêche pas la connexion', async ({ assert }) => {
    const user = await UserFactory.create()
    await sessionRow(user)
    const service = await makeService({ sent: [], failWith: new Error('SMTP down') })

    await service.open(fakeCtx({ userAgent: WINDOWS_FIREFOX }).ctx, user, { notify: true })

    assert.lengthOf(await UserSession.query().where('userId', user.id), 2)
  })
})

test.group('UserSessionService — adoption d’une session sans ligne', () => {
  test('une session restaurée par remember-me reprend la ligne de ce jeton', async ({ assert }) => {
    const user = await UserFactory.create()
    const token = await rememberMeToken(user)
    const existing = await sessionRow(user, {
      rememberMeTokenId: Number(token.identifier),
      lastSeenAt: DateTime.now().minus({ days: 3 }),
    })
    const { ctx, store } = fakeCtx({
      rememberCookie: token.value!.release(),
      ip: '192.0.2.50',
    })
    const service = await makeService()

    await service.adopt(ctx, user)

    assert.equal(store[AUTH_SESSION_RECORD_KEY], existing.id)
    assert.lengthOf(await UserSession.query().where('userId', user.id), 1)
    await existing.refresh()
    assert.equal(existing.ipAddress, '192.0.2.50')
    assert.isAbove(existing.lastSeenAt.toMillis(), DateTime.now().minus({ minutes: 1 }).toMillis())
  })

  test('le remember-me d’un autre compte ne rattache rien : nouvelle ligne', async ({ assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const foreignToken = await rememberMeToken(other)
    await sessionRow(other, { rememberMeTokenId: Number(foreignToken.identifier) })
    const { ctx, store } = fakeCtx({ rememberCookie: foreignToken.value!.release() })
    const service = await makeService()

    await service.adopt(ctx, user)

    const row = await UserSession.query().where('userId', user.id).firstOrFail()
    assert.equal(store[AUTH_SESSION_RECORD_KEY], row.id)
    assert.isNull(row.rememberMeTokenId)
  })
})

test.group('UserSessionService — contrôle à chaque requête', () => {
  test('ligne absente ou révoquée : révoquée ; ligne d’un autre compte : étrangère', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const revoked = await sessionRow(user, { revokedAt: DateTime.now() })
    const foreign = await sessionRow(other)
    const service = await makeService()
    const request = fakeRequest() as unknown as SessionRequest

    assert.equal(await service.check(randomUUID(), user.id, request), 'revoked')
    assert.equal(await service.check(revoked.id, user.id, request), 'revoked')
    assert.equal(await service.check(foreign.id, user.id, request), 'foreign')
  })

  test('`last_seen_at` n’est réécrit qu’une fois par intervalle', async ({ assert }) => {
    const user = await UserFactory.create()
    const recentSeen = DateTime.now().minus({ minutes: SESSION_TOUCH_INTERVAL_MINUTES - 5 })
    const recent = await sessionRow(user, { lastSeenAt: recentSeen })
    const stale = await sessionRow(user, {
      lastSeenAt: DateTime.now().minus({ minutes: SESSION_TOUCH_INTERVAL_MINUTES + 5 }),
    })
    const service = await makeService()
    const request = fakeRequest({ ip: '192.0.2.99' }) as unknown as SessionRequest

    assert.equal(await service.check(recent.id, user.id, request), 'active')
    assert.equal(await service.check(stale.id, user.id, request), 'active')

    await recent.refresh()
    await stale.refresh()
    assert.equal(recent.ipAddress, '198.51.100.1', 'pas de réécriture dans l’intervalle')
    assert.equal(recent.lastSeenAt.toSeconds(), recentSeen.toSeconds())
    assert.equal(stale.ipAddress, '192.0.2.99')
  })

  test('déconnexion : la ligne est close une fois, pas supprimée', async ({ assert }) => {
    const user = await UserFactory.create()
    const row = await sessionRow(user)
    const service = await makeService()

    await service.end(null)
    await service.end(row.id)
    await row.refresh()
    const closedAt = row.revokedAt!.toMillis()

    await service.end(row.id)
    await row.refresh()
    assert.equal(row.revokedAt!.toMillis(), closedAt, 'idempotent')
  })
})

test.group('UserSessionService — liste des sessions actives', () => {
  test('exclut révoquées et inactives, garde celles qu’un remember-me valide rouvrira', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const token = await rememberMeToken(user)
    const current = await sessionRow(user)
    await sessionRow(user, { revokedAt: DateTime.now() })
    await sessionRow(user, { lastSeenAt: DateTime.now().minus({ days: SESSION_IDLE_DAYS + 1 }) })
    const remembered = await sessionRow(user, {
      lastSeenAt: DateTime.now().minus({ days: SESSION_IDLE_DAYS + 1 }),
      rememberMeTokenId: Number(token.identifier),
      userAgent: WINDOWS_FIREFOX,
    })
    await sessionRow(await UserFactory.create())
    const service = await makeService()

    const rows = await service.listActive(user.id, current.id)

    assert.deepEqual(
      rows.map((row) => [row.id, row.isCurrent, row.remembered]),
      [
        [current.id, true, false],
        [remembered.id, false, true],
      ]
    )
    assert.equal(rows[1].device.browser, 'Firefox')
  })
})

test.group('UserSessionService — révocations', () => {
  test('révoquer une session coupe aussi son remember-me et se journalise', async ({ assert }) => {
    const user = await createAdminUser()
    const token = await rememberMeToken(user)
    const target = await sessionRow(user, { rememberMeTokenId: Number(token.identifier) })
    const current = await sessionRow(user)
    const service = await makeService()

    await service.revoke(user, target.id, current.id)

    await target.refresh()
    assert.isNotNull(target.revokedAt)
    assert.isFalse(await tokenExists(Number(token.identifier)))
    const log = await AuditLog.query()
      .where('action', 'auth.session_revoked')
      .where('userId', user.id)
      .firstOrFail()
    assert.equal(log.organizationId, user.organizationId)
  })

  test('refus : la session courante, celle d’un autre compte, une session déjà close', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const current = await sessionRow(user)
    const foreign = await sessionRow(other)
    const closed = await sessionRow(user, { revokedAt: DateTime.now() })
    const service = await makeService()

    await assert.rejects(
      () => service.revoke(user, current.id, current.id),
      CannotRevokeCurrentSessionError
    )
    await assert.rejects(
      () => service.revoke(user, foreign.id, current.id),
      UserSessionNotFoundError
    )
    await assert.rejects(
      () => service.revoke(user, closed.id, current.id),
      UserSessionNotFoundError
    )

    await foreign.refresh()
    assert.isNull(foreign.revokedAt)
  })

  test('« partout sauf ici » : autres lignes et autres jetons coupés, le courant gardé', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const keptToken = await rememberMeToken(user)
    const otherToken = await rememberMeToken(user)
    const orphanToken = await rememberMeToken(user)
    const current = await sessionRow(user, { rememberMeTokenId: Number(keptToken.identifier) })
    const elsewhere = await sessionRow(user, { rememberMeTokenId: Number(otherToken.identifier) })
    const bystander = await sessionRow(await UserFactory.create())
    const before = DateTime.now()
    const service = await makeService()

    const validAfter = await service.revokeOthers(user, current.id)

    await current.refresh()
    await elsewhere.refresh()
    await bystander.refresh()
    assert.isNull(current.revokedAt)
    assert.isNotNull(elsewhere.revokedAt)
    assert.isNull(bystander.revokedAt, 'un autre compte n’est jamais touché')
    assert.isTrue(await tokenExists(Number(keptToken.identifier)))
    assert.isFalse(await tokenExists(Number(otherToken.identifier)))
    assert.isFalse(await tokenExists(Number(orphanToken.identifier)))

    await user.refresh()
    assert.isAtLeast(validAfter.toMillis(), before.toMillis())
    assert.equal(user.sessionsValidAfter!.toSeconds(), validAfter.toSeconds())

    const log = await AuditLog.query()
      .where('action', 'auth.logout_all')
      .where('userId', user.id)
      .firstOrFail()
    assert.equal(log.metadata?.sessions, 1)
  })

  test('remember-me orphelins : seuls ceux sans ligne active sont coupés', async ({ assert }) => {
    const user = await UserFactory.create()
    const linked = await rememberMeToken(user)
    const orphan = await rememberMeToken(user)
    await sessionRow(user, { rememberMeTokenId: Number(linked.identifier) })
    const service = await makeService()

    const settings = await service.settingsFor(user, null)
    assert.equal(settings.orphanRememberedCount, 1)
    assert.equal(await service.revokeOrphanRememberMeTokens(user), 1)

    assert.isTrue(await tokenExists(Number(linked.identifier)))
    assert.isFalse(await tokenExists(Number(orphan.identifier)))
    assert.equal(await service.revokeOrphanRememberMeTokens(user), 0, 'idempotent')
  })
})

test.group('UserSessionService — purge', () => {
  test('supprime les lignes inactives au-delà de la rétention, garde les autres', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const old = await sessionRow(user, {
      lastSeenAt: DateTime.now().minus({ days: SESSION_RETENTION_DAYS + 1 }),
    })
    const recent = await sessionRow(user, {
      lastSeenAt: DateTime.now().minus({ days: SESSION_RETENTION_DAYS - 1 }),
    })
    const service = await makeService()

    const purged = await service.purgeStale()

    assert.isAtLeast(purged, 1)
    assert.isNull(await UserSession.find(old.id))
    assert.isNotNull(await UserSession.find(recent.id))
  })
})
