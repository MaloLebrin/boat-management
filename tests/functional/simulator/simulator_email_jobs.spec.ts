import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import SendSimulatorNurturingJob from '#jobs/send_simulator_nurturing_job'
import SendSimulatorNurturingEmail, {
  type SendSimulatorNurturingEmailPayload,
} from '#jobs/send_simulator_nurturing_email'
import SendSimulatorReportJob from '#jobs/send_simulator_report_job'
import SendEmail, { type SendEmailPayload } from '#jobs/send_email'
import type QueueDedupService from '#services/queue_dedup_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import { confirmedConsent } from '#tests/functional/simulator/helpers'
import { computeSimulatorCosts } from '#shared/simulator_costs'
import { formatCurrency } from '#shared/helpers/number_format'

/**
 * Les deux emails du simulateur public (rapport immédiat, relances J+3 et J+7)
 * doivent être rédigés — et leurs montants formatés — dans la langue du lead.
 * La relance J+7 formatait ses montants en `fr-FR` quelle que soit la langue.
 */

/** Le corps de l'email au lieu d'une file d'attente : les jobs n'appellent que `enqueueUnique`. */
function fakeDedup<TPayload = SendEmailPayload>() {
  const enqueued: TPayload[] = []
  const dedup = {
    enqueueUnique: async ({ payload }: { payload: TPayload }) => {
      enqueued.push(payload)
    },
  } as unknown as QueueDedupService
  return { dedup, enqueued }
}

/** Les espaces insécables (fines ou non) d'ICU deviennent des espaces simples. */
const ICU_SPACES = new RegExp('[\u00a0\u202f]', 'g')

function plain(value: string): string {
  return value.replace(ICU_SPACES, ' ')
}

/** Programme les relances d'un lead qui a donné son accord, sans les envoyer. */
async function scheduleNurturing(leadId: string) {
  const { dedup, enqueued } = fakeDedup<SendSimulatorNurturingEmailPayload>()
  const consent = await confirmedConsent(leadId)
  const payload = { consentId: consent.id }
  class TestJob extends SendSimulatorNurturingJob {
    get payload() {
      return payload
    }
  }
  await new TestJob(dedup).execute()
  return enqueued
}

/** Exécute les relances programmées et rend les e-mails mis en file. */
async function sendNurturing(scheduled: SendSimulatorNurturingEmailPayload[]) {
  const emails: SendEmailPayload[] = []
  const dispatch = SendEmail.dispatch
  SendEmail.dispatch = (async (payload: SendEmailPayload) => {
    emails.push(payload)
  }) as never
  try {
    for (const payload of scheduled) {
      class TestJob extends SendSimulatorNurturingEmail {
        get payload() {
          return payload
        }
      }
      await new TestJob(
        fakeDedup().dedup,
        new SimulatorFollowUpService(),
        new SimulatorLeadLinkService()
      ).execute()
    }
  } finally {
    SendEmail.dispatch = dispatch
  }
  return emails
}

async function runNurturing(locale: string) {
  const lead = await SimulatorLeadFactory.merge({
    locale,
    totalMin: 1200,
    totalMax: 3400,
  }).create()
  return { lead, enqueued: await sendNurturing(await scheduleNurturing(lead.id)) }
}

async function runReport(locale: string, lengthM = 10) {
  const lead = await SimulatorLeadFactory.merge({
    locale,
    boatType: 'sailboat',
    lengthM,
    engineWear: null,
    riggingWear: 'good',
    hullWear: 'good',
    safetyWear: 'good',
    winteringZone: null,
  }).create()
  const { dedup, enqueued } = fakeDedup()
  const payload = { leadId: lead.id }
  class TestJob extends SendSimulatorReportJob {
    get payload() {
      return payload
    }
  }
  await new TestJob(dedup, new SimulatorLeadLinkService(), new SimulatorFollowUpService()).execute()
  return { lead, enqueued }
}

test.group('Simulateur — relances J+3 / J+7 (SendSimulatorNurturingJob)', (group) => {
  group.each.setup(() => truncateDb())

  test('un lead anglophone reçoit des relances en anglais, montants au format anglais', async ({
    assert,
  }) => {
    const { lead, enqueued } = await runNurturing('en')

    assert.lengthOf(enqueued, 2)
    const [d3, d7] = enqueued
    assert.equal(d3.to, lead.email)
    assert.equal(d3.subject, '3 tips to reduce your boat maintenance costs')
    assert.include(d3.html, 'Anticipate small repairs')
    assert.notInclude(d3.html, 'Anticipe les')

    assert.equal(d7.subject, 'Your maintenance estimate is still here')
    assert.include(plain(d7.text), 'Between €1,200 and €3,400 per year')
    assert.include(plain(d7.html ?? ''), 'between €1,200 and €3,400 per year')
    assert.include(d3.html, 'Track my expenses on FleetAi')
    assert.include(d7.html, 'Create my free account')
    assert.notInclude(d7.html, 'Créer mon compte')
    assert.notInclude(plain(d7.text), '1 200 €')
  })

  test('un lead francophone reçoit des relances en français, montants au format français', async ({
    assert,
  }) => {
    const { enqueued } = await runNurturing('fr')

    const [d3, d7] = enqueued
    assert.equal(d3.subject, "3 conseils pour réduire les coûts d'entretien de ton bateau")
    assert.include(d3.html, 'Anticipe les petites réparations')
    assert.equal(d7.subject, "Ton estimation d'entretien est toujours là")
    assert.include(plain(d7.text), 'Entre 1 200 € et 3 400 € par an')
    assert.include(d3.html, 'Suivre mes dépenses sur FleetAi')
    assert.include(plain(d7.html ?? ''), 'entre 1 200 € et 3 400 € par an')
    assert.include(d7.html, 'Tes données ne seront pas partagées.')
  })

  test('la relance J+7 donne les montants de la dernière simulation', async ({ assert }) => {
    const lead = await SimulatorLeadFactory.merge({
      locale: 'fr',
      totalMin: 1200,
      totalMax: 3400,
    }).create()
    const scheduled = await scheduleNurturing(lead.id)

    // Le visiteur refait une simulation avant l'envoi de la relance.
    await lead.merge({ totalMin: 2500, totalMax: 4100 }).save()
    const [, d7] = await sendNurturing(scheduled)

    assert.include(plain(d7.text), 'Entre 2 500 € et 4 100 € par an')
    assert.notInclude(plain(d7.html ?? ''), '1 200 €')
  })

  test('un lead supprimé entre-temps ne reçoit plus de relance', async ({ assert }) => {
    const lead = await SimulatorLeadFactory.create()
    const scheduled = await scheduleNurturing(lead.id)
    await lead.delete()

    assert.lengthOf(scheduled, 2)
    assert.isEmpty(await sendNurturing(scheduled))
  })
})

test.group('Simulateur — rapport (SendSimulatorReportJob)', (group) => {
  group.each.setup(() => truncateDb())

  test('le rapport suit la langue du lead : libellés et montants', async ({ assert }) => {
    const en = await runReport('en')
    const fr = await runReport('fr')

    assert.lengthOf(en.enqueued, 1)
    assert.equal(en.enqueued[0].subject, 'Your boat maintenance estimate — FleetAi')
    assert.include(en.enqueued[0].text, 'The estimated maintenance of your boat')
    assert.include(en.enqueued[0].html, 'Rigging')
    assert.include(en.enqueued[0].html, 'Estimated total')
    assert.include(en.enqueued[0].html, 'Annual cost')
    assert.match(plain(en.enqueued[0].html ?? ''), /€\d{1,3}(,\d{3})*/)

    assert.equal(fr.enqueued[0].subject, "Ton estimation d'entretien bateau — FleetAi")
    assert.include(fr.enqueued[0].html, 'Gréement')
    assert.include(fr.enqueued[0].html, 'Total estimé')
    assert.include(fr.enqueued[0].html, 'Coût annuel')
    assert.notInclude(fr.enqueued[0].html, 'Estimated total')
    assert.match(plain(fr.enqueued[0].html ?? ''), /\d{1,3}( \d{3})* €/)
  })

  test('une longueur décimale garde les montants de sa tranche (#1276)', async ({ assert }) => {
    // 8,5 m relève de la tranche 6–9 m ; arrondie à 9, elle passerait dans la suivante.
    const { enqueued } = await runReport('fr', 8.5)
    const expected = computeSimulatorCosts({
      boatType: 'sailboat',
      lengthM: 8.5,
      yearBuilt: 2010,
      navigationCategory: 'B',
      hasDedicatedEngine: false,
      hullWear: 'good',
      engineWear: null,
      safetyWear: 'good',
      riggingWear: 'good',
    })
    const money = (value: number) => plain(formatCurrency(value, 'fr', { fractionDigits: 0 }))

    assert.lengthOf(enqueued, 1)
    assert.include(plain(enqueued[0].text), money(expected.totalMin))
    assert.include(plain(enqueued[0].text), money(expected.totalMax))
  })
})
