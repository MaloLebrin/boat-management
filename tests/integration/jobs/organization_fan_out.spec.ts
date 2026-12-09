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
import { OrganizationFanOutIncompleteError } from '#exceptions/queue_errors'
import QueueDedupService from '#services/queue_dedup_service'
import { DateTime } from 'luxon'

/**
 * Fan-out par organisation des jobs quotidiens (#1068).
 *
 * Chaque cron « toutes les organisations » distribue un job unitaire par
 * organisation, sous une clé `<job>:org:<id>:<jour>`. Deux propriétés sont
 * figées ici, pour les trois jobs :
 *
 * 1. une organisation en échec n'empêche pas les autres d'être traitées — et
 *    son échec reste visible sur sa clé (`failed`) ;
 * 2. un second lancement le même jour ne refait rien pour les organisations
 *    déjà traitées : aucun appel au service, aucune clé nouvelle. Seule une
 *    organisation en échec est reprise.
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
      const [first, second] = await OrganizationFactory.createMany(2)
      // Aucune organisation en échec : tout est traité au premier passage.
      const s = await scenario(kind, [first.id, second.id], -1)

      await s.dispatcher.execute()
      assert.sameMembers(s.calls, [first.id, second.id])
      const keysAfterFirst = await QueueDedupKey.query().where('key', 'like', `${s.jobKey}:%`)

      await s.dispatcher.execute()

      assert.lengthOf(s.calls, 2, 'le second lancement a rappelé le service')
      const keysAfterSecond = await QueueDedupKey.query().where('key', 'like', `${s.jobKey}:%`)
      assert.lengthOf(keysAfterSecond, keysAfterFirst.length)
    })

  test('{$self} — a second dispatch retries only the organization that failed')
    .with(KINDS)
    .run(async ({ assert }, kind) => {
      const [broken, healthy] = await OrganizationFactory.createMany(2)
      const s = await scenario(kind, [broken.id, healthy.id], broken.id)

      await s.dispatcher.execute()
      const healthyCalls = s.calls.filter((id) => id === healthy.id).length
      const brokenCalls = s.calls.filter((id) => id === broken.id).length

      // Relance manuelle après correction : l'organisation saine ne repasse
      // pas, celle en échec est reprise (avec ses retries).
      await s.dispatcher.execute()

      assert.equal(s.calls.filter((id) => id === healthy.id).length, healthyCalls)
      assert.isAbove(s.calls.filter((id) => id === broken.id).length, brokenCalls)
    })
})

test.group('Organization fan-out — enqueue failures and purge (#1068)', () => {
  test('a refused enqueue fails the dispatch after the loop, and its retry only resends that organization', async ({
    assert,
  }) => {
    const [first, refused, last] = await OrganizationFactory.createMany(3)
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const sent: number[] = []
    let queueDown = true
    const options = {
      jobKey: 'fanout_refused',
      jobName: 'ScanFleetNotificationsForOrg',
      queue: 'default',
      day: fanOut.today(),
      organizationIds: [first.id, refused.id, last.id],
      dispatch: async (payload: { organizationId: number }) => {
        if (queueDown && payload.organizationId === refused.id) throw new Error('queue down')
        sent.push(payload.organizationId)
      },
    }

    await assert.rejects(() => fanOut.dispatch(options), OrganizationFanOutIncompleteError)
    // Les organisations après celle refusée ont bien été mises en file.
    assert.deepEqual(sent, [first.id, last.id])

    queueDown = false
    const retry = await fanOut.dispatch(options)

    assert.deepEqual(sent, [first.id, last.id, refused.id])
    assert.include(retry, { enqueued: 1, skipped: 2, failed: 0 })
  })

  test('settled keys of past days are purged, recent and pending ones are kept', async ({
    assert,
  }) => {
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const dedup = await app.container.make(QueueDedupService)
    const noop = async () => {}
    const make = (suffix: string) =>
      dedup.enqueueUnique({
        key: `fanout_purge:org:${suffix}`,
        jobName: 'Test',
        queue: 'default',
        payload: {},
        dispatch: noop,
      })
    await make('1:old-completed')
    await make('2:old-pending')
    await make('3:recent-completed')
    await dedup.markCompleted('fanout_purge:org:1:old-completed')
    await dedup.markCompleted('fanout_purge:org:3:recent-completed')
    await QueueDedupKey.query()
      .whereIn('key', ['fanout_purge:org:1:old-completed', 'fanout_purge:org:2:old-pending'])
      .update({ updatedAt: DateTime.now().minus({ days: 40 }) })

    const result = await fanOut.dispatch({
      jobKey: 'fanout_purge',
      jobName: 'Test',
      queue: 'default',
      day: fanOut.today(),
      organizationIds: [],
      dispatch: noop,
    })

    assert.equal(result.purged, 1)
    assert.isNull(await QueueDedupKey.find('fanout_purge:org:1:old-completed'))
    assert.isNotNull(await QueueDedupKey.find('fanout_purge:org:2:old-pending'))
    assert.isNotNull(await QueueDedupKey.find('fanout_purge:org:3:recent-completed'))
  })
})

test.group('Organization unit jobs (#1068)', (group) => {
  group.each.teardown(() => {
    app.container.restore(NotificationScanService)
  })

  /** Double du scan qui enregistre ses appels (organisation, instant de référence). */
  function recordScans() {
    const runs: Array<{ organizationId: number; now: DateTime }> = []
    app.container.swap(
      NotificationScanService,
      () =>
        ({
          async run(organizationId: number, now: DateTime) {
            runs.push({ organizationId, now })
            return { created: 0 }
          },
        }) as unknown as NotificationScanService
    )
    return runs
  }

  async function enqueueScan(organizationId: number, day: string) {
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    await fanOut.dispatch({
      jobKey: 'scan_fleet_notifications',
      jobName: 'ScanFleetNotificationsForOrg',
      queue: 'default',
      day,
      organizationIds: [organizationId],
      dispatch: async (payload) => {
        await ScanFleetNotificationsForOrg.dispatch(payload)
      },
    })
    return fanOut.dedupKey('scan_fleet_notifications', organizationId, day)
  }

  test('a unit job already completed is not run again when delivered twice', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const runs = recordScans()
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const day = fanOut.today()
    const dedupKey = await enqueueScan(org.id, day)

    // Livraison en double du même job (redémarrage d'un worker…).
    await ScanFleetNotificationsForOrg.dispatch({ organizationId: org.id, day, dedupKey })

    assert.deepEqual(
      runs.map((r) => r.organizationId),
      [org.id]
    )
  })

  test('a unit job delivered while its twin is running does not run', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const runs = recordScans()
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const dedup = await app.container.make(QueueDedupService)
    const day = fanOut.today()
    const dedupKey = fanOut.dedupKey('scan_fleet_notifications', org.id, day)
    await dedup.enqueueUnique({
      key: dedupKey,
      jobName: 'ScanFleetNotificationsForOrg',
      queue: 'default',
      payload: {},
      dispatch: async () => {},
    })
    // Le premier exemplaire a réservé la clé et tourne encore.
    assert.isTrue(await dedup.claimRun(dedupKey, 60))

    await ScanFleetNotificationsForOrg.dispatch({ organizationId: org.id, day, dedupKey })
    assert.lengthOf(runs, 0)

    // Une clé `running` restée en plan (worker tombé) se reprend.
    await QueueDedupKey.query()
      .where('key', dedupKey)
      .update({ updatedAt: DateTime.now().minus({ hours: 7 }) })
    await ScanFleetNotificationsForOrg.dispatch({ organizationId: org.id, day, dedupKey })
    assert.lengthOf(runs, 1)
  })

  test('a scan replayed after its day keeps the reference time of that day', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const runs = recordScans()
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const yesterday = DateTime.now().setZone('Europe/Paris').minus({ days: 1 }).toISODate()!

    await enqueueScan(org.id, yesterday)

    assert.lengthOf(runs, 1)
    const reference = runs[0].now.setZone('Europe/Paris')
    assert.equal(reference.toISODate(), yesterday)
    assert.equal(reference.hour, 7)
    // Le jour même, c'est l'instant présent.
    assert.isBelow(Math.abs(fanOut.referenceTime(fanOut.today(), 7).diffNow().as('seconds')), 5)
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

  test('AI organization jobs run on their own sequential queue', ({ assert }) => {
    // `ai` sert l'assistant : les suggestions planifiées n'y prennent pas de
    // place. La concurrence 1 de `ai_batch` est vérifiée par
    // `tests/unit/hygiene/queues_served.spec.ts`.
    assert.equal(GenerateAiSuggestionsForOrg.options.queue, 'ai_batch')
  })
})
