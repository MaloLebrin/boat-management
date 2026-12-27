import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import { BoatDocumentFactory } from '#database/factories/boat_document_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { OrganizationInvitationFactory } from '#database/factories/organization_invitation_factory'
import { UserFactory } from '#database/factories/user_factory'
import type Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import QueueDedupKey from '#models/queue_dedup_key'
import type User from '#models/user'
import UserSession from '#models/user_session'
import LifecycleEmailService from '#services/lifecycle_email_service'
import OrganizationModuleService from '#services/organization_module_service'
import UserSessionService from '#services/user_session_service'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { OrgRole } from '#shared/types/organization'

/**
 * Conseils et relances (#1318) : qui reçoit quoi, quel jour, et une seule fois.
 *
 * L'horloge est fixée dans le passé : la suite partage une transaction, et les
 * comptes créés ailleurs « maintenant » ne tombent dans aucune fenêtre.
 */
const NOW = DateTime.fromISO('2025-06-16T08:00:00', { zone: 'Europe/Paris' })
const TODAY = NOW.startOf('day')

async function service() {
  return app.container.make(LifecycleEmailService)
}

/** Un instant situé `days` jours civils avant l'envoi. */
function daysAgo(days: number, hour = 12) {
  return TODAY.minus({ days }).set({ hour })
}

async function join(user: User, org: Organization, role: OrgRole) {
  await OrganizationMembership.create({ userId: user.id, organizationId: org.id, role })
}

interface AccountOptions {
  user?: Partial<User>
  org?: Partial<Organization>
  role?: OrgRole
}

async function account({ user, org, role = 'admin' }: AccountOptions = {}) {
  const organization = await OrganizationFactory.merge({ plan: 'pro', ...org }).create()
  const created = await UserFactory.merge({
    organizationId: organization.id,
    locale: 'fr',
    ...user,
  }).create()
  await join(created, organization, role)
  return { user: created, org: organization }
}

function signedUp(days: number, options: AccountOptions = {}) {
  return account({ ...options, user: { createdAt: daysAgo(days), ...options.user } })
}

/** Compte ancien, dont la dernière connexion remonte à `days` jours. */
function lastLogin(days: number, options: AccountOptions = {}) {
  return account({
    ...options,
    user: { createdAt: daysAgo(400), lastLoginAt: daysAgo(days), ...options.user },
  })
}

function session(user: User, lastSeenAt: DateTime) {
  return UserSession.create({
    id: randomUUID(),
    userId: user.id,
    rememberMeTokenId: null,
    ipAddress: null,
    userAgent: null,
    lastSeenAt,
    revokedAt: null,
  })
}

test.group('LifecycleEmailService (#1318)', (group) => {
  let messages: ReturnType<typeof mail.fake>['messages']

  group.each.setup(() => {
    messages = mail.fake().messages
    return () => mail.restore()
  })

  async function run(now = NOW) {
    const lifecycle = await service()
    await lifecycle.sendOnboarding(now)
    await lifecycle.sendInactivity(now)
  }

  function mailsTo(user: User) {
    return messages
      .sent()
      .filter((message) => message.hasTo(user.email))
      .map((message) => message.toObject().message)
  }

  function subjectsTo(user: User) {
    return mailsTo(user).map((message) => message.subject)
  }

  // — Après l'inscription —

  test('without a boat: day 1 to 2, then day 7 to 13, nothing in between', async ({ assert }) => {
    const expected: [number, string[]][] = [
      [0, []],
      [1, ['Ajoutez votre premier bateau']],
      [2, ['Ajoutez votre premier bateau']],
      [3, []],
      [6, []],
      [7, ['Votre flotte est encore vide']],
      [13, ['Votre flotte est encore vide']],
    ]
    const accounts = await Promise.all(expected.map(([days]) => signedUp(days)))
    await run()
    for (const [index, [days, subjects]] of expected.entries()) {
      assert.deepEqual(subjectsTo(accounts[index].user), subjects, `jour ${days}`)
    }
  })

  test('counts calendar days: a late-evening signup is on day 1 the next morning', async ({
    assert,
  }) => {
    const { user } = await signedUp(1, { user: { createdAt: daysAgo(1, 23) } })
    await run()
    assert.lengthOf(mailsTo(user), 1)
  })

  test('with a boat and no task: day 3 to 6 only', async ({ assert }) => {
    const days = [2, 3, 6]
    const accounts = await Promise.all(days.map((day) => signedUp(day)))
    for (const { org } of accounts) {
      await BoatFactory.merge({ organizationId: org.id, name: 'Ondine' }).create()
    }
    await run()
    assert.deepEqual(
      accounts.map(({ user }) => subjectsTo(user)),
      [[], ['Planifiez votre première maintenance'], ['Planifiez votre première maintenance']]
    )
    const html = String(mailsTo(accounts[1].user)[0].html)
    assert.include(html, 'Ondine est enregistré')
    assert.include(html, '?tab=maintenance')
  })

  test('a boat with a task needs no nudge', async ({ assert }) => {
    const { user, org } = await signedUp(3)
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()
    await BoatMaintenanceTaskFactory.merge({ boatId: boat.id, organizationId: org.id }).create()
    await run()
    assert.isEmpty(mailsTo(user))
  })

  test('day 7 with a boat: invites the team only when alone and the plan allows it', async ({
    assert,
  }) => {
    const alone = await signedUp(7)
    const starter = await signedUp(7, { org: { plan: 'starter' } })
    const teamed = await signedUp(7)
    const invited = await signedUp(7)
    for (const { org } of [alone, starter, teamed, invited]) {
      await BoatFactory.merge({ organizationId: org.id }).create()
    }
    const mate = await UserFactory.merge({ organizationId: teamed.org.id }).create()
    await join(mate, teamed.org, 'member')
    await OrganizationInvitationFactory.merge({
      organizationId: invited.org.id,
      invitedById: invited.user.id,
      status: 'pending',
      expiresAt: NOW.plus({ days: 3 }),
    }).create()

    await run()

    assert.deepEqual(subjectsTo(alone.user), ['Invitez votre équipe'])
    assert.isEmpty(mailsTo(starter.user))
    assert.isEmpty(mailsTo(teamed.user))
    assert.isEmpty(mailsTo(invited.user))
  })

  test('onboarding is for organization admins only', async ({ assert }) => {
    const { user } = await signedUp(1, { role: 'member' })
    await run()
    assert.isEmpty(mailsTo(user))
  })

  test('each step goes out once, even if its situation changes', async ({ assert }) => {
    const { user, org } = await signedUp(7)
    await run()
    await run()
    assert.lengthOf(mailsTo(user), 1)

    // L'étape J+7 est faite : ajouter un bateau n'ouvre pas une seconde relance.
    await BoatFactory.merge({ organizationId: org.id }).create()
    await run(NOW.plus({ days: 1 }))
    assert.lengthOf(mailsTo(user), 1)
    const key = await QueueDedupKey.find(`lifecycle:${user.id}:onboarding:d7`)
    assert.equal(key?.status, 'completed')
  })

  test('a step already done stays done after an address change', async ({ assert }) => {
    const { user } = await signedUp(1)
    await run()
    await user.merge({ email: `new-${randomUUID()}@example.com` }).save()
    await run(NOW.plus({ days: 1 }))
    assert.isEmpty(mailsTo(user))
  })

  test('an admin of several organizations gets one email, about the current one', async ({
    assert,
  }) => {
    const { user, org } = await signedUp(1)
    const other = await OrganizationFactory.merge({ plan: 'pro' }).create()
    await join(user, other, 'admin')

    await run()

    const mails = mailsTo(user)
    assert.lengthOf(mails, 1)
    assert.include(String(mails[0].text), org.name)
    assert.notInclude(String(mails[0].text), other.name)
  })

  // — Inactivité —

  test('one email per window, silence before 14 days and from 90', async ({ assert }) => {
    const windows: [number, string | null][] = [
      [13, null],
      [14, 'Votre flotte vous attend'],
      [29, 'Votre flotte vous attend'],
      [30, 'Reprenez le suivi de votre flotte'],
      [59, 'Reprenez le suivi de votre flotte'],
      [60, 'Dernière relance avant de vous laisser tranquille'],
      [89, 'Dernière relance avant de vous laisser tranquille'],
      [90, null],
      [300, null],
    ]
    const accounts = await Promise.all(windows.map(([days]) => lastLogin(days)))
    await run()
    for (const [index, [days, subject]] of windows.entries()) {
      assert.deepEqual(subjectsTo(accounts[index].user), subject ? [subject] : [], `jour ${days}`)
    }
  })

  test('without any login, the signup date counts, and the two series never overlap', async ({
    assert,
  }) => {
    const { user } = await signedUp(13)
    await run()
    assert.deepEqual(subjectsTo(user), ['Votre flotte est encore vide'])
    await run(NOW.plus({ days: 1 }))
    assert.deepEqual(subjectsTo(user), ['Votre flotte est encore vide', 'Votre flotte vous attend'])
  })

  test('an active session counts as activity, however old the login is', async ({ assert }) => {
    const active = await lastLogin(45)
    await session(active.user, daysAgo(2))
    // La session la plus récente fait foi, révoquée ou non.
    const away = await lastLogin(85)
    await session(away.user, daysAgo(40))
    await session(away.user, daysAgo(20))

    await run()

    assert.isEmpty(mailsTo(active.user))
    assert.deepEqual(subjectsTo(away.user), ['Votre flotte vous attend'])
    assert.include(String(mailsTo(away.user)[0].text), '27 mai 2025')
  })

  test('purging old sessions does not wake the series up', async ({ assert }) => {
    const { user } = await account({
      user: { createdAt: DateTime.now().minus({ days: 400 }), lastLoginAt: null },
    })
    await session(user, DateTime.now().minus({ days: 91 }))
    const sessions = await app.container.make(UserSessionService)
    await sessions.purgeStale()
    assert.isNull(await UserSession.query().where('userId', user.id).first())

    const lifecycle = await service()
    await lifecycle.sendInactivity()
    assert.isEmpty(mailsTo(user))
  })

  test('a second run sends nothing; a return then a new absence starts over', async ({
    assert,
  }) => {
    const { user } = await lastLogin(14)
    await run()
    await run()
    await run(NOW.plus({ days: 3 }))
    assert.lengthOf(mailsTo(user), 1)

    // Retour trois jours plus tard, puis quatorze jours d'absence.
    await session(user, NOW.plus({ days: 3 }))
    await run(NOW.plus({ days: 16 }))
    assert.lengthOf(mailsTo(user), 1)
    await run(NOW.plus({ days: 17 }))
    assert.deepEqual(subjectsTo(user), ['Votre flotte vous attend', 'Votre flotte vous attend'])
  })

  test('lists what each role may see, and stays short for the others', async ({ assert }) => {
    const { user: admin, org } = await lastLogin(14)
    const modules = await app.container.make(OrganizationModuleService)
    await modules.grantModule(org.id, 'charter')
    const boat = await BoatFactory.merge({ organizationId: org.id, name: 'Ondine' }).create()
    await BoatMaintenanceTaskFactory.merge({
      boatId: boat.id,
      organizationId: org.id,
      title: 'Vidange moteur',
      dueAt: TODAY.minus({ days: 3 }),
    }).create()
    await BoatDocumentFactory.merge({
      boatId: boat.id,
      organizationId: org.id,
      type: 'insurance',
      expiresAt: TODAY.plus({ days: 10 }),
    }).create()
    for (const [clientName, inDays] of [
      ['Camille Martin', 20],
      ['Trop Tard', 45],
    ] as const) {
      await BoatReservationFactory.merge({
        boatId: boat.id,
        organizationId: org.id,
        clientName,
        status: 'confirmed',
        startsAt: TODAY.plus({ days: inDays }),
        endsAt: TODAY.plus({ days: inDays + 2 }),
      }).create()
    }
    const colleague = async (role: OrgRole) => {
      const user = await UserFactory.merge({
        organizationId: org.id,
        locale: 'fr',
        createdAt: daysAgo(400),
        lastLoginAt: daysAgo(14),
      }).create()
      await join(user, org, role)
      return user
    }
    const mechanic = await colleague('mechanic')
    const owner = await colleague('boat_owner')

    await run()

    const [adminMail] = mailsTo(admin)
    assert.equal(adminMail.subject, 'Ce qui vous attend sur votre flotte')
    for (const body of [String(adminMail.html), String(adminMail.text)]) {
      assert.include(body, 'Vidange moteur')
      assert.include(body, '1 tâche en retard')
      assert.include(body, 'Camille Martin')
      assert.include(body, '1 réservation en cours ou à venir sous 30 jours')
      assert.include(body, 'expire le')
      assert.notInclude(body, 'Trop Tard')
    }

    const mechanicText = String(mailsTo(mechanic)[0].text)
    assert.include(mechanicText, 'Vidange moteur')
    assert.notInclude(mechanicText, 'Camille Martin')
    assert.notInclude(mechanicText, 'expire le')

    // Le propriétaire a son portail : rien de la flotte ne sort dans l'e-mail.
    const [ownerMail] = mailsTo(owner)
    assert.equal(ownerMail.subject, 'Votre flotte vous attend')
    assert.notInclude(String(ownerMail.text), 'Ondine')
  })

  // — Destinataires —

  test('skips every account that must not be written to', async ({ assert }) => {
    const users: [string, Partial<User>][] = [
      ['suspendu', { suspendedAt: NOW }],
      ['anonymisé', { anonymizedAt: NOW }],
      ['suppression demandée', { deletionRequestedAt: NOW }],
      ['non vérifié', { emailVerifiedAt: null }],
      ['désabonné', { lifecycleEmails: false }],
    ]
    const excluded: [string, User][] = []
    for (const [label, user] of users) {
      const onboarding = await signedUp(1, { user })
      const inactive = await lastLogin(14, { user })
      excluded.push([`${label} (inscription)`, onboarding.user])
      excluded.push([`${label} (inactivité)`, inactive.user])
    }
    for (const make of [signedUp, lastLogin]) {
      const days = make === signedUp ? 1 : 14
      const leaving = await make(days, { org: { deletionRequestedAt: NOW } })
      excluded.push(['organisation en suppression', leaving.user])
    }
    // La suite partage une transaction : un autre test a pu y laisser la démo.
    await Organization.query().where('slug', DEMO_ORG_SLUG).update({ slug: 'ancienne-demo' })
    await User.query().where('email', DEMO_EMAIL).update({ email: 'ancienne-demo@example.com' })
    const demo = await signedUp(1, { org: { slug: DEMO_ORG_SLUG } })
    excluded.push(['organisation démo', demo.user])
    const demoUser = await lastLogin(14, { user: { email: DEMO_EMAIL } })
    excluded.push(['compte démo', demoUser.user])
    const { user: reachable } = await signedUp(1)

    await run()

    for (const [label, user] of excluded) assert.isEmpty(mailsTo(user), label)
    assert.lengthOf(mailsTo(reachable), 1)
  })

  test('writes in the language of the account, French by default', async ({ assert }) => {
    const english = await signedUp(1, { user: { locale: 'en' } })
    const unset = await signedUp(1, { user: { locale: null } })
    await run()
    assert.deepEqual(subjectsTo(english.user), ['Add your first boat'])
    assert.deepEqual(subjectsTo(unset.user), ['Ajoutez votre premier bateau'])
  })

  test('carries the unsubscribe link in the body and in the headers', async ({ assert }) => {
    const { user } = await signedUp(1)
    await run()
    const [message] = mailsTo(user)
    const headers = JSON.stringify(message.headers)
    assert.match(headers, /List-Unsubscribe".*\/emails\/lifecycle\/unsubscribe\//)
    assert.match(headers, /List-Unsubscribe=One-Click/)
    assert.include(String(message.html), '/emails/lifecycle/unsubscribe/')
    assert.include(String(message.text), '/emails/lifecycle/unsubscribe/')
  })

  test('reports how many emails left per step', async ({ assert }) => {
    await signedUp(1)
    await signedUp(2)
    await lastLogin(60)
    const lifecycle = await service()
    assert.deepEqual(await lifecycle.sendOnboarding(NOW), { d1: 2, d3: 0, d7: 0 })
    assert.deepEqual(await lifecycle.sendInactivity(NOW), { d14: 0, d30: 0, d60: 1 })
  })
})
