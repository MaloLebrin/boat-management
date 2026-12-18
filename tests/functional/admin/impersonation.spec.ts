import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_EMAIL } from '#shared/constants/demo'
import { IMPERSONATION_SESSION_KEY } from '#shared/constants/impersonation'
import type { PlatformAdminActionType } from '#shared/types/admin'
import type { ImpersonationSessionState } from '#shared/types/impersonation'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Impersonation en lecture seule d'un compte par un admin plateforme (#1141) :
 * garde-fous du démarrage, lecture au nom du compte, refus de toute écriture,
 * expiration, sortie, secrets masqués et journal plateforme.
 */

const flash = (key: string) => i18nManager.locale('en').t(`flash.admin.impersonation.${key}`)

/** Admin plateforme, 2FA active par défaut. */
async function createPlatformAdmin(options: { twoFactor?: boolean } = {}): Promise<User> {
  const admin = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  admin.isPlatformAdmin = true
  await admin.save()
  if (options.twoFactor !== false) {
    await User.query()
      .where('id', admin.id)
      .update({ twoFactorSecret: 'data.secret', twoFactorConfirmedAt: DateTime.now().toSQL() })
    await admin.refresh()
  }
  return admin
}

/** Admin d'organisation : le compte visé, avec son organisation. */
async function createTarget(): Promise<User> {
  const target = await createAdminUser('pro')
  target.email = 'cible@example.com'
  await target.save()
  return target
}

function stateFor(
  admin: User,
  target: User,
  expiresAt: DateTime = DateTime.now().plus({ minutes: 20 })
): Record<string, ImpersonationSessionState> {
  return {
    [IMPERSONATION_SESSION_KEY]: {
      adminUserId: admin.id,
      targetUserId: target.id,
      startedAt: DateTime.now().minus({ minutes: 10 }).toISO()!,
      expiresAt: expiresAt.toISO()!,
    },
  }
}

interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  metadata: { before: unknown; after: unknown }
}

function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'metadata')
    .orderBy('id', 'asc')
}

async function count(table: string, column: string, value: number): Promise<number> {
  const [row] = await db.from(table).where(column, value).count('* as total')
  return Number(row.total)
}

test.group('Impersonation (#1141) : démarrage', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme et un admin d’organisation, sans trace', async ({ client, assert }) => {
    const target = await createTarget()
    const orgAdmin = await createAdminUser('enterprise')

    const anonymous = await client.post(`/admin/users/${target.id}/impersonation`).redirects(0)
    anonymous.assertStatus(404)
    const member = await client
      .post(`/admin/users/${target.id}/impersonation`)
      .loginAs(orgAdmin)
      .redirects(0)
    member.assertStatus(404)
    const exit = await client.delete('/admin/impersonation').loginAs(orgAdmin).redirects(0)
    exit.assertStatus(404)

    assert.lengthOf(await journal(), 0)
  })

  test('démarre : état en session, journal, aucune session ni audit au nom du compte', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post(`/admin/users/${target.id}/impersonation`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/dashboard')
    const state = response.session()[IMPERSONATION_SESSION_KEY] as ImpersonationSessionState
    assert.equal(state.adminUserId, admin.id)
    assert.equal(state.targetUserId, target.id)
    const minutes = DateTime.fromISO(state.expiresAt).diff(DateTime.fromISO(state.startedAt))
    assert.equal(Math.round(minutes.as('minutes')), 30)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userImpersonationStarted')
    assert.equal(rows[0].target_type, 'user')
    assert.equal(rows[0].target_id, String(target.id))
    assert.equal(rows[0].admin_user_id, admin.id)
    assert.deepEqual(rows[0].metadata, { before: null, after: state.expiresAt })

    assert.equal(await count('user_sessions', 'user_id', target.id), 0)
    assert.equal(await count('audit_logs', 'user_id', target.id), 0)
    assert.equal(await count('audit_logs', 'user_id', admin.id), 0)
  })

  const refusals: Array<{
    title: string
    prepare: (admin: User, target: User) => Promise<number>
    flashKey: string
    useAdminFlash?: boolean
  }> = [
    {
      title: 'compte suspendu',
      prepare: async (_admin, target) => {
        target.suspendedAt = DateTime.now()
        await target.save()
        return target.id
      },
      flashKey: 'targetSuspended',
    },
    {
      title: 'compte anonymisé',
      prepare: async (_admin, target) => {
        await User.query().where('id', target.id).update({ anonymizedAt: DateTime.now().toSQL() })
        return target.id
      },
      flashKey: 'flash.admin.userSupport.anonymized',
      useAdminFlash: true,
    },
    {
      title: 'autre admin plateforme',
      prepare: async (_admin, target) => {
        target.isPlatformAdmin = true
        await target.save()
        return target.id
      },
      flashKey: 'targetPlatformAdmin',
    },
    {
      title: 'soi-même',
      prepare: async (admin) => admin.id,
      flashKey: 'targetPlatformAdmin',
    },
    {
      title: 'compte démo',
      prepare: async (_admin, target) => {
        target.email = DEMO_EMAIL
        await target.save()
        return target.id
      },
      flashKey: 'flash.admin.userNotFound',
      useAdminFlash: true,
    },
  ]

  for (const refusal of refusals) {
    test(`refusé : ${refusal.title}, sans trace`, async ({ client, assert }) => {
      const admin = await createPlatformAdmin()
      const target = await createTarget()
      const id = await refusal.prepare(admin, target)

      const response = await client
        .post(`/admin/users/${id}/impersonation`)
        .header('Accept-Language', 'en')
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      const expected = refusal.useAdminFlash
        ? i18nManager.locale('en').t(refusal.flashKey)
        : flash(refusal.flashKey)
      assert.equal(response.flashMessages().error, expected)
      assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])
      assert.lengthOf(await journal(), 0)
    })
  }

  test('refusé : l’admin n’a pas de 2FA active', async ({ client, assert }) => {
    const admin = await createPlatformAdmin({ twoFactor: false })
    const target = await createTarget()

    const response = await client
      .post(`/admin/users/${target.id}/impersonation`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('requiresTwoFactor'))
    assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Impersonation (#1141) : lecture seule', (group) => {
  group.each.setup(() => truncateDb())

  test('l’app est servie au nom du compte, avec la prop du bandeau', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .get('/dashboard')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .withInertia()

    response.assertStatus(200)
    const user = response.inertiaProps.user as { email: string }
    assert.equal(user.email, target.email)
    const banner = response.inertiaProps.impersonation as { userEmail: string; expiresAt: string }
    assert.equal(banner.userEmail, target.email)
    assert.isUndefined(response.inertiaProps.isPlatformAdmin)
    assert.equal(await count('user_sessions', 'user_id', target.id), 0)
  })

  test('toute écriture est refusée, formulaire comme mutation ponctuelle', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const session = stateFor(admin, target)

    const createBoat = await client
      .post('/boats')
      .form({ name: 'Interdit' })
      .header('Accept-Language', 'en')
      .header('referer', '/boats')
      .withSession(session)
      .loginAs(admin)
      .redirects(0)
    createBoat.assertStatus(302)
    createBoat.assertHeader('location', '/boats')
    assert.equal(createBoat.flashMessages().error, flash('readOnly'))
    assert.equal(await count('boats', 'organization_id', target.organizationId!), 0)

    for (const request of [
      client.patch('/notifications/read-all'),
      client.put('/settings/locale').form({ locale: 'fr' }),
      client.delete(`/notifications/1`),
    ]) {
      const refused = await request
        .header('Accept-Language', 'en')
        .withSession(session)
        .loginAs(admin)
        .redirects(0)
      refused.assertStatus(302)
      assert.equal(refused.flashMessages().error, flash('readOnly'))
    }

    await target.refresh()
    assert.notEqual(target.locale, 'fr')
    assert.equal(await count('audit_logs', 'user_id', target.id), 0)
    // L'impersonation continue : seul le journal plateforme a son entrée de début.
    assert.lengthOf(await journal(), 0)
  })

  test('/api : une écriture reçoit un 403 JSON', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post('/api/instruments/ingest')
      .json({ updates: [] })
      .header('Accept-Language', 'en')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(403)
    assert.deepEqual(response.body(), { error: 'forbidden', message: flash('readOnly') })
  })

  test('pas d’imbrication ni de back-office pendant l’impersonation', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const other = await UserFactory.create()
    const session = stateFor(admin, target)

    const backOffice = await client
      .get('/admin/users')
      .withSession(session)
      .loginAs(admin)
      .redirects(0)
    backOffice.assertStatus(404)

    // Le démarrage est une écriture : refusé par la lecture seule, avant même
    // la garde du back-office (qui répondrait 404 au compte substitué).
    const nested = await client
      .post(`/admin/users/${other.id}/impersonation`)
      .header('Accept-Language', 'en')
      .withSession(session)
      .loginAs(admin)
      .redirects(0)
    nested.assertStatus(302)
    assert.equal(nested.flashMessages().error, flash('readOnly'))
    const kept = nested.session()[IMPERSONATION_SESSION_KEY] as ImpersonationSessionState
    assert.equal(kept.targetUserId, target.id)
    assert.lengthOf(await journal(), 0)
  })

  test('écrans qui écrivent ou exportent : refusés même en lecture', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    for (const path of [
      '/settings/me/export',
      '/invoices/export.csv',
      '/settings/billing/online-payments/refresh',
    ]) {
      const response = await client
        .get(path)
        .header('Accept-Language', 'en')
        .withSession(stateFor(admin, target))
        .loginAs(admin)
        .redirects(0)
      response.assertStatus(302)
      response.assertHeader('location', '/dashboard')
      assert.equal(response.flashMessages().error, flash('restrictedPage'))
    }
    assert.equal(await count('audit_logs', 'organization_id', target.organizationId!), 0)
  })

  test('secrets masqués : 2FA en cours d’enrôlement', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    // Enrôlement commencé par l'utilisateur lui-même, pas encore confirmé.
    const start = await client.post('/settings/two-factor').loginAs(target).redirects(0)
    start.assertStatus(302)

    const own = await client.get('/settings/me').loginAs(target).withInertia()
    assert.isNotNull((own.inertiaProps.twoFactor as Record<string, unknown>).pendingSetup)

    const response = await client
      .get('/settings/me')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .withInertia()

    response.assertStatus(200)
    const twoFactor = response.inertiaProps.twoFactor as Record<string, unknown>
    assert.isNull(twoFactor.pendingSetup)
    assert.isNull(twoFactor.recoveryCodes)
  })
})

test.group('Impersonation (#1141) : fin', (group) => {
  group.each.setup(() => truncateDb())

  test('sortie par le bandeau : session admin rendue, fin consignée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .delete('/admin/impersonation')
      .header('Accept-Language', 'en')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(response.flashMessages().success, flash('stopped'))
    assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userImpersonationEnded')
    assert.equal(rows[0].target_id, String(target.id))
    assert.equal(rows[0].metadata.after, 'exited')

    // De retour sur la session admin : le back-office répond.
    const backOffice = await client.get('/admin/users').loginAs(admin)
    backOffice.assertStatus(200)
  })

  test('sortie sans impersonation en cours : refusée sans trace', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .delete('/admin/impersonation')
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('notActive'))
    assert.lengthOf(await journal(), 0)
  })

  test('après 30 minutes : retour à la fiche, fin consignée « expired »', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .get('/dashboard')
      .header('Accept-Language', 'en')
      .withSession(stateFor(admin, target, DateTime.now().minus({ seconds: 1 })))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(response.flashMessages().info, flash('expired'))
    assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])
    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userImpersonationEnded')
    assert.equal(rows[0].metadata.after, 'expired')
  })

  test('une écriture après l’échéance n’est pas jouée non plus', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post('/boats')
      .form({ name: 'Interdit' })
      .withSession(stateFor(admin, target, DateTime.now().minus({ minutes: 1 })))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(await count('boats', 'organization_id', target.organizationId!), 0)
  })

  test('compte suspendu en cours de route : interrompue, consignée « invalidated »', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    target.suspendedAt = DateTime.now()
    await target.save()

    const response = await client
      .get('/dashboard')
      .header('Accept-Language', 'en')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .redirects(0)

    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(response.flashMessages().error, flash('targetIneligible'))
    const rows = await journal()
    assert.equal(rows[0].metadata.after, 'invalidated')
  })

  test('droit admin retiré en cours de route : la requête repart au nom de l’auteur', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const session = stateFor(admin, target)
    admin.isPlatformAdmin = false
    await admin.save()

    const response = await client
      .get('/settings/me')
      .withSession(session)
      .loginAs(admin)
      .withInertia()

    response.assertStatus(200)
    assert.equal((response.inertiaProps.user as { email: string }).email, admin.email)
    assert.isUndefined(response.inertiaProps.impersonation)
    const rows = await journal()
    assert.equal(rows[0].metadata.after, 'invalidated')
  })

  test('déconnexion : fin consignée, aucun audit au nom du compte', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post('/logout')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])
    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].metadata.after, 'logout')
    assert.equal(await count('audit_logs', 'user_id', target.id), 0)
  })

  test('état d’un autre compte dans la session : jeté sans substitution', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const someone = await UserFactory.create()

    const response = await client
      .get('/settings/me')
      .withSession(stateFor(admin, target))
      .loginAs(someone)
      .withInertia()

    response.assertStatus(200)
    assert.equal((response.inertiaProps.user as { email: string }).email, someone.email)
    assert.isUndefined(response.inertiaProps.impersonation)
    assert.lengthOf(await journal(), 0)
  })
})
