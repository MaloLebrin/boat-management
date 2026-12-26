import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import SimulatorLead from '#models/simulator_lead'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import SendSimulatorReportJob from '#jobs/send_simulator_report_job'
import { formatCurrency } from '#shared/helpers/number_format'
import { computeSimulatorCosts } from '#shared/simulator_costs'
import { SIMULATOR_WINTERING_ZONES } from '#shared/types/simulator'
import type { SimulatorBoatInput } from '#shared/types/simulator'
import { truncateDb } from '#tests/utils/db'

const REPORT_SUBJECT = "Ton estimation d'entretien bateau — FleetAi"
const EMAIL = 'skipper@example.com'

/** Les choix du visiteur, tels que la page les passe à `computeSimulatorCosts`. */
const motorboat: SimulatorBoatInput = {
  boatType: 'motorboat',
  lengthM: 8.5,
  yearBuilt: 2015,
  navigationCategory: 'C',
  hasDedicatedEngine: true,
  hullWear: 'worn',
  engineWear: 'good',
  safetyWear: 'new',
  riggingWear: null,
}

const sailboat: SimulatorBoatInput = {
  ...motorboat,
  boatType: 'sailboat',
  riggingWear: 'to_replace',
}

/** Ce que postent `SimulatorCtaCard` et `SimulatorExitIntentModal`. */
function leadPayload(input: SimulatorBoatInput) {
  const { totalMin, totalMax } = computeSimulatorCosts(input)
  return {
    email: EMAIL,
    boatType: input.boatType,
    lengthM: input.lengthM,
    hullWear: input.hullWear,
    engineWear: input.engineWear,
    safetyWear: input.safetyWear,
    riggingWear: input.riggingWear,
    winteringZone: input.winteringZone,
    totalMin,
    totalMax,
    locale: 'fr',
  }
}

/**
 * Montants de l'écran, dans l'ordre de l'e-mail : le total (texte d'aperçu), puis
 * le tableau, chaque catégorie et de nouveau le total.
 */
function screenAmounts(input: SimulatorBoatInput): string[] {
  const { categories, totalMin, totalMax } = computeSimulatorCosts(input)
  return [
    totalMin,
    totalMax,
    ...categories.flatMap((cat) => [cat.minCost, cat.maxCost]),
    totalMin,
    totalMax,
  ].map((value) => plain(formatCurrency(value, 'fr', { fractionDigits: 0 })))
}

/** Les espaces insécables (fines ou non) d'ICU deviennent des espaces simples. */
function plain(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, ' ')
}

function emailAmounts(html: string): string[] {
  return plain(html).match(/\d[\d ]* €/g) ?? []
}

/**
 * Le rapport est recalculé depuis le lead enregistré : tout choix perdu en route
 * y est remplacé par une valeur par défaut, et l'e-mail contredit l'écran (#1277).
 */
test.group('Simulateur — le rapport donne les montants de l’écran (#1277)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => mail.restore())

  for (const winteringZone of SIMULATOR_WINTERING_ZONES) {
    for (const [label, base] of [
      ['bateau à moteur', motorboat],
      ['voilier avec moteur', sailboat],
      ['voilier sans moteur', { ...sailboat, hasDedicatedEngine: false, engineWear: null }],
      ['catamaran avec moteur', { ...sailboat, boatType: 'catamaran' }],
      ['semi-rigide', { ...motorboat, boatType: 'rib' }],
    ] as [string, SimulatorBoatInput][]) {
      test(`${label}, hivernage « ${winteringZone} »`, async ({ client, assert }) => {
        const { messages } = mail.fake()
        const input = { ...base, winteringZone }

        const response = await client.post('/simulator/lead').json(leadPayload(input)).redirects(0)

        response.assertStatus(302)
        const lead = await SimulatorLead.findByOrFail('email', EMAIL)
        assert.equal(lead.winteringZone, winteringZone)

        const report = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
        assert.lengthOf(report, 1)
        const { html } = report[0].toObject().message
        assert.deepEqual(emailAmounts(String(html)), screenAmounts(input))
      })
    }
  }

  test('un hivernage inconnu est refusé, sans enregistrer de lead', async ({ client, assert }) => {
    mail.fake()
    const response = await client
      .post('/simulator/lead')
      .json({ ...leadPayload(motorboat), winteringZone: 'garage' })
      .header('accept', 'application/json')

    response.assertStatus(422)
    assert.isNull(await SimulatorLead.findBy('email', EMAIL))
  })

  test('sans hivernage (page restée ouverte), le lead est accepté', async ({ client, assert }) => {
    mail.fake()
    const response = await client.post('/simulator/lead').json(leadPayload(motorboat)).redirects(0)

    response.assertStatus(302)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    assert.isNull(lead.winteringZone)
  })

  test('un lead ancien, sans hivernage, reçoit son rapport au tarif extérieur', async ({
    assert,
  }) => {
    const { messages } = mail.fake()
    const { boatType, lengthM, hullWear, engineWear, safetyWear, riggingWear } = motorboat
    const lead = await SimulatorLeadFactory.merge({
      email: EMAIL,
      boatType,
      lengthM,
      hullWear,
      engineWear,
      safetyWear,
      riggingWear,
      winteringZone: null,
      locale: 'fr',
    }).create()

    await SendSimulatorReportJob.dispatch({ leadId: lead.id })

    const report = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
    assert.lengthOf(report, 1)
    const { html } = report[0].toObject().message
    assert.deepEqual(
      emailAmounts(String(html)),
      screenAmounts({ ...motorboat, winteringZone: 'outdoor' })
    )
  })
})
