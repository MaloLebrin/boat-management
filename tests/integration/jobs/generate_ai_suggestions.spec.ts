import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import GenerateAiSuggestions from '#jobs/generate_ai_suggestions'
import GenerateAiSuggestionsForOrg from '#jobs/generate_ai_suggestions_for_org'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import QueueDedupService from '#services/queue_dedup_service'
import { OrganizationFactory } from '#database/factories/organization_factory'
import AiProactiveSuggestionService from '#services/ai_proactive_suggestion_service'

/**
 * Suggestions IA proactives — cron quotidien 05:00 (#699).
 *
 * Planifié **avant** le scan de flotte de 07:00, à dessein : les notifications
 * « nouvelles suggestions » doivent partir avec la fournée du matin. L'ordre des
 * deux crons est donc un contrat, pas un hasard — il est figé par les
 * expressions cron elles-mêmes, vérifiées par
 * `tests/unit/hygiene/scheduled_jobs_covered.spec.ts`.
 *
 * Le contenu des suggestions appartient à `AiProactiveSuggestionService`
 * (`tests/integration/services/ai_proactive_suggestion_service.spec.ts`). Ce qui
 * n'était couvert nulle part, c'est que le cron l'appelle.
 *
 * Depuis #1068, le cron distribue un `GenerateAiSuggestionsForOrg` par
 * organisation (`organization_fan_out.spec.ts`) : c'est ce job unitaire qui
 * appelle le service, pour sa seule organisation.
 */

test.group('GenerateAiSuggestions (cron 05:00)', (group) => {
  group.each.teardown(() => {
    app.container.restore(AiProactiveSuggestionService)
  })

  test('the job reaches the proactive suggestion service', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const runs: Array<number | undefined> = []
    app.container.swap(
      AiProactiveSuggestionService,
      () =>
        ({
          async organizationIds() {
            return [org.id]
          },
          async run(organizationId?: number) {
            runs.push(organizationId)
            return { created: 0, skipped: 0 }
          },
        }) as unknown as AiProactiveSuggestionService
    )

    const job = await app.container.make(GenerateAiSuggestions)
    await job.execute()

    assert.deepEqual(runs, [org.id], 'le cron n’a pas appelé son service pour l’organisation')
  })

  test('a failing service surfaces instead of being swallowed', async ({ assert }) => {
    // Le job unitaire n'attrape rien : l'erreur remonte à la file, qui
    // rejouera (`maxRetries: 1`) puis appellera `failed()`. Un `try/catch`
    // ajouté ici rendrait un échec de génération indiscernable d'un succès.
    app.container.swap(
      AiProactiveSuggestionService,
      () =>
        ({
          async run() {
            throw new Error('Mistral indisponible')
          },
        }) as unknown as AiProactiveSuggestionService
    )

    const org = await OrganizationFactory.create()
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const day = fanOut.today()
    const payload = {
      organizationId: org.id,
      day,
      dedupKey: fanOut.dedupKey('generate_ai_suggestions', org.id, day),
    }
    // La clé est réservée par la distribution avant que le job ne tourne.
    const dedup = await app.container.make(QueueDedupService)
    await dedup.enqueueUnique({
      key: payload.dedupKey,
      jobName: 'GenerateAiSuggestionsForOrg',
      queue: 'ai_batch',
      payload,
      dispatch: async () => {},
    })
    class TestJob extends GenerateAiSuggestionsForOrg {
      get payload() {
        return payload
      }
    }
    const job = new TestJob(await app.container.make(AiProactiveSuggestionService), fanOut)

    await assert.rejects(() => job.execute(), 'Mistral indisponible')
  })
})
