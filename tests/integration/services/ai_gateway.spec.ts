import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { AiPayerNotAllowedError, AiSessionClosedError } from '#exceptions/ai_errors'
import { PublicAiDailyBudgetExhaustedError } from '#exceptions/public_ai_budget_errors'
import { QuotaExceededError } from '#exceptions/quota_errors'
import AiTokenThresholdCrossed from '#events/ai_token_threshold_crossed'
import AiFeatureTokenUsage from '#models/ai_feature_token_usage'
import AiTokenUsage from '#models/ai_token_usage'
import type Organization from '#models/organization'
import OrganizationAiKey from '#models/organization_ai_key'
import PublicAiUsage from '#models/public_ai_usage'
import AiGateway from '#services/ai/ai_gateway'
import DataEncryptionService from '#services/data_encryption_service'
import PublicAiBudgetService from '#services/public_ai_budget_service'
import {
  AI_FEATURE_PAYERS,
  AI_FEATURE_TIMEOUT_MS,
  AI_FEATURES_WITH_BYOK,
} from '#shared/constants/ai'
import { PUBLIC_AI_DAILY_TOKEN_BUDGET } from '#shared/constants/public_ai_budget'
import {
  AI_FEATURES,
  DEFAULT_AI_MODEL_BY_PROVIDER,
  type AiGatewaySession,
  type AiModelMessage,
  type AiProvider,
} from '#shared/types/ai'
import env from '#start/env'
import emitter from '@adonisjs/core/services/emitter'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'

/**
 * Passerelle IA (#1064) : la vraie `AiGateway`, avec le vrai quota, la vraie
 * résolution de clé BYOK et le vrai budget public — seul le fournisseur est
 * un faux adaptateur. Aucun appel réseau.
 *
 * Pas de `truncate()` : la suite `integration` enveloppe chaque test dans une
 * transaction globale. Chaque test crée son organisation.
 */

const MESSAGES: AiModelMessage[] = [
  { role: 'system', content: 'Vous êtes le copilote.' },
  { role: 'user', content: 'Bonjour' },
]
const PRO_LIMIT = 1_000_000
const MONTH = () => DateTime.now().toFormat('yyyy-MM')
const APP_MISTRAL_MODEL = env.get('AI_MODEL', DEFAULT_AI_MODEL_BY_PROVIDER.mistral)

async function proOrg(tokensUsed?: number): Promise<Organization> {
  const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
  // Comme en production, où l'org est lue en base : une instance tout juste
  // créée porte `aiProvider === undefined`, pas `null`.
  await org.refresh()
  if (tokensUsed !== undefined) {
    await AiTokenUsage.create({ organizationId: org.id, month: MONTH(), tokensUsed })
  }
  return org
}

async function activateByok(org: Organization, provider: AiProvider, apiKey: string) {
  const dataEncryption = await app.container.make(DataEncryptionService)
  await OrganizationAiKey.create({
    organizationId: org.id,
    provider,
    apiKeyEncrypted: dataEncryption.encrypt(apiKey),
  })
  org.aiProvider = provider
  await org.save()
}

async function usageRow(org: Organization): Promise<{ used: number; reserved: number }> {
  const row = await AiTokenUsage.query()
    .where('organizationId', org.id)
    .where('month', MONTH())
    .first()
  return { used: Number(row?.tokensUsed ?? 0), reserved: Number(row?.reservedTokens ?? 0) }
}

/** Tokens payés par la clé BYOK de l'org ce mois-ci (#1132). */
async function byokUsed(org: Organization): Promise<number> {
  const row = await AiTokenUsage.query()
    .where('organizationId', org.id)
    .where('month', MONTH())
    .first()
  return Number(row?.byokTokensUsed ?? 0)
}

/** Ventilation par feature du mois (#1346) : `{ feature: [app, byok] }`. */
async function byFeature(org: Organization): Promise<Record<string, [number, number]>> {
  const rows = await AiFeatureTokenUsage.query()
    .where('organizationId', org.id)
    .where('month', MONTH())
  return Object.fromEntries(
    rows.map((row) => [row.feature, [Number(row.tokensUsed), Number(row.byokTokensUsed)]])
  )
}

/**
 * La transaction globale de la suite n'est annulée qu'à la fin de la suite :
 * le budget public, compteur global du jour, fuit d'un test au suivant. Un
 * test qui l'épuise ferait refuser tous ceux qui passent après lui.
 */
async function resetPublicBudget(): Promise<void> {
  await PublicAiUsage.query().delete()
}

test.group('AiGateway — le quota est contrôlé ici, pour chaque feature', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  for (const feature of AI_FEATURES) {
    test(`${feature} : quota épuisé → refus avant tout appel au fournisseur`, async ({
      assert,
    }) => {
      const org = await proOrg(PRO_LIMIT)
      const calls = swapFakeAiProvider('réponse', 50)
      const gateway = await app.container.make(AiGateway)

      const error = await gateway.run(org, feature, MESSAGES).catch((caught: unknown) => caught)

      assert.instanceOf(error, QuotaExceededError)
      assert.equal((error as QuotaExceededError).message, 'Quota exceeded: ai_tokens')
      assert.lengthOf(calls, 0)
      assert.deepEqual(await usageRow(org), { used: PRO_LIMIT, reserved: 0 })
    })

    test(`${feature} : sous le quota → appel sur la clé de l'app, usage émargé, réservation rendue`, async ({
      assert,
    }) => {
      const org = await proOrg(1000)
      const calls = swapFakeAiProvider('réponse', 50)
      const gateway = await app.container.make(AiGateway)

      const reply = await gateway.run(org, feature, MESSAGES)

      assert.deepEqual(reply, { content: 'réponse', toolCalls: [], tokensUsed: 50 })
      assert.lengthOf(calls, 1)
      assert.equal(calls[0].provider, 'mistral')
      assert.isNull(calls[0].apiKey)
      assert.equal(calls[0].model, APP_MISTRAL_MODEL)
      assert.equal(calls[0].timeoutMs, AI_FEATURE_TIMEOUT_MS[feature])
      assert.deepEqual(calls[0].messages, MESSAGES)
      assert.deepEqual(await usageRow(org), { used: 1050, reserved: 0 })
      assert.deepEqual(await byFeature(org), { [feature]: [50, 0] })
    })

    if (AI_FEATURES_WITH_BYOK.includes(feature)) {
      test(`${feature} : BYOK → clé de l'org, hors quota de l'app, usage mesuré à part`, async ({
        assert,
      }) => {
        // Quota épuisé : sans BYOK l'appel serait refusé.
        const org = await proOrg(PRO_LIMIT)
        await activateByok(org, 'anthropic', 'sk-ant-org-key')
        const calls = swapFakeAiProvider('réponse', 50)
        const gateway = await app.container.make(AiGateway)

        await gateway.run(org, feature, MESSAGES)

        assert.lengthOf(calls, 1)
        assert.equal(calls[0].provider, 'anthropic')
        assert.equal(calls[0].apiKey, 'sk-ant-org-key')
        assert.equal(calls[0].model, DEFAULT_AI_MODEL_BY_PROVIDER.anthropic)
        // #1132 : le quota de l'app ne bouge pas, l'usage BYOK reste mesuré.
        assert.deepEqual(await usageRow(org), { used: PRO_LIMIT, reserved: 0 })
        assert.equal(await byokUsed(org), 50)
      })
    } else {
      test(`${feature} : la clé BYOK de l'org n'est pas utilisée, le quota de l'app s'applique`, async ({
        assert,
      }) => {
        const exhausted = await proOrg(PRO_LIMIT)
        await activateByok(exhausted, 'anthropic', 'sk-ant-org-key')
        const withRoom = await proOrg(0)
        await activateByok(withRoom, 'anthropic', 'sk-ant-org-key')
        const calls = swapFakeAiProvider('réponse', 50)
        const gateway = await app.container.make(AiGateway)

        await assert.rejects(() => gateway.run(exhausted, feature, MESSAGES), QuotaExceededError)
        assert.lengthOf(calls, 0)

        await gateway.run(withRoom, feature, MESSAGES)

        assert.lengthOf(calls, 1)
        assert.equal(calls[0].provider, 'mistral')
        assert.isNull(calls[0].apiKey)
        assert.deepEqual(await usageRow(withRoom), { used: 50, reserved: 0 })
      })
    }
  }

  test('un plan illimité ne réserve rien et émarge quand même', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).create()
    swapFakeAiProvider('réponse', 50)
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'fleet_analysis', MESSAGES)

    assert.deepEqual(await usageRow(org), { used: 50, reserved: 0 })
  })
})

test.group('AiGateway — ventilation par feature (#1346)', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  test('chaque feature cumule les siens ; leur somme égale le compteur du quota', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    swapFakeAiProvider('réponse', 50)
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'fleet_analysis', MESSAGES)
    await gateway.run(org, 'fleet_analysis', MESSAGES)
    await gateway.run(org, 'boat_suggestions', MESSAGES)

    assert.deepEqual(await byFeature(org), {
      fleet_analysis: [100, 0],
      boat_suggestions: [50, 0],
    })
    assert.deepEqual(await usageRow(org), { used: 150, reserved: 0 })
  })

  test('les tokens BYOK sont ventilés à part', async ({ assert }) => {
    const org = await proOrg(0)
    await activateByok(org, 'anthropic', 'sk-ant-org-key')
    swapFakeAiProvider('réponse', 50)
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'assistant', MESSAGES)
    await gateway.run(org, 'boat_suggestions', MESSAGES)

    assert.deepEqual(await byFeature(org), { assistant: [0, 50], boat_suggestions: [50, 0] })
  })

  test('un tour en échec est ventilé comme il est émargé', async ({ assert }) => {
    const org = await proOrg(0)
    swapFakeAiProvider('inexploitable', 30)
    const gateway = await app.container.make(AiGateway)

    await assert.rejects(() =>
      gateway.session(org, 'boat_suggestions', async (ai) => {
        await ai.chat(MESSAGES)
        throw new Error('réponse invalide')
      })
    )

    assert.deepEqual(await byFeature(org), { boat_suggestions: [30, 0] })
  })
})

test.group('AiGateway — usage BYOK hors quota de l’app (#1132)', (group) => {
  group.each.teardown(() => {
    restoreFakeAiProvider()
    emitter.restore()
  })

  test('le copilote sur la clé de l’org n’épuise pas le quota des autres features', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    await activateByok(org, 'anthropic', 'sk-ant-org-key')
    swapFakeAiProvider('réponse', PRO_LIMIT + 1)
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'assistant', MESSAGES)
    await gateway.run(org, 'fleet_analysis', MESSAGES)

    assert.deepEqual(await usageRow(org), { used: PRO_LIMIT + 1, reserved: 0 })
    assert.equal(await byokUsed(org), PRO_LIMIT + 1)
    assert.isTrue(await gateway.hasCapacity(org, 'assistant'))
  })

  test('l’usage BYOK ne déclenche pas la notification de seuil', async ({ assert }) => {
    const events = emitter.fake([AiTokenThresholdCrossed])
    const org = await proOrg(0)
    await activateByok(org, 'anthropic', 'sk-ant-org-key')
    swapFakeAiProvider('réponse', PRO_LIMIT)
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'assistant', MESSAGES)

    events.assertNotEmitted(AiTokenThresholdCrossed)
    assert.equal(await byokUsed(org), PRO_LIMIT)
  })

  test('les tokens de l’app atteignent le seuil sans compter l’usage BYOK', async ({ assert }) => {
    const events = emitter.fake([AiTokenThresholdCrossed])
    const org = await proOrg(0)
    await activateByok(org, 'anthropic', 'sk-ant-org-key')
    swapFakeAiProvider([
      { content: 'réponse', tokensUsed: PRO_LIMIT },
      { content: 'réponse', tokensUsed: PRO_LIMIT * 0.8 - 1 },
      { content: 'réponse', tokensUsed: 1 },
    ])
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'assistant', MESSAGES)
    await gateway.run(org, 'fleet_analysis', MESSAGES)
    events.assertNotEmitted(AiTokenThresholdCrossed)

    await gateway.run(org, 'fleet_analysis', MESSAGES)
    events.assertEmitted(AiTokenThresholdCrossed, ({ data }) => data.percent === 80)
  })
})

test.group('AiGateway — session : plusieurs appels, un seul contrôle', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  test('la réservation tient pendant la session et les appels sont émargés en une fois', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    const calls = swapFakeAiProvider(
      [
        { content: '', toolCalls: [{ id: 'c1', name: 'list_boats', arguments: {} }] },
        { content: 'final' },
      ],
      30
    )
    const gateway = await app.container.make(AiGateway)
    const tools = [{ name: 'list_boats', description: 'd', parameters: { type: 'object' } }]

    const result = await gateway.session(org, 'assistant', async (ai) => {
      assert.isFalse(ai.byok)
      assert.equal(ai.provider, 'mistral')
      const first = await ai.chat(MESSAGES, { tools })
      // Pendant la session : rien d'émargé encore, la réservation est posée.
      const during = await usageRow(org)
      assert.equal(during.used, 0)
      assert.isAbove(during.reserved, 0)
      assert.equal(ai.tokensUsed, 30)
      const second = await ai.chat(MESSAGES)
      return [first.toolCalls.length, second.content, ai.tokensUsed]
    })

    assert.deepEqual(result, [1, 'final', 60])
    assert.lengthOf(calls, 2)
    assert.equal(calls[0].tools?.[0].name, 'list_boats')
    assert.isNull(calls[1].tools)
    assert.deepEqual(await usageRow(org), { used: 60, reserved: 0 })
  })

  test('une session qui lève émarge quand même les tokens consommés et rend sa réservation', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    swapFakeAiProvider('inexploitable', 30)
    const gateway = await app.container.make(AiGateway)

    await assert.rejects(
      () =>
        gateway.session(org, 'spare_part_chat', async (ai) => {
          await ai.chat(MESSAGES)
          throw new Error('réponse invalide')
        }),
      'réponse invalide'
    )

    assert.deepEqual(await usageRow(org), { used: 30, reserved: 0 })
  })

  test('une session close refuse tout nouvel appel', async ({ assert }) => {
    const org = await proOrg(0)
    const calls = swapFakeAiProvider('ok', 30)
    const gateway = await app.container.make(AiGateway)

    const leaked = await gateway.session(org, 'assistant', async (ai) => {
      await ai.chat(MESSAGES)
      return ai
    })

    await assert.rejects(() => leaked.chat(MESSAGES), AiSessionClosedError)
    assert.lengthOf(calls, 1)
    assert.deepEqual(await usageRow(org), { used: 30, reserved: 0 })
  })

  test('une session close après une erreur refuse aussi tout nouvel appel', async ({ assert }) => {
    const org = await proOrg(0)
    swapFakeAiProvider('ok', 30)
    const gateway = await app.container.make(AiGateway)
    let leaked: AiGatewaySession | undefined

    await assert.rejects(() =>
      gateway.session(org, 'assistant', async (ai) => {
        leaked = ai
        throw new Error('tour en échec')
      })
    )

    await assert.rejects(() => leaked!.chat(MESSAGES), AiSessionClosedError)
  })

  test('une panne du fournisseur remonte telle quelle et rend la réservation', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    swapFakeAiProvider([{ error: new Error('provider down') }])
    const gateway = await app.container.make(AiGateway)

    await assert.rejects(() => gateway.run(org, 'engine_diagnosis', MESSAGES), 'provider down')

    assert.deepEqual(await usageRow(org), { used: 0, reserved: 0 })
  })

  test('une session BYOK s’annonce comme telle', async ({ assert }) => {
    const org = await proOrg(0)
    await activateByok(org, 'google', 'g-org-key')
    swapFakeAiProvider('ok')
    const gateway = await app.container.make(AiGateway)

    const seen = await gateway.session(org, 'assistant', async (ai) => [ai.byok, ai.provider])

    assert.deepEqual(seen, [true, 'google'])
  })
})

test.group('AiGateway — modèle résolu pour le fournisseur de l’appel', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  test('un modèle du fournisseur est utilisé', async ({ assert }) => {
    const org = await proOrg(0)
    const calls = swapFakeAiProvider('ok')
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'fleet_analysis', MESSAGES, { model: 'mistral-large-latest' })

    assert.equal(calls[0].model, 'mistral-large-latest')
  })

  test('un modèle étranger au fournisseur est ignoré : défaut du fournisseur', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    const calls = swapFakeAiProvider('ok')
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'fleet_analysis', MESSAGES, { model: 'claude-opus-5' })

    assert.equal(calls[0].provider, 'mistral')
    assert.equal(calls[0].model, APP_MISTRAL_MODEL)
  })

  test('en BYOK, le modèle choisi par l’org pour son fournisseur est utilisé', async ({
    assert,
  }) => {
    const org = await proOrg(0)
    await activateByok(org, 'anthropic', 'sk-ant-org-key')
    const calls = swapFakeAiProvider('ok')
    const gateway = await app.container.make(AiGateway)

    await gateway.run(org, 'assistant', MESSAGES, { model: 'claude-opus-5' })

    assert.equal(calls[0].provider, 'anthropic')
    assert.equal(calls[0].model, 'claude-opus-5')
  })
})

test.group('AiGateway — visiteur anonyme et compte starter', (group) => {
  group.each.setup(() => resetPublicBudget())
  group.each.teardown(() => restoreFakeAiProvider())

  const IP = '203.0.113.7'

  test('anonyme : tokens émargés au budget public, sur la clé de l’app', async ({ assert }) => {
    const calls = swapFakeAiProvider('ok', 80)
    const gateway = await app.container.make(AiGateway)
    const budget = await app.container.make(PublicAiBudgetService)
    const before = await budget.tokensUsedToday()

    await gateway.run(
      { kind: 'public', surface: 'diagnosis', ip: IP },
      'public_diagnosis',
      MESSAGES
    )

    assert.lengthOf(calls, 1)
    assert.equal(calls[0].provider, 'mistral')
    assert.isNull(calls[0].apiKey)
    assert.equal(await budget.tokensUsedToday(), before + 80)
  })

  test('anonyme : budget quotidien épuisé → refus avant tout appel', async ({ assert }) => {
    const budget = await app.container.make(PublicAiBudgetService)
    await budget.recordTokens('part_search', '198.51.100.1', PUBLIC_AI_DAILY_TOKEN_BUDGET)
    const calls = swapFakeAiProvider('ok', 80)
    const gateway = await app.container.make(AiGateway)
    const before = await budget.tokensUsedToday()

    await assert.rejects(
      () =>
        gateway.run(
          { kind: 'public', surface: 'part_search', ip: IP },
          'public_part_search',
          MESSAGES
        ),
      PublicAiDailyBudgetExhaustedError
    )

    assert.lengthOf(calls, 0)
    assert.equal(await budget.tokensUsedToday(), before)
  })

  test('anonyme : une session qui lève émarge quand même au budget public', async ({ assert }) => {
    swapFakeAiProvider('inexploitable', 80)
    const gateway = await app.container.make(AiGateway)
    const budget = await app.container.make(PublicAiBudgetService)
    const before = await budget.tokensUsedToday()

    await assert.rejects(() =>
      gateway.session(
        { kind: 'public', surface: 'diagnosis', ip: IP },
        'public_diagnosis',
        async (ai) => {
          await ai.chat(MESSAGES)
          throw new Error('réponse invalide')
        }
      )
    )

    assert.equal(await budget.tokensUsedToday(), before + 80)
  })

  test('starter (`unmetered`) : l’appel passe, aucun compteur ne bouge', async ({ assert }) => {
    const calls = swapFakeAiProvider('ok', 80)
    const gateway = await app.container.make(AiGateway)
    const budget = await app.container.make(PublicAiBudgetService)
    const publicBefore = await budget.tokensUsedToday()
    const rowsBefore = await AiTokenUsage.query().count('* as total')

    const reply = await gateway.run({ kind: 'unmetered' }, 'public_diagnosis', MESSAGES)

    assert.equal(reply.tokensUsed, 80)
    assert.lengthOf(calls, 1)
    assert.equal(calls[0].provider, 'mistral')
    assert.equal(await budget.tokensUsedToday(), publicBefore)
    const rowsAfter = await AiTokenUsage.query().count('* as total')
    assert.equal(rowsAfter[0].$extras.total, rowsBefore[0].$extras.total)
  })
})

test.group('AiGateway — payeurs admis par feature', (group) => {
  group.each.setup(() => resetPublicBudget())
  group.each.teardown(() => restoreFakeAiProvider())

  for (const feature of AI_FEATURES) {
    for (const kind of ['public', 'unmetered'] as const) {
      const allowed = AI_FEATURE_PAYERS[feature].includes(kind)

      test(`${feature} : payeur \`${kind}\` ${allowed ? 'admis' : 'refusé avant tout appel'}`, async ({
        assert,
      }) => {
        const calls = swapFakeAiProvider('ok', 10)
        const gateway = await app.container.make(AiGateway)
        const payer =
          kind === 'public'
            ? ({ kind, surface: 'diagnosis', ip: '203.0.113.9' } as const)
            : ({ kind } as const)

        if (allowed) {
          await gateway.run(payer, feature, MESSAGES)
          assert.lengthOf(calls, 1)
        } else {
          await assert.rejects(() => gateway.run(payer, feature, MESSAGES), AiPayerNotAllowedError)
          assert.lengthOf(calls, 0)
        }
      })
    }
  }

  test('toute feature admet une organisation', ({ assert }) => {
    for (const feature of AI_FEATURES) {
      assert.include(AI_FEATURE_PAYERS[feature], 'organization')
    }
  })
})

test.group('AiGateway — hasCapacity (filtre des traitements par lots)', () => {
  test('vrai sous le quota, faux au plafond', async ({ assert }) => {
    const gateway = await app.container.make(AiGateway)

    assert.isTrue(await gateway.hasCapacity(await proOrg(PRO_LIMIT - 1), 'boat_suggestions'))
    assert.isFalse(await gateway.hasCapacity(await proOrg(PRO_LIMIT), 'boat_suggestions'))
  })

  test('au plafond, une clé BYOK active ne compte que pour une feature qui y est ouverte', async ({
    assert,
  }) => {
    const org = await proOrg(PRO_LIMIT)
    await activateByok(org, 'openai', 'sk-org')
    const gateway = await app.container.make(AiGateway)

    assert.isTrue(await gateway.hasCapacity(org, 'assistant'))
    assert.isFalse(await gateway.hasCapacity(org, 'boat_suggestions'))
  })

  test('ne réserve rien', async ({ assert }) => {
    const org = await proOrg(10)
    const gateway = await app.container.make(AiGateway)

    await gateway.hasCapacity(org, 'boat_suggestions')

    assert.deepEqual(await usageRow(org), { used: 10, reserved: 0 })
  })
})
