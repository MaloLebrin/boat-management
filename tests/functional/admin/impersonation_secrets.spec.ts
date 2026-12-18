import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import Client from '#models/client'
import CalendarFeed from '#models/calendar_feed'
import Invoice from '#models/invoice'
import Organization from '#models/organization'
import { BoatFactory } from '#database/factories/boat_factory'
import DataEncryptionService from '#services/data_encryption_service'
import {
  IMPERSONATION_MASKED_TOKEN,
  IMPERSONATION_SESSION_KEY,
} from '#shared/constants/impersonation'
import type { CalendarFeedRow } from '#shared/types/calendar_sync'
import type { InstrumentsTabProps } from '#shared/types/instruments'
import { createCharterAdminUser, createEnterpriseAdminUser } from '#tests/functional/helpers'
import { asInstrumentsReload, boatWithSource } from '#tests/functional/instruments/helpers'
import {
  count,
  createPlatformAdmin,
  createTarget,
  flash,
  journal,
  stateFor,
} from '#tests/functional/admin/impersonation_helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Impersonation en lecture seule (#1141) : secrets masqués sur les écrans qui
 * les montrent, lectures refusées même en `HEAD` et fin consignée une seule
 * fois. Le bandeau sur les autres layouts : `tests/inertia/impersonation_layouts.spec.ts`.
 */

const SIGNALK_TOKEN = 'sk-readonly-token-123'
const FEED_TOKEN = 'f'.repeat(43)
const PAYMENT_TOKEN = 'tok_public_impersonation'

test.group('Impersonation (#1141) : secrets masqués', (group) => {
  group.each.setup(() => truncateDb())

  test('jeton Signal K : révélé au compte, jamais à l’admin qui le consulte', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const { boat, source } = await boatWithSource(target)
    const encryption = await app.container.make(DataEncryptionService)
    source!.tokenEncrypted = encryption.encrypt(SIGNALK_TOKEN)
    await source!.save()

    const own = await asInstrumentsReload(client.get(`/boats/${boat.id}`).loginAs(target))
    const ownProps = own.inertiaProps as { instruments: InstrumentsTabProps }
    assert.equal(ownProps.instruments.source?.token, SIGNALK_TOKEN)

    const response = await asInstrumentsReload(
      client.get(`/boats/${boat.id}`).withSession(stateFor(admin, target)).loginAs(admin)
    )

    response.assertStatus(200)
    const props = response.inertiaProps as { instruments: InstrumentsTabProps }
    assert.isTrue(props.instruments.source?.hasToken)
    assert.notInclude(JSON.stringify(response.inertiaProps), SIGNALK_TOKEN)
    // L'écran garde sa forme : les capacités du compte ne changent pas.
    assert.deepEqual(props.instruments.can, { manage: true, ingest: true })
  })

  test('flux iCal : URL de flotte et URL du bateau sans leur jeton', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget(createCharterAdminUser)
    const boat = await BoatFactory.merge({ organizationId: target.organizationId! }).create()
    await CalendarFeed.create({
      organizationId: target.organizationId!,
      boatId: null,
      token: FEED_TOKEN,
    })
    await CalendarFeed.create({
      organizationId: target.organizationId!,
      boatId: boat.id,
      token: 'g'.repeat(43),
    })
    const session = stateFor(admin, target)

    const fleet = await client
      .get('/reservations')
      .withSession(session)
      .loginAs(admin)
      .withInertia()
    fleet.assertStatus(200)
    const fleetFeed = fleet.inertiaProps.fleetCalendarFeed as CalendarFeedRow
    assert.match(fleetFeed.url, new RegExp(`/calendar/${IMPERSONATION_MASKED_TOKEN}\\.ics$`))
    assert.match(fleetFeed.webcalUrl, /^webcal:\/\//)
    assert.notInclude(JSON.stringify(fleet.inertiaProps), FEED_TOKEN)

    const perBoat = await client
      .get(`/boats/${boat.id}/reservations`)
      .withSession(session)
      .loginAs(admin)
      .withInertia()
    perBoat.assertStatus(200)
    const calendarSync = perBoat.inertiaProps.calendarSync as { feed: CalendarFeedRow }
    assert.match(
      calendarSync.feed.url,
      new RegExp(`/calendar/${IMPERSONATION_MASKED_TOKEN}\\.ics$`)
    )
    assert.notInclude(JSON.stringify(perBoat.inertiaProps), 'g'.repeat(43))
  })

  test('lien de paiement d’une facture : présent, mais sans son jeton', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    // Facturation : plan Entreprise, comme `tests/functional/invoices/online_payment.spec.ts`.
    const target = await createTarget(createEnterpriseAdminUser)
    const org = await Organization.findOrFail(target.organizationId)
    org.stripeConnectAccountId = `acct_${org.id}`
    org.stripeConnectChargesEnabled = true
    org.stripeConnectDetailsSubmitted = true
    await org.save()
    const customer = await Client.create({
      organizationId: org.id,
      firstName: 'Alice',
      lastName: 'Martin',
      email: 'alice@example.com',
      status: 'active',
    })
    const invoice = await Invoice.create({
      organizationId: org.id,
      clientId: customer.id,
      kind: 'invoice',
      number: 'FAC-000001',
      clientName: 'Alice Martin',
      status: 'sent',
      issuedAt: DateTime.fromISO('2026-07-05'),
      dueAt: DateTime.fromISO('2026-08-05'),
      subtotal: '100.00',
      taxRate: '20.00',
      taxAmount: '20.00',
      total: '120.00',
      currency: 'EUR',
      paymentToken: PAYMENT_TOKEN,
    })

    const own = await client.get(`/invoices/${invoice.id}`).loginAs(target).withInertia()
    const ownInvoice = own.inertiaProps.invoice as { onlinePaymentUrl: string | null }
    assert.match(ownInvoice.onlinePaymentUrl ?? '', new RegExp(`/pay/${PAYMENT_TOKEN}$`))

    const response = await client
      .get(`/invoices/${invoice.id}`)
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .withInertia()

    response.assertStatus(200)
    const shown = response.inertiaProps.invoice as { onlinePaymentUrl: string | null }
    assert.match(shown.onlinePaymentUrl ?? '', new RegExp(`/pay/${IMPERSONATION_MASKED_TOKEN}$`))
    assert.notInclude(JSON.stringify(response.inertiaProps), PAYMENT_TOKEN)
  })
})

test.group('Impersonation (#1141) : lectures refusées', (group) => {
  group.each.setup(() => truncateDb())

  test('HEAD sur un écran refusé : même refus qu’en GET, le handler ne tourne pas', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .head('/settings/me/export')
      .withSession(stateFor(admin, target))
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/dashboard')
    assert.equal(await count('audit_logs', 'organization_id', target.organizationId!), 0)
  })

  /**
   * Le routeur sert `/settings/me/export/` comme `/settings/me/export` : le
   * refus porte sur la route résolue, pas sur l'écriture de l'URL.
   */
  for (const [method, path] of [
    ['get', '/settings/me/export/'],
    ['head', '/settings/me/export/'],
    ['get', '/maintenance/history.csv/'],
    ['get', '/settings/me/export?download=1'],
  ] as const) {
    test(`${method.toUpperCase()} ${path} : variante d’URL refusée comme le chemin exact`, async ({
      client,
      assert,
    }) => {
      const admin = await createPlatformAdmin()
      const target = await createTarget()

      const response = await client[method](path)
        .withSession(stateFor(admin, target))
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', '/dashboard')
      assert.isUndefined(response.header('content-disposition'))
      assert.equal(await count('audit_logs', 'organization_id', target.organizationId!), 0)
    })
  }
})

test.group('Impersonation (#1141) : fin consignée une seule fois', (group) => {
  group.each.setup(() => truncateDb())

  test('deux requêtes simultanées après l’échéance : une seule entrée de fin', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    // Même état pour les deux requêtes, comme deux onglets d'un même navigateur.
    const session = stateFor(admin, target, DateTime.now().minus({ seconds: 1 }))

    const responses = await Promise.all(
      [0, 1, 2].map(() =>
        client
          .get('/dashboard')
          .header('Accept-Language', 'en')
          .withSession(session)
          .loginAs(admin)
          .redirects(0)
      )
    )

    for (const response of responses) {
      response.assertStatus(302)
      response.assertHeader('location', `/admin/users/${target.id}`)
      assert.equal(response.flashMessages().info, flash('expired'))
      assert.isUndefined(response.session()[IMPERSONATION_SESSION_KEY])
    }
    const rows = await journal()
    const ended = rows.filter((row) => row.action === 'userImpersonationEnded')
    assert.lengthOf(ended, 1)
    assert.equal(ended[0].metadata.after, 'expired')
  })

  test('état rejoué après une sortie : pas de seconde entrée de fin', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    const session = stateFor(admin, target)

    const exit = await client
      .delete('/admin/impersonation')
      .withSession(session)
      .loginAs(admin)
      .redirects(0)
    exit.assertStatus(302)

    // Ancien cookie rejoué (autre onglet resté ouvert) : la sortie déjà
    // consignée n'est pas réécrite.
    await client.delete('/admin/impersonation').withSession(session).loginAs(admin).redirects(0)

    const rows = await journal()
    const ended = rows.filter((row) => row.action === 'userImpersonationEnded')
    assert.lengthOf(ended, 1)
    assert.equal(ended[0].metadata.after, 'exited')
  })
})
