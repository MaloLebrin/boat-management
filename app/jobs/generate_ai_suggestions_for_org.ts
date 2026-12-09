import AiProactiveSuggestionService from '#services/ai_proactive_suggestion_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import type { OrganizationJobPayload } from '#shared/types/queue'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Suggestions IA d'une seule organisation (#1068), lancé par
 * `GenerateAiSuggestions`.
 *
 * File `ai_batch`, servie par son propre worker en concurrence 1
 * (`docker-compose.prod.yml`, `worker-ai-batch`) : les organisations passent
 * une à une, comme l'ancien job séquentiel — Mistral n'est pas sollicité en
 * parallèle, le plafond quotidien se lit sans course, et la file `ai` reste
 * libre pour l'assistant (`RunAiChat`).
 *
 * `maxRetries: 1` : un retry ne rejoue que cette organisation, et les scopes
 * déjà régénérés sont sautés (analyse de moins de 7 jours) — la résilience
 * reste le try/catch par entité du service.
 */
@inject()
export default class GenerateAiSuggestionsForOrg extends Job<OrganizationJobPayload> {
  static options: JobOptions = {
    queue: 'ai_batch',
    maxRetries: 1,
  }

  constructor(
    private proactiveSuggestionService: AiProactiveSuggestionService,
    private fanOutService: OrganizationJobFanOutService
  ) {
    super()
  }

  async execute() {
    const { organizationId, dedupKey } = this.payload
    const result = await this.fanOutService.run(dedupKey, () =>
      this.proactiveSuggestionService.run(organizationId)
    )
    logger.info({ organizationId, result }, 'GenerateAiSuggestionsForOrg: run complete')
  }

  async failed(error: Error) {
    await this.fanOutService.fail(this.payload.dedupKey, error)
    logger.error(
      { err: error, organizationId: this.payload.organizationId },
      'GenerateAiSuggestionsForOrg: job failed'
    )
  }
}
