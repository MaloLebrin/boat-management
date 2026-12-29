import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import SimulatorFollowUpConsent from '#models/simulator_follow_up_consent'
import QueueDedupKey from '#models/queue_dedup_key'
import type SimulatorLead from '#models/simulator_lead'
import User from '#models/user'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { SimulatorShareFactory } from '#database/factories/simulator_share_factory'
import { UserFactory } from '#database/factories/user_factory'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import { ADMIN_SIMULATOR_LEADS_PER_PAGE } from '#shared/constants/admin'
import type { AdminActionRow, AdminSimulatorLeadsIndexProps } from '#shared/types/admin'
import type { QueueDedupKeyStatus } from '#shared/types/queue'
import type { SimulatorFollowUpStep } from '#shared/types/simulator'
import { createPlatformAdmin } from '#tests/functional/admin/impersonation_helpers'
import { createAdminUser } from '#tests/functional/helpers'
import { confirmedConsent } from '#tests/functional/simulator/helpers'
import { truncateDb } from '#tests/utils/db'
import { simulatorFollowUpKey } from '#utils/simulator_follow_up_sequence'

/** Leads du simulateur au back-office plateforme, et leur export CSV (#1335). */

const PATH = '/admin/simulator-leads'
const EXPORT_PATH = `${PATH}/export`

type Query = Record<string, string | number>

function createLead(over: Partial<SimulatorLead> = {}): Promise<SimulatorLead> {
  return SimulatorLeadFactory.merge(over).create()
}

/** `updated_at` est posé par Lucid à chaque écriture : on date le contact après coup. */
async function contactedAt(lead: SimulatorLead, at: DateTime) {
  await db
    .from('simulator_leads')
    .where('id', lead.id)
    .update({ created_at: at.toJSDate(), updated_at: at.toJSDate() })
}

async function createAccount(email: string, createdAt: DateTime): Promise<User> {
  const user = await UserFactory.merge({ email }).create()
  await User.query().where('id', user.id).update({ created_at: createdAt.toSQL() })
  return user
}

function createKey(step: SimulatorFollowUpStep, consentId: string, status: QueueDedupKeyStatus) {
  return QueueDedupKey.create({
    key: simulatorFollowUpKey(step, consentId),
    jobName: 'SendSimulatorNurturingEmail',
    queue: 'emails',
    status,
  })
}

async function open(client: ApiClient, admin: User, qs: Query = {}) {
  const response = await client.get(PATH).qs(qs).loginAs(admin).withInertia()
  response.assertStatus(200)
  response.assertInertiaComponent('admin/simulator_leads/index')
  return response.inertiaProps as unknown as AdminSimulatorLeadsIndexProps
}

async function emails(client: ApiClient, admin: User, qs: Query) {
  const { leads } = await open(client, admin, qs)
  return leads.data.map((lead) => lead.email).sort()
}

test.group('Admin — leads du simulateur : accès (#1335)', (group) => {
  group.each.setup(() => truncateDb())

  for (const path of [PATH, EXPORT_PATH]) {
    test(`${path} : 404 pour un anonyme et pour un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const anonymous = await client.get(path).redirects(0)
      anonymous.assertStatus(404)
      const orgAdmin = await createAdminUser('enterprise')
      const refused = await client.get(path).loginAs(orgAdmin).redirects(0)
      refused.assertStatus(404)
      assert.lengthOf(await db.from('platform_admin_actions').select('id'), 0)
    })
  }
})

test.group('Admin — leads du simulateur : indicateurs (#1335)', (group) => {
  group.each.setup(() => truncateDb())

  test('sans aucun lead, pas de taux ni de division par zéro', async ({ client, assert }) => {
    const { overview, leads } = await open(client, await createPlatformAdmin())
    assert.deepEqual(overview, {
      total: 0,
      newRecently: 0,
      converted: 0,
      existingCustomers: 0,
      conversionRate: null,
      consented: 0,
      shares: { createdRecently: 0, active: 0 },
    })
    assert.lengthOf(leads.data, 0)
  })

  test('« déjà client » sort du taux ; accords et partages comptés', async ({ client, assert }) => {
    const now = DateTime.now()
    const converted = await createLead({ email: 'converti@example.com' })
    const customer = await createLead({ email: 'client@example.com' })
    const old = await createLead({ email: 'ancien@example.com' })
    await contactedAt(converted, now.minus({ days: 5 }))
    await contactedAt(old, now.minus({ days: 60 }))
    await createAccount('converti@example.com', now.minus({ days: 1 }))
    await createAccount('client@example.com', now.minus({ days: 100 }))

    await confirmedConsent(converted.id)
    const withdrawn = await confirmedConsent(old.id)
    await withdrawn.merge({ withdrawnAt: now }).save()
    await SimulatorFollowUpConsent.create({ simulatorLeadId: customer.id, requestedAt: now })

    await SimulatorShareFactory.create()
    await SimulatorShareFactory.merge({
      createdAt: now.minus({ days: 60 }),
      expiresAt: now.minus({ days: 1 }),
    }).create()

    const { overview } = await open(client, await createPlatformAdmin())
    assert.deepEqual(overview, {
      total: 3,
      newRecently: 2,
      converted: 1,
      existingCustomers: 1,
      conversionRate: 0.5,
      consented: 1,
      shares: { createdRecently: 1, active: 1 },
    })
  })
})

test.group('Admin — leads du simulateur : liste (#1335)', (group) => {
  group.each.setup(() => truncateDb())

  test('rapproche une adresse Gmail, une seule ligne même avec deux comptes', async ({
    client,
    assert,
  }) => {
    const now = DateTime.now()
    // Lead d'avant #1314, enregistré sans points ni suffixe.
    const lead = await createLead({ email: 'jeandupont@gmail.com' })
    await contactedAt(lead, now.minus({ days: 10 }))
    const first = await createAccount('jean.dupont+boat@gmail.com', now.minus({ days: 5 }))
    await createAccount('jean.dupont@gmail.com', now.minus({ days: 2 }))

    const { leads } = await open(client, await createPlatformAdmin())
    assert.lengthOf(leads.data, 1)
    assert.equal(leads.data[0].conversion, 'converted')
    assert.equal(leads.data[0].userId, first.id)
    // La même règle évite de relancer cet inscrit.
    assert.isTrue(await new SimulatorFollowUpService().hasAccount(lead))
  })

  test('un compte anonymisé n’est plus rapproché', async ({ client, assert }) => {
    await createLead({ email: 'parti@example.com' })
    await UserFactory.merge({ email: 'parti@example.com', anonymizedAt: DateTime.now() }).create()
    const { leads } = await open(client, await createPlatformAdmin())
    assert.equal(leads.data[0].conversion, 'notConverted')
    assert.isNull(leads.data[0].userId)
  })

  test('relances du dernier accord, sans l’erreur d’envoi', async ({ client, assert }) => {
    const now = DateTime.now()
    const lead = await createLead()
    const previous = await confirmedConsent(lead.id, now.minus({ days: 40 }))
    await previous.merge({ withdrawnAt: now.minus({ days: 30 }) }).save()
    await createKey('d3', previous.id, 'completed')
    const current = await confirmedConsent(lead.id, now.minus({ days: 4 }))
    const key = await createKey('d3', current.id, 'failed')
    await key.merge({ lastError: 'SMTP secret' }).save()
    await createKey('d7', current.id, 'pending')

    const admin = await createPlatformAdmin()
    const { leads } = await open(client, admin)
    assert.equal(leads.data[0].consent, 'confirmed')
    assert.deepEqual(leads.data[0].reminders, { d3: 'failed', d7: 'scheduled' })
    assert.notInclude(JSON.stringify(leads), 'SMTP secret')

    await new SimulatorFollowUpService().withdraw(lead.id)
    const after = await open(client, admin)
    assert.equal(after.leads.data[0].consent, 'withdrawn')
    assert.deepEqual(after.leads.data[0].reminders, { d3: 'failed', d7: 'notSent' })
  })

  test('chaque filtre et la recherche', async ({ client, assert }) => {
    const now = DateTime.now()
    const a = await createLead({ email: 'a@example.com', boatType: 'rib', locale: 'en' })
    const b = await createLead({ email: 'b_1@example.com', boatType: 'sailboat', locale: 'fr' })
    const c = await createLead({ email: 'c@example.com', boatType: 'sailboat', locale: 'fr' })
    await contactedAt(a, now.minus({ days: 45 }))
    await contactedAt(b, now.minus({ days: 10 }))
    await createAccount('a@example.com', now)
    await createAccount('b_1@example.com', now.minus({ days: 90 }))
    await confirmedConsent(a.id)
    await SimulatorFollowUpConsent.create({ simulatorLeadId: b.id, requestedAt: now })
    const withdrawn = await confirmedConsent(c.id)
    await withdrawn.merge({ withdrawnAt: now }).save()
    await createLead({ email: 'd@example.com', boatType: 'motorboat', locale: 'fr' })

    const admin = await createPlatformAdmin()
    const only = async (qs: Query, names: string[]) =>
      assert.deepEqual(
        await emails(client, admin, qs),
        names.map((name) => `${name}@example.com`),
        JSON.stringify(qs)
      )
    await only({ q: 'B_' }, ['b_1'])
    await only({ q: '%' }, [])
    await only({ period: 'recent' }, ['b_1', 'c', 'd'])
    await only({ boatType: 'sailboat' }, ['b_1', 'c'])
    await only({ locale: 'en' }, ['a'])
    await only({ conversion: 'converted' }, ['a'])
    await only({ conversion: 'existingCustomer' }, ['b_1'])
    await only({ conversion: 'notConverted' }, ['c', 'd'])
    await only({ consent: 'confirmed' }, ['a'])
    await only({ consent: 'pending' }, ['b_1'])
    await only({ consent: 'withdrawn' }, ['c'])
    await only({ consent: 'none' }, ['d'])
    await only({ boatType: 'sailboat', consent: 'withdrawn' }, ['c'])
    await only({ boatType: 'jetski', consent: 'x', period: 'y', locale: 'de' }, [
      'a',
      'b_1',
      'c',
      'd',
    ])
  })

  test('pagine par dernier contact ; au-delà, la dernière page', async ({ client, assert }) => {
    const now = DateTime.now()
    for (let i = 0; i <= ADMIN_SIMULATOR_LEADS_PER_PAGE; i++) {
      const lead = await createLead({ email: `lead-${i}@example.com` })
      await contactedAt(lead, now.minus({ hours: i }))
    }
    const admin = await createPlatformAdmin()
    const first = await open(client, admin)
    assert.lengthOf(first.leads.data, ADMIN_SIMULATOR_LEADS_PER_PAGE)
    assert.equal(first.leads.data[0].email, 'lead-0@example.com')
    assert.equal(first.leads.meta.total, ADMIN_SIMULATOR_LEADS_PER_PAGE + 1)

    const beyond = await open(client, admin, { page: 9 })
    assert.equal(beyond.filters.page, 2)
    assert.deepEqual(
      beyond.leads.data.map((lead) => lead.email),
      [`lead-${ADMIN_SIMULATOR_LEADS_PER_PAGE}@example.com`]
    )
  })
})

test.group('Admin — leads du simulateur : export (#1335)', (group) => {
  group.each.setup(() => truncateDb())

  test('toutes les pages des filtres, consignées au journal sans adresse', async ({
    client,
    assert,
  }) => {
    const count = ADMIN_SIMULATOR_LEADS_PER_PAGE + 2
    for (let i = 0; i < count; i++) {
      await createLead({ email: `lead-${i}@example.com`, boatType: 'rib' })
    }
    await createLead({ email: 'voilier@example.com', boatType: 'sailboat' })

    const admin = await createPlatformAdmin()
    const response = await client
      .get(EXPORT_PATH)
      .qs({ boatType: 'rib', q: 'lead-', page: 2 })
      .loginAs(admin)
    response.assertStatus(200)
    assert.include(response.header('content-type'), 'text/csv')
    assert.match(response.header('content-disposition') ?? '', /simulator-leads_[\d-]+\.csv/)
    const lines = response.text().split('\r\n')
    assert.lengthOf(lines, count + 1)
    assert.notInclude(response.text(), 'voilier@example.com')

    const journal = await db.from('platform_admin_actions').select('*')
    assert.lengthOf(journal, 1)
    assert.containsSubset(journal[0], {
      admin_user_id: admin.id,
      action: 'simulatorLeadsExported',
      target_type: 'simulatorLeads',
      target_id: 'all',
      organization_id: null,
      metadata: { before: null, after: null, count },
    })
    assert.notInclude(JSON.stringify(journal), 'lead-')

    const log = await client.get('/admin/actions').loginAs(admin).withInertia()
    const { data } = log.inertiaProps.actions as { data: AdminActionRow[] }
    assert.equal(data[0].targetLabel, 'Simulator leads')
  })

  test('colonnes traduites, formule neutralisée', async ({ client, assert }) => {
    await createLead({
      email: '=cmd@example.com',
      boatType: 'sailboat',
      lengthM: 9.5,
      hullWear: 'to_replace',
      engineWear: null,
      safetyWear: 'good',
      riggingWear: 'worn',
      winteringZone: 'sea',
      totalMin: 1000,
      totalMax: 2000,
      locale: 'fr',
    })
    const response = await client.get(EXPORT_PATH).loginAs(await createPlatformAdmin())
    const [headers, row] = response
      .text()
      .replace(/^\uFEFF/, '')
      .split('\r\n')
    const today = DateTime.now().toISODate()
    assert.equal(
      headers,
      'email;boat_type;length_m;hull_wear;engine_wear;safety_wear;rigging_wear;wintering_zone;estimate_min;estimate_max;language;first_contact;last_contact;follow_up_consent;follow_up_d3;follow_up_d7;conversion'
    )
    assert.match(
      row,
      new RegExp(
        `^"'=cmd@example.com";Sailboat;9.5;To replace;;Good condition;Worn;[^;.]+;1000;2000;French;${today};${today};Not requested;Not scheduled;Not scheduled;Not converted$`
      )
    )
  })
})
