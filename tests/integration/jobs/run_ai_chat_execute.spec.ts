import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { OrganizationFactory } from '#database/factories/organization_factory'
import RunAiChat, { type RunAiChatPayload } from '#jobs/run_ai_chat'
import AiTokenUsage from '#models/ai_token_usage'
import type Organization from '#models/organization'
import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import AiGateway from '#services/ai/ai_gateway'
import QueueDedupService from '#services/queue_dedup_service'
import { AI_ANALYSIS_TIMEOUT_MS } from '#shared/constants/ai'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'

/**
 * `RunAiChat.execute` passe par la passerelle (#1064) : même réservation de
 * quota, même émargement que les autres features, sous la feature `queue_chat`.
 *
 * Clé distincte par test : la suite `integration` partage une transaction.
 */

const MONTH = () => DateTime.now().toFormat('yyyy-MM')

async function jobFor(org: Organization, dedupKey: string) {
  const payload: RunAiChatPayload = {
    messages: [{ role: 'user', content: 'Bonjour' }],
    dedupKey,
    organizationId: org.id,
    correlationId: dedupKey,
  }
  const dedup = await app.container.make(QueueDedupService)
  await dedup.enqueueUnique({
    key: dedupKey,
    jobName: RunAiChat.name,
    queue: 'ai',
    payload,
    dispatch: async () => {},
  })
  class TestJob extends RunAiChat {
    get payload() {
      return payload
    }
  }
  return new TestJob(dedup, await app.container.make(AiGateway))
}

async function tokensUsed(org: Organization): Promise<number> {
  const row = await AiTokenUsage.query()
    .where('organizationId', org.id)
    .where('month', MONTH())
    .first()
  return Number(row?.tokensUsed ?? 0)
}

test.group('RunAiChat.execute — passerelle IA (#1064)', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  test('appelle le modèle avec la marge des analyses, émarge l’usage et clôt la clé', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const calls = swapFakeAiProvider('Bonjour à vous', 120)
    const key = 'ai_chat:1064:success'

    const job = await jobFor(org, key)
    await job.execute()

    assert.lengthOf(calls, 1)
    assert.equal(calls[0].provider, 'mistral')
    assert.isNull(calls[0].apiKey)
    assert.equal(calls[0].timeoutMs, AI_ANALYSIS_TIMEOUT_MS)
    assert.deepEqual(calls[0].messages, [{ role: 'user', content: 'Bonjour' }])
    assert.equal(await tokensUsed(org), 120)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
  })

  test('quota épuisé : aucun appel, clé marquée en échec, pas d’exception (donc pas de retry)', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    await AiTokenUsage.create({ organizationId: org.id, month: MONTH(), tokensUsed: 1_000_000 })
    const calls = swapFakeAiProvider('ne doit pas partir', 120)
    const key = 'ai_chat:1064:quota'

    const job = await jobFor(org, key)
    await job.execute()

    assert.lengthOf(calls, 0)
    assert.equal(await tokensUsed(org), 1_000_000)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.FAILED)
    assert.include(row.lastError ?? '', 'ai_tokens')
  })

  test('une panne du fournisseur remonte (le framework de queue relance) et n’émarge rien', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    swapFakeAiProvider([{ error: new Error('provider down') }])
    const key = 'ai_chat:1064:provider-down'

    const job = await jobFor(org, key)
    await assert.rejects(() => job.execute(), 'provider down')

    assert.equal(await tokensUsed(org), 0)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.RUNNING)
  })
})
