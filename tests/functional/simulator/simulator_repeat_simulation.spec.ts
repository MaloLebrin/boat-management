import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import SimulatorLead from '#models/simulator_lead'
import SendSimulatorReportJob from '#jobs/send_simulator_report_job'
import { truncateDb } from '#tests/utils/db'

const REPORT_SUBJECT = "Ton estimation d'entretien bateau — FleetAi"
const EMAIL = 'skipper@example.com'

const simulation = {
  email: EMAIL,
  boatType: 'motorboat',
  lengthM: 8,
  hullWear: 'good',
  engineWear: 'good',
  safetyWear: 'good',
  riggingWear: null,
  totalMin: 1380,
  totalMax: 1970,
  locale: 'fr',
}

/** La clé de déduplication ne tenait qu'à l'adresse : un seul rapport à vie. */
test.group('Simulateur — nouvelle simulation avec la même adresse (#1310)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => mail.restore())

  test('une simulation différente envoie un nouveau rapport', async ({ client, assert }) => {
    const { messages } = mail.fake()

    await client.post('/simulator/lead').json(simulation).redirects(0)
    await client
      .post('/simulator/lead')
      .json({ ...simulation, lengthM: 11 })
      .redirects(0)

    const reports = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
    assert.lengthOf(reports, 2)
    const [first, second] = reports.map((report) => report.toObject().message.html)
    assert.notEqual(first, second)
  })

  test('la même simulation, le même jour, n’envoie qu’un rapport', async ({ client, assert }) => {
    const { messages } = mail.fake()

    await client.post('/simulator/lead').json(simulation).redirects(0)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    // Un rejeu du job, ou un double envoi du formulaire.
    await SendSimulatorReportJob.dispatch({ leadId: lead.id })

    assert.lengthOf(
      messages.sent((message) => message.hasSubject(REPORT_SUBJECT)),
      1
    )
  })

  test('la même simulation, un autre jour, renvoie le rapport', async ({ client, assert }) => {
    const { messages } = mail.fake()

    await client.post('/simulator/lead').json(simulation).redirects(0)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    await SimulatorLead.query()
      .where('id', lead.id)
      .update({ updatedAt: DateTime.now().plus({ days: 1 }).toSQL() })
    await SendSimulatorReportJob.dispatch({ leadId: lead.id })

    assert.lengthOf(
      messages.sent((message) => message.hasSubject(REPORT_SUBJECT)),
      2
    )
  })

  test('une adresse longue reçoit son rapport', async ({ client, assert }) => {
    const { messages } = mail.fake()
    // La clé portait l'adresse deux fois, dans une colonne de 255 caractères.
    const email = `skipper@${'a'.repeat(60)}.${'b'.repeat(60)}.example.com`

    await client
      .post('/simulator/lead')
      .json({ ...simulation, email })
      .redirects(0)

    assert.lengthOf(
      messages.sent((message) => message.hasSubject(REPORT_SUBJECT)),
      1
    )
  })
})
