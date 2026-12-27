import SimulatorLead from '#models/simulator_lead'
import { truncateDb } from '#tests/utils/db'
import mail from '@adonisjs/mail/services/main'
import { test } from '@japa/runner'

const validPayload = {
  email: 'test@example.com',
  boatType: 'sailboat',
  lengthM: 10,
  hullWear: 'good',
  safetyWear: 'good',
  riggingWear: 'worn',
  totalMin: 3000,
  totalMax: 5000,
  locale: 'fr',
}

test.group('Simulator lead (functional)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
  })
  group.each.teardown(() => mail.restore())

  test('POST /simulator/lead stores lead and redirects back', async ({ client, assert }) => {
    const response = await client.post('/simulator/lead').form(validPayload).redirects(0)

    response.assertStatus(302)

    const lead = await SimulatorLead.findBy('email', 'test@example.com')
    assert.isNotNull(lead)
    assert.equal(lead!.boatType, 'sailboat')
    assert.equal(lead!.totalMin, 3000)
  })

  test('POST /simulator/lead upserts on same email', async ({ client, assert }) => {
    await client.post('/simulator/lead').form(validPayload).redirects(0)
    await client
      .post('/simulator/lead')
      .form({ ...validPayload, totalMin: 4000, totalMax: 6000 })
      .redirects(0)

    const leads = await SimulatorLead.query().where('email', 'test@example.com')
    assert.lengthOf(leads, 1)
    assert.equal(leads[0].totalMin, 4000)
  })

  test('POST /simulator/lead rejects invalid email and creates no record', async ({
    client,
    assert,
  }) => {
    await client.post('/simulator/lead').form({ ...validPayload, email: 'not-an-email' })

    const lead = await SimulatorLead.findBy('email', 'not-an-email')
    assert.isNull(lead)
  })

  /**
   * #1276 — la colonne était un `integer` : 8,5 m répondait 500 et le contact
   * était perdu.
   */
  test('POST /simulator/lead enregistre une longueur de 8,5 m et envoie le rapport', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()

    const response = await client
      .post('/simulator/lead')
      .form({ ...validPayload, lengthM: 8.5 })
      .redirects(0)

    response.assertStatus(302)

    const lead = await SimulatorLead.findByOrFail('email', validPayload.email)
    assert.strictEqual(lead.lengthM, 8.5)
    messages.assertSent(
      (message) =>
        message.hasTo(validPayload.email) &&
        message.hasSubject("Ton estimation d'entretien bateau — FleetAi")
    )
  })

  test('une longueur au centimètre ou au-delà reste exacte', async ({ client, assert }) => {
    await client
      .post('/simulator/lead')
      .form({ ...validPayload, lengthM: 11.995 })
      .redirects(0)

    const lead = await SimulatorLead.findByOrFail('email', validPayload.email)
    // Arrondie à deux décimales, elle passerait dans la tranche « 12-15 ».
    assert.strictEqual(lead.lengthM, 11.995)
  })

  test('une longueur entière reste un nombre entier', async ({ client, assert }) => {
    await client.post('/simulator/lead').form(validPayload).redirects(0)

    const lead = await SimulatorLead.findByOrFail('email', validPayload.email)
    assert.strictEqual(lead.lengthM, 10)
  })

  for (const [label, totals] of [
    ['décimal', { totalMin: 3000.5, totalMax: 5000.5 }],
    ['au-delà de la colonne', { totalMin: 3000, totalMax: 2_147_483_648 }],
  ] as const) {
    test(`un total ${label} est refusé par le validateur, sans 500`, async ({ client, assert }) => {
      const response = await client
        .post('/simulator/lead')
        .json({ ...validPayload, ...totals })
        .header('accept', 'application/json')

      response.assertStatus(422)
      assert.isNull(await SimulatorLead.findBy('email', validPayload.email))
    })
  }
})
