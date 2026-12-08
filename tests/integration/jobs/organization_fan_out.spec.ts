import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import GenerateAiSuggestions from '#jobs/generate_ai_suggestions'
import GenerateAiSuggestionsForOrg from '#jobs/generate_ai_suggestions_for_org'
import GenerateMooringContractInvoices from '#jobs/generate_mooring_contract_invoices'
import GenerateMooringContractInvoicesForOrg from '#jobs/generate_mooring_contract_invoices_for_org'
import ScanFleetNotifications from '#jobs/scan_fleet_notifications'
import ScanFleetNotificationsForOrg from '#jobs/scan_fleet_notifications_for_org'
import AiProactiveSuggestionService from '#services/ai_proactive_suggestion_service'
import MooringContractService from '#services/mooring_contract_service'
import NotificationScanService from '#services/notification_scan_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import { OrganizationFactory } from '#database/factories/organization_factory'

/**
 * Fan-out par organisation des jobs quotidiens (#1068).
 *
 * Chaque cron « toutes les organisations » distribue un job unitaire par
 * organisation, sous une clé `<job>:org:<id>:<jour>`. Deux propriétés sont
 * figées ici, pour les trois jobs :
 *
 * 1. une organisation en échec n'empêche pas les autres d'être traitées — et
 *    son échec reste visible sur sa clé (`failed`) ;
 * 2. un second lancement le même jour ne refait rien : aucun appel au service,
 *    aucune clé nouvelle.
 *
 * La file est `sync` en test : `dispatch` exécute le job unitaire sur place,
 * retries compris, puis appelle `failed()`. C'est le chemin réel du job, pas
 * une simulation.
 *
 * Les services métier sont remplacés par des doubles : leur contenu est
 * couvert ailleurs (`notifications/scan.spec.ts`,
 * `ai_proactive_suggestion_service.spec.ts`,
 * `generate_mooring_contract_invoices.spec.ts`). Les organisations sont de
 * vraies lignes, pour que leurs identifiants — donc leurs clés — ne croisent
 * pas celles d'un autre test de la suite (transaction globale partagée).
 */

interface Scenario {
  name: string
  jobKey: string
  dispatcher: { execute(): Promise<void> }
  /** Appels reçus par le service, par organisation. */
  calls: number[]
}

/**
 * Remplace le service du job par un double : il liste `organizationIds`,
 * échoue sur `failingId` et enregistre chaque organisation traitée.
 */
async function scenario(
  kind: 'scan' | 'ai' | 'mooring',
  organizationIds: number[],
  failingId: number
): Promise<Scenario> {
  const calls: number[] = []
  const work = async (organizationId?: number) => {
    calls.push(organizationId!)
    if (organizationId === failingId) throw new Error(`org ${failingId} cassée`)
    return 0
  }
  const list = async () => organizationIds

  if (kind === 'scan') {
    app.container.swap(
      NotificationScanService,
      () => ({ organizationIds: list, run: work }) as unknown as NotificationScanService
    )
    return {
      name: 'scan',
      jobKey: 'scan_fleet_notifications',
      dispatcher: await app.container.make(ScanFleetNotifications),
      calls,
    }
  }
  if (kind === 'ai') {
    app.container.swap(
      AiProactiveSuggestionService,
      () => ({ organizationIds: list, run: work }) as unknown as AiProactiveSuggestionService
    )
    return {
      name: 'ai',
      jobKey: 'generate_ai_suggestions',
      dispatcher: await app.container.make(GenerateAiSuggestions),
      calls,
    }
  }
  app.container.swap(
    MooringContractService,
    () =>
      ({
        dueOrganizationIds: list,
        invoiceDueContracts: (_day: string, _i18n: unknown, organizationId?: number) =>
          work(organizationId),
      }) as unknown as MooringContractService
  )
  return {
    name: 'mooring',
    jobKey: 'generate_mooring_contract_invoices',
    dispatcher: await app.container.make(GenerateMooringContractInvoices),
    calls,
  }
}

async function statusOf(jobKey: string, organizationId: number) {
  const fanOut = await app.container.make(OrganizationJobFanOutService)
  const row = await QueueDedupKey.find(fanOut.dedupKey(jobKey, organizationId, fanOut.today()))
  return row?.status ?? null
}

const KINDS = ['scan', 'ai', 'mooring'] as const

test.group('Daily jobs fan out per organization (#1068)', (group) => {
  group.each.teardown(() => {
    app.container.restore(NotificationScanService)
    app.container.restore(AiProactiveSuggestionService)
    app.container.restore(MooringContractService)
  })

  test('{$self} — a failing organization does not stop the others')
    .with(KINDS)
    .run(async ({ assert }, kind) => {
      const [broken, healthy] = await OrganizationFactory.createMany(2)
      const s = await scenario(kind, [broken.id, healthy.id], broken.id)

      // Le distributeur ne remonte pas l'échec d'une organisation : il n'a
      // fait que mettre en file.
      await s.dispatcher.execute()

      assert.include(s.calls, healthy.id, 'l’organisation saine n’a pas été traitée')
      assert.equal(await statusOf(s.jobKey, healthy.id), QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
      assert.equal(await statusOf(s.jobKey, broken.id), QUEUE_DEDUP_KEY_STATUSES.FAILED)
      // La clé garde la cause, pas le « max attempts » générique de la file.
      const fanOut = await app.container.make(OrganizationJobFanOutService)
      const failed = await QueueDedupKey.findOrFail(
        fanOut.dedupKey(s.jobKey, broken.id, fanOut.today())
      )
      assert.equal(failed.lastError, `org ${broken.id} cassée`)
    })

  test('{$self} — a second dispatch the same day does nothing')
    .with(KINDS)
    .run(async ({ assert }, kind) => {
      const [broken, healthy] = await OrganizationFactory.createMany(2)
      const s = await scenario(kind, [broken.id, healthy.id], broken.id)

      await s.dispatcher.execute()
      const callsAfterFirst = s.calls.length
      const keysAfterFirst = await QueueDedupKey.query().where('key', 'like', `${s.jobKey}:%`)

      await s.dispatcher.execute()

      // Ni l'organisation traitée, ni celle en échec ne repassent : la
      // seconde a ses propres retries, pas ceux d'un nouveau lancement.
      assert.lengthOf(s.calls, callsAfterFirst)
      const keysAfterSecond = await QueueDedupKey.query().where('key', 'like', `${s.jobKey}:%`)
      assert.lengthOf(keysAfterSecond, keysAfterFirst.length)
    })
})

test.group('Organization unit jobs (#1068)', (group) => {
  group.each.teardown(() => {
    app.container.restore(NotificationScanService)
  })

  test('a unit job already completed is not run again when delivered twice', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const runs: number[] = []
    app.container.swap(
      NotificationScanService,
      () =>
        ({
          async run(organizationId: number) {
            runs.push(organizationId)
            return { created: 0 }
          },
        }) as unknown as NotificationScanService
    )
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const day = fanOut.today()
    const dedupKey = fanOut.dedupKey('scan_fleet_notifications', org.id, day)
    await fanOut.dispatch({
      jobKey: 'scan_fleet_notifications',
      jobName: 'ScanFleetNotificationsForOrg',
      queue: 'default',
      day,
      organizationIds: [org.id],
      dispatch: async (payload) => {
        await ScanFleetNotificationsForOrg.dispatch(payload)
      },
    })

    // Livraison en double du même job (redémarrage d'un worker…).
    await ScanFleetNotificationsForOrg.dispatch({ organizationId: org.id, day, dedupKey })

    assert.deepEqual(runs, [org.id])
  })

  test('each unit job hands its organization to its service', async ({ assert, cleanup }) => {
    const org = await OrganizationFactory.create()
    const seen: string[] = []
    app.container.swap(
      AiProactiveSuggestionService,
      () =>
        ({
          async run(organizationId: number) {
            seen.push(`ai:${organizationId}`)
            return {}
          },
        }) as unknown as AiProactiveSuggestionService
    )
    app.container.swap(
      MooringContractService,
      () =>
        ({
          async invoiceDueContracts(day: string, _i18n: unknown, organizationId: number) {
            seen.push(`mooring:${organizationId}:${day}`)
            return 0
          },
        }) as unknown as MooringContractService
    )
    cleanup(() => {
      app.container.restore(AiProactiveSuggestionService)
      app.container.restore(MooringContractService)
    })

    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const day = '2026-02-10'
    for (const [jobKey, dispatch] of [
      ['generate_ai_suggestions', GenerateAiSuggestionsForOrg],
      ['generate_mooring_contract_invoices', GenerateMooringContractInvoicesForOrg],
    ] as const) {
      await fanOut.dispatch({
        jobKey,
        jobName: dispatch.name,
        queue: 'default',
        day,
        organizationIds: [org.id],
        dispatch: async (payload) => {
          await dispatch.dispatch(payload)
        },
      })
    }

    // La facturation garde le jour de la distribution, même rejouée plus tard.
    assert.deepEqual(seen, [`ai:${org.id}`, `mooring:${org.id}:${day}`])
  })
})
