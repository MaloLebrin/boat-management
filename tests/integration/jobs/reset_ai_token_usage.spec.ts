import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import AiFeatureTokenUsage from '#models/ai_feature_token_usage'
import AiTokenUsage from '#models/ai_token_usage'
import ResetAiTokenUsage from '#jobs/reset_ai_token_usage'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { AI_TOKEN_USAGE_RETENTION_MONTHS } from '#shared/constants/ai_token_usage'

/**
 * Purge mensuelle du compteur de tokens IA — cron, le 1er à 01:00 (#699).
 *
 * Jusqu'à #1126, le job effaçait le mois précédent. Il garde maintenant
 * `AI_TOKEN_USAGE_RETENTION_MONTHS` mois d'historique pour l'écran
 * « Consommation IA » du back-office, et ne supprime que les plus anciens.
 *
 * Le mois **courant** ne doit jamais partir : effacé, il rendrait le quota IA
 * illimité — chaque organisation repartirait de zéro, et la facture Mistral
 * parlerait à sa place.
 */

const MONTH_FORMAT = 'yyyy-MM'

async function run() {
  const job = await app.container.make(ResetAiTokenUsage)
  await job.execute()
}

function monthOf(offset: number) {
  return DateTime.now().plus({ months: offset }).toFormat(MONTH_FORMAT)
}

/** La suite partage une transaction globale : on ne lit que ses organisations. */
async function monthsLeft(...organizationIds: number[]): Promise<string[]> {
  const rows = await AiTokenUsage.query()
    .whereIn('organizationId', organizationIds)
    .orderBy('month', 'desc')
  return rows.map((row) => row.month)
}

test.group('ResetAiTokenUsage (cron mensuel)', () => {
  test('the current month survives — otherwise the quota would never bind', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    await AiTokenUsage.create({ organizationId: org.id, month: monthOf(0), tokensUsed: 120_000 })

    await run()

    const current = await AiTokenUsage.query()
      .where('organizationId', org.id)
      .where('month', monthOf(0))
    assert.lengthOf(current, 1)
    assert.equal(current[0].tokensUsed, 120_000)
  })

  test('the retained months are kept for the back-office history', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    await AiTokenUsage.create({ organizationId: org.id, month: monthOf(-1), tokensUsed: 50_000 })
    await AiTokenUsage.create({
      organizationId: org.id,
      month: monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS),
      tokensUsed: 10,
    })

    await run()

    assert.deepEqual(await monthsLeft(org.id), [
      monthOf(-1),
      monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS),
    ])
  })

  test('months beyond the retention are deleted, for every organization', async ({ assert }) => {
    const [first, second] = await OrganizationFactory.createMany(2)
    const expired = monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS - 1)
    await AiTokenUsage.create({ organizationId: first.id, month: expired, tokensUsed: 10 })
    await AiTokenUsage.create({ organizationId: second.id, month: expired, tokensUsed: 20 })
    await AiTokenUsage.create({ organizationId: first.id, month: monthOf(-30), tokensUsed: 30 })
    await AiTokenUsage.create({ organizationId: first.id, month: monthOf(0), tokensUsed: 40 })

    await run()

    assert.deepEqual(await monthsLeft(first.id, second.id), [monthOf(0)])
  })

  test('the per-feature breakdown follows the same retention (#1346)', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const kept = [monthOf(0), monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS)]
    for (const month of [...kept, monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS - 1)]) {
      await AiFeatureTokenUsage.create({
        organizationId: org.id,
        month,
        feature: 'fleet_analysis',
        tokensUsed: 10,
      })
    }

    await run()

    const rows = await AiFeatureTokenUsage.query()
      .where('organizationId', org.id)
      .orderBy('month', 'desc')
    assert.deepEqual(
      rows.map((row) => row.month),
      kept
    )
  })
})
