import GenerateAiSuggestionsForOrg from '#jobs/generate_ai_suggestions_for_org'
import AiProactiveSuggestionService from '#services/ai_proactive_suggestion_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Génération planifiée des suggestions IA — distribution (#1068) : un
 * `GenerateAiSuggestionsForOrg` par organisation éligible (hors démo, IA au
 * plan, quota restant), clé
 * `generate_ai_suggestions:org:<id>:<jour>`.
 *
 * Ce job n'appelle pas Mistral : le rejouer ne brûle aucun token, et ne
 * relance que les organisations pas encore distribuées ce jour-là (ou en
 * échec).
 */
@inject()
export default class GenerateAiSuggestions extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'ai',
    maxRetries: 1,
  }

  constructor(
    private proactiveSuggestionService: AiProactiveSuggestionService,
    private fanOutService: OrganizationJobFanOutService
  ) {
    super()
  }

  async execute() {
    const result = await this.fanOutService.dispatch({
      jobKey: 'generate_ai_suggestions',
      jobName: 'GenerateAiSuggestionsForOrg',
      queue: GenerateAiSuggestionsForOrg.options.queue ?? 'ai_batch',
      day: this.fanOutService.today(),
      organizationIds: await this.proactiveSuggestionService.organizationIds(),
      dispatch: async (payload) => {
        await GenerateAiSuggestionsForOrg.dispatch(payload)
      },
    })
    logger.info(result, 'GenerateAiSuggestions: organizations dispatched')
  }

  async failed(error: Error) {
    logger.error({ error }, 'GenerateAiSuggestions: job failed')
  }
}
