import AiTokenQuotaService from '#services/ai_token_quota_service'
import { AI_TOKEN_USAGE_RETENTION_MONTHS } from '#shared/constants/ai_token_usage'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { DateTime } from 'luxon'

/**
 * Purge mensuelle de `ai_token_usages`, le 1er à 01:00.
 *
 * Elle ne remet plus le mois précédent à zéro (#1126) : le quota se lit sur
 * la ligne du mois courant, qui naît vide le 1er, et les mois passés servent
 * l'historique du back-office. Ne sont supprimés que les mois au-delà de
 * `AI_TOKEN_USAGE_RETENTION_MONTHS`.
 */
@inject()
export default class ResetAiTokenUsage extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(private aiTokenQuotaService: AiTokenQuotaService) {
    super()
  }

  async execute() {
    const oldestKeptMonth = DateTime.now()
      .minus({ months: AI_TOKEN_USAGE_RETENTION_MONTHS })
      .toFormat('yyyy-MM')
    const deleted = await this.aiTokenQuotaService.purgeBefore(oldestKeptMonth)
    logger.info({ oldestKeptMonth, deleted }, 'ResetAiTokenUsage: purge complete')
  }

  async failed(error: Error) {
    logger.error({ error }, 'ResetAiTokenUsage: job failed')
  }
}
