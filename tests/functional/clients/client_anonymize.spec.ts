import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { MediaFactory } from '#database/factories/media_factory'
import Client from '#models/client'
import Media from '#models/media'
import Organization from '#models/organization'
import InvoiceService from '#services/invoice_service'
import {
  createAdminUser,
  createEnterpriseAdminUser,
  createMemberUser,
} from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import app from '@adonisjs/core/services/app'
import { test } from '@japa/runner'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'

test.group('Client anonymize (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('anonymizes PII, deletes documents and stamps anonymized_at', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      await user.merge({ locale: 'fr' }).save()
      const record = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Alice',
        lastName: 'Martin',
        email: 'alice@example.com',
        phone: '+33100000000',
        address: '1 rue de la Mer',
        navigationPermitNumber: 'ABC123',
        navigationPermitType: 'coastal',
        notes: 'VIP',
        status: 'active',
      })
      await MediaFactory.merge({
        entityType: 'client',
        entityId: record.id,
        kind: 'document',
      }).create()

      const response = await client
        .post(`/clients/${record.id}/anonymize`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', '/clients')

      await record.refresh()
      assert.equal(record.firstName, 'Client')
      assert.equal(record.lastName, 'anonymisé')
      assert.isNull(record.email)
      assert.isNull(record.phone)
      assert.isNull(record.address)
      assert.isNull(record.navigationPermitNumber)
      assert.isNull(record.navigationPermitType)
      assert.isNull(record.notes)
      assert.isNotNull(record.anonymizedAt)

      const remainingDocs = await Media.query()
        .where('entityType', 'client')
        .where('entityId', record.id)
        .count('* as total')
      assert.equal(Number(remainingDocs[0].$extras.total), 0)
    } finally {
      restoreCloudinary()
    }
  })

  test('keeps reservation link but anonymizes the text snapshot', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      await user.merge({ locale: 'fr' }).save()
      const record = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Bob',
        lastName: 'Dylan',
        status: 'active',
      })
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const reservation = await BoatReservationFactory.merge({
        boatId: boat.id,
        organizationId: user.organizationId!,
        clientId: record.id,
        clientName: 'Bob Dylan',
        clientEmail: 'bob@example.com',
        clientPhone: '+33111111111',
      }).create()

      const response = await client
        .post(`/clients/${record.id}/anonymize`)
        .loginAs(user)
        .redirects(0)
      response.assertStatus(302)

      await reservation.refresh()
      assert.equal(reservation.clientId, record.id) // FK preserved
      assert.equal(reservation.clientName, 'Client anonymisé')
      assert.isNull(reservation.clientEmail)
      assert.isNull(reservation.clientPhone)
    } finally {
      restoreCloudinary()
    }
  })

  // Le libellé suit la langue de l'admin qui anonymise (#1192) : il était écrit
  // en français quelle que soit la langue. Un devis né de la réservation en
  // reprend l'instantané.
  for (const { locale, firstName, lastName } of [
    { locale: 'en', firstName: 'Anonymized', lastName: 'client' },
    { locale: 'fr', firstName: 'Client', lastName: 'anonymisé' },
  ]) {
    test(`writes the placeholder name in the admin language (${locale})`, async ({
      client,
      assert,
    }) => {
      swapFakeCloudinary()
      try {
        const user = await createEnterpriseAdminUser()
        await user.merge({ locale }).save()
        const record = await Client.create({
          organizationId: user.organizationId!,
          firstName: 'Bob',
          lastName: 'Dylan',
          email: 'bob@example.com',
          status: 'active',
        })
        const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
        const reservation = await BoatReservationFactory.merge({
          boatId: boat.id,
          organizationId: user.organizationId!,
          clientId: record.id,
          clientName: 'Bob Dylan',
          clientEmail: 'bob@example.com',
        }).create()

        await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

        await record.refresh()
        await reservation.refresh()
        assert.isNotNull(record.anonymizedAt)
        assert.equal(record.firstName, firstName)
        assert.equal(record.lastName, lastName)
        assert.isNull(record.email)
        assert.equal(reservation.clientName, `${firstName} ${lastName}`)
        assert.isNull(reservation.clientEmail)

        const invoiceService = await app.container.make(InvoiceService)
        const org = await Organization.findOrFail(user.organizationId!)
        const quote = await invoiceService.createQuoteFromReservation(org, reservation, {
          lineLabel: 'Charter',
        })
        assert.equal(quote.clientName, `${firstName} ${lastName}`)
      } finally {
        restoreCloudinary()
      }
    })
  }

  // Compte sans langue enregistrée : la requête décide, comme pour l'interface.
  for (const { header, fullName } of [
    { header: 'fr', fullName: 'Client anonymisé' },
    { header: 'en', fullName: 'Anonymized client' },
  ]) {
    test(`falls back to the request language without a saved locale (${header})`, async ({
      client,
      assert,
    }) => {
      swapFakeCloudinary()
      try {
        const user = await createEnterpriseAdminUser()
        await user.merge({ locale: null }).save()
        const record = await Client.create({
          organizationId: user.organizationId!,
          firstName: 'Bob',
          lastName: 'Dylan',
          status: 'active',
        })

        await client
          .post(`/clients/${record.id}/anonymize`)
          .header('accept-language', header)
          .loginAs(user)
          .redirects(0)

        await record.refresh()
        assert.isNotNull(record.anonymizedAt)
        assert.equal(record.fullName, fullName)
      } finally {
        restoreCloudinary()
      }
    })
  }

  test('is idempotent (second call is a no-op)', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      const record = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Carla',
        lastName: 'Bruni',
        status: 'active',
      })

      await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)
      await record.refresh()
      const firstAnonymizedAt = record.anonymizedAt?.toISO()

      const second = await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)
      second.assertStatus(302)

      await record.refresh()
      assert.equal(record.anonymizedAt?.toISO(), firstAnonymizedAt)
    } finally {
      restoreCloudinary()
    }
  })

  test('blocks editing an anonymized client', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      await user.merge({ locale: 'fr' }).save()
      const record = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Denis',
        lastName: 'Brogniart',
        status: 'active',
      })
      await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

      const response = await client
        .put(`/clients/${record.id}`)
        .loginAs(user)
        .form({ firstName: 'Re', lastName: 'Identified' })
        .redirects(0)

      response.assertStatus(302)

      await record.refresh()
      assert.equal(record.firstName, 'Client')
      assert.equal(record.lastName, 'anonymisé')
    } finally {
      restoreCloudinary()
    }
  })

  test('is admin-only (member cannot anonymize)', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const admin = await createEnterpriseAdminUser()
      const user = await createMemberUser(admin.organizationId!)
      const record = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Emma',
        lastName: 'Watson',
        status: 'active',
      })

      await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

      await record.refresh()
      assert.isNull(record.anonymizedAt)
      assert.equal(record.firstName, 'Emma')
    } finally {
      restoreCloudinary()
    }
  })

  test('cannot anonymize a client from another organization (IDOR)', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      const other = await createEnterpriseAdminUser()
      const foreign = await Client.create({
        organizationId: other.organizationId!,
        firstName: 'Foreign',
        lastName: 'Client',
        status: 'active',
      })

      await client.post(`/clients/${foreign.id}/anonymize`).loginAs(user).redirects(0)

      await foreign.refresh()
      assert.isNull(foreign.anonymizedAt)
      assert.equal(foreign.firstName, 'Foreign')
    } finally {
      restoreCloudinary()
    }
  })

  test('non-enterprise org is blocked from anonymize', async ({ client }) => {
    const user = await createAdminUser() // 'pro' plan
    const response = await client.post('/clients/1/anonymize').loginAs(user).redirects(0)
    response.assertStatus(302)
    response.assertHeader('location', '/settings/billing')
  })

  test('unauthenticated user is redirected to login', async ({ client }) => {
    const response = await client.post('/clients/1/anonymize').redirects(0)
    response.assertStatus(302)
    response.assertHeader('location', '/login')
  })

  test('BoatReservation snapshot untouched for other clients', async ({ client, assert }) => {
    swapFakeCloudinary()
    try {
      const user = await createEnterpriseAdminUser()
      const target = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'Target',
        lastName: 'Client',
        status: 'active',
      })
      const bystander = await Client.create({
        organizationId: user.organizationId!,
        firstName: 'By',
        lastName: 'Stander',
        status: 'active',
      })
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const bystanderReservation = await BoatReservationFactory.merge({
        boatId: boat.id,
        organizationId: user.organizationId!,
        clientId: bystander.id,
        clientName: 'By Stander',
      }).create()

      await client.post(`/clients/${target.id}/anonymize`).loginAs(user).redirects(0)

      await bystanderReservation.refresh()
      assert.equal(bystanderReservation.clientName, 'By Stander')
    } finally {
      restoreCloudinary()
    }
  })
})
