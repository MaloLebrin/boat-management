import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import { OrganizationFanOutIncompleteError } from '#exceptions/queue_errors'
import QueueDedupService from '#services/queue_dedup_service'
import type {
  OrganizationFanOutOptions,
  OrganizationFanOutResult,
  OrganizationJobPayload,
} from '#shared/types/queue'

const ZONE = 'Europe/Paris'
/** Une clé datée ne sert plus une fois son jour passé : purge au-delà de 30 jours. */
const KEY_RETENTION_DAYS = 30
/**
 * Une clé `running` plus vieille que ça est celle d'un worker tombé : elle se
 * reprend. Large, parce qu'un job IA d'organisation peut durer plus d'une heure
 * (200 générations au plus, séquentielles).
 */
const STALE_RUNNING_MINUTES = 6 * 60

/**
 * Fan-out des jobs quotidiens « toutes les organisations » (#1068).
 *
 * Le job planifié ne fait plus le travail : il distribue un job unitaire par
 * organisation, chacun sous une clé `<job>:org:<id>:<jour>`. Conséquences :
 *
 * - une organisation en échec ne fait échouer que son job, et seul ce job est
 *   rejoué (`maxRetries`) — les autres ne repassent pas, et ne rebrûlent pas de
 *   tokens IA ;
 * - un second lancement le même jour ne remet en file que les organisations
 *   dont la clé est `failed` ; les autres (`pending`, `running`, `completed`)
 *   sont sautées ;
 * - une mise en file refusée fait échouer la distribution **après** la boucle :
 *   son retry ne reprend que les organisations manquantes.
 */
@inject()
export default class OrganizationJobFanOutService {
  constructor(private dedupService: QueueDedupService) {}

  /** Jour de la clé : celui du cron, à Paris. */
  today(): string {
    return DateTime.now().setZone(ZONE).toISODate()!
  }

  /**
   * Instant de référence d'un job unitaire pour son jour : maintenant s'il
   * tourne le jour de sa distribution, sinon ce jour-là à `hour` (heure de
   * Paris, celle du cron). Un job rejoué après minuit garde ainsi le
   * « demain » de son jour, pas celui du lendemain.
   */
  referenceTime(day: string, hour: number): DateTime {
    if (day === this.today()) return DateTime.now()
    return DateTime.fromISO(day, { zone: ZONE }).set({ hour })
  }

  dedupKey(jobKey: string, organizationId: number, day: string): string {
    return `${jobKey}:org:${organizationId}:${day}`
  }

  /**
   * Met en file un job unitaire par organisation. Une mise en file refusée est
   * journalisée et la distribution continue — les organisations suivantes ne
   * doivent pas perdre leur passage — puis l'échec remonte en fin de boucle.
   */
  async dispatch(options: OrganizationFanOutOptions): Promise<OrganizationFanOutResult> {
    const result: OrganizationFanOutResult = {
      enqueued: 0,
      requeued: 0,
      skipped: 0,
      failed: 0,
      purged: 0,
    }
    const failedIds: number[] = []

    for (const organizationId of options.organizationIds) {
      const key = this.dedupKey(options.jobKey, organizationId, options.day)
      const payload: OrganizationJobPayload = { organizationId, day: options.day, dedupKey: key }
      try {
        const { enqueued } = await this.dedupService.enqueueUnique({
          key,
          jobName: options.jobName,
          queue: options.queue,
          payload,
          dispatch: options.dispatch,
        })
        if (enqueued) {
          result.enqueued++
        } else if (
          await this.dedupService.requeueFailed({ key, payload, dispatch: options.dispatch })
        ) {
          result.requeued++
        } else {
          result.skipped++
        }
      } catch (error) {
        result.failed++
        failedIds.push(organizationId)
        logger.error(
          { err: error, organizationId, key },
          `${options.jobName}: could not enqueue the organization job`
        )
      }
    }

    result.purged = await this.purgeOldKeys(options.jobKey)

    if (failedIds.length > 0) {
      throw new OrganizationFanOutIncompleteError(options.jobName, failedIds)
    }
    return result
  }

  /**
   * Exécute le travail d'un job unitaire sous sa clé, réservée d'un coup
   * (`claimRun`) : une clé déjà `completed` ou `running` — job livré deux
   * fois — ne refait rien et renvoie `null`. Un échec passe la clé `failed`
   * avant de remonter, pour que le retry de la file puisse la reprendre.
   */
  async run<T>(dedupKey: string, work: () => Promise<T>): Promise<T | null> {
    if (!(await this.dedupService.claimRun(dedupKey, STALE_RUNNING_MINUTES))) {
      logger.info({ dedupKey }, 'Organization job already done or running, skipping')
      return null
    }

    let result: T
    try {
      result = await work()
    } catch (error) {
      await this.fail(dedupKey, error instanceof Error ? error : new Error(String(error)))
      throw error
    }
    await this.dedupService.markCompleted(dedupKey)
    return result
  }

  /**
   * Retries épuisés : la file passe une erreur `E_JOB_MAX_ATTEMPTS_REACHED`
   * dont le message ne dit rien. C'est sa cause qui est retenue sur la clé.
   */
  async fail(dedupKey: string, error: Error): Promise<void> {
    await this.dedupService.markFailed(dedupKey, error.cause instanceof Error ? error.cause : error)
  }

  /** Purge best-effort : un échec ici ne doit pas faire rejouer la distribution. */
  private async purgeOldKeys(jobKey: string): Promise<number> {
    try {
      return await this.dedupService.purgeSettled(`${jobKey}:org:`, KEY_RETENTION_DAYS)
    } catch (error) {
      logger.error({ err: error, jobKey }, 'Could not purge old organization job keys')
      return 0
    }
  }
}
