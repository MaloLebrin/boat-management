import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import QueueDedupService from '#services/queue_dedup_service'
import type {
  OrganizationFanOutOptions,
  OrganizationFanOutResult,
  OrganizationJobPayload,
} from '#shared/types/queue'

/**
 * Fan-out des jobs quotidiens « toutes les organisations » (#1068).
 *
 * Le job planifié ne fait plus le travail : il distribue un job unitaire par
 * organisation, chacun sous une clé `<job>:org:<id>:<jour>`. Conséquences :
 *
 * - une organisation en échec ne fait échouer que son job, et seul ce job est
 *   rejoué (`maxRetries`) — les autres ne repassent pas, et ne rebrûlent pas de
 *   tokens IA ;
 * - un second lancement le même jour ne remet rien en file : la clé existe
 *   déjà, quel que soit son état (`pending`, `running`, `completed`, `failed`) ;
 * - un job unitaire peut être relancé seul, avec son payload.
 */
@inject()
export default class OrganizationJobFanOutService {
  constructor(private dedupService: QueueDedupService) {}

  /** Jour de la clé : celui du cron, à Paris. */
  today(): string {
    return DateTime.now().setZone('Europe/Paris').toISODate()!
  }

  dedupKey(jobKey: string, organizationId: number, day: string): string {
    return `${jobKey}:org:${organizationId}:${day}`
  }

  /**
   * Met en file un job unitaire par organisation. Une mise en file refusée est
   * comptée et journalisée, puis la distribution continue : elle ne doit pas
   * priver les organisations suivantes de leur passage.
   */
  async dispatch(options: OrganizationFanOutOptions): Promise<OrganizationFanOutResult> {
    const result: OrganizationFanOutResult = { enqueued: 0, skipped: 0, failed: 0 }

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
        if (enqueued) result.enqueued++
        else result.skipped++
      } catch (error) {
        result.failed++
        logger.error(
          { err: error, organizationId, key },
          `${options.jobName}: could not enqueue the organization job`
        )
      }
    }

    return result
  }

  /**
   * Exécute le travail d'un job unitaire sous sa clé. Une clé déjà `completed`
   * (job livré deux fois) ne refait rien et renvoie `null`.
   */
  async run<T>(dedupKey: string, work: () => Promise<T>): Promise<T | null> {
    if (await this.dedupService.isCompleted(dedupKey)) return null

    await this.dedupService.markRunning(dedupKey)
    const result = await work()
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
}
