import FreePeriodReminderService from '#services/free_period_reminder_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Rappel quotidien des périodes offertes qui finissent dans 7 jours sans
 * moyen de paiement (#1144). Le service réserve chaque rappel en base avant de
 * l'envoyer : un rejeu du job ne renvoie rien.
 */
@inject()
export default class SendFreePeriodReminders extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(private freePeriodReminderService: FreePeriodReminderService) {
    super()
  }

  async execute() {
    logger.info('SendFreePeriodReminders: starting run')
    const result = await this.freePeriodReminderService.runDaily()
    logger.info(result, 'SendFreePeriodReminders: run complete')
  }

  async failed(error: Error) {
    logger.error({ error }, 'SendFreePeriodReminders: job failed')
  }
}
