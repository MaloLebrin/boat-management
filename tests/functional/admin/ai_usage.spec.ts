import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import AiFeatureTokenUsage from '#models/ai_feature_token_usage'
import AiTokenUsage from '#models/ai_token_usage'
import OrganizationAiKey from '#models/organization_ai_key'
import PublicAiUsage from '#models/public_ai_usage'
import type User from '#models/user'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { ADMIN_AI_USAGE_HISTORY_MONTHS, ADMIN_AI_USAGE_PER_PAGE } from '#shared/constants/admin'
import { AI_TOKEN_USAGE_RETENTION_MONTHS } from '#shared/constants/ai_token_usage'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import {
  PUBLIC_AI_GLOBAL_CLIENT_KEY,
  PUBLIC_AI_GLOBAL_SURFACE,
} from '#shared/constants/public_ai_budget'
import type { AdminAiUsageIndexProps } from '#shared/types/admin'
import type { AiFeature } from '#shared/types/ai'
import { PLAN_LIMITS } from '#shared/types/plan'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Consommation IA du back-office plateforme (#1126) : classement des
 * organisations sur un mois, usage des chats publics et évolution, réservés
 * aux comptes `is_platform_admin` (404 pour tout autre). Démo exclue.
 */

const PATH = '/admin/ai-usage'

function monthOf(offset: number): string {
  return DateTime.now().plus({ months: offset }).toFormat('yyyy-MM')
}

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function usage(
  organizationId: number,
  tokensUsed: number,
  month = monthOf(0),
  byokTokensUsed = 0
) {
  return AiTokenUsage.create({ organizationId, month, tokensUsed, byokTokensUsed })
}

async function publicRow(
  day: DateTime,
  surface: string,
  clientKey: string,
  conversations: number,
  tokensUsed: number
) {
  return PublicAiUsage.create({ day, surface, clientKey, conversations, tokensUsed })
}

async function show(
  client: ApiClient,
  admin: User,
  qs: Record<string, string | number> = {}
): Promise<AdminAiUsageIndexProps> {
  const response = await client.get(PATH).qs(qs).loginAs(admin).withInertia()
  response.assertStatus(200)
  response.assertInertiaComponent('admin/ai_usage/index')
  return response.inertiaProps as unknown as AdminAiUsageIndexProps
}

test.group('Admin — consommation IA : accès (#1126)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme, sans redirection vers /login', async ({ client }) => {
    const response = await client.get(PATH).redirects(0)
    response.assertStatus(404)
  })

  test('404 pour un admin d’organisation', async ({ client }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const response = await client.get(PATH).loginAs(orgAdmin).redirects(0)
    response.assertStatus(404)
  })

  test('sans `month`, le mois courant ; le sélecteur couvre l’historique conservé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const props = await show(client, admin)

    assert.deepEqual(props.filters, { month: monthOf(0), page: 1 })
    assert.lengthOf(props.months, AI_TOKEN_USAGE_RETENTION_MONTHS + 1)
    assert.equal(props.months[0], monthOf(0))
    assert.equal(props.months.at(-1), monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS))
  })

  // Mois calculés dans le test : au chargement, « le mois prochain » peut être
  // devenu le mois courant quand le test s'exécute.
  const REFUSED_MONTHS: { label: string; month: () => string }[] = [
    { label: '2026-13', month: () => '2026-13' },
    { label: 'abc', month: () => 'abc' },
    { label: 'mois prochain', month: () => monthOf(1) },
    { label: 'mois purgé', month: () => monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS - 1) },
  ]
  for (const refused of REFUSED_MONTHS) {
    test(`mois refusé « ${refused.label} » : flash et retour au mois courant`, async ({
      client,
    }) => {
      const month = refused.month()
      const admin = await createPlatformAdmin()
      const response = await client.get(PATH).qs({ month }).loginAs(admin).redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', PATH)
      response.assertFlashMessage(
        'error',
        'This month is not available: showing the current month.'
      )
    })
  }
})

test.group('Admin — consommation IA : organisations (#1126)', (group) => {
  group.each.setup(() => truncateDb())

  test('classement du mois, part du quota et fournisseur actif', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const pro = await OrganizationFactory.merge({ name: 'Voiles Pro', plan: 'pro' }).create()
    const enterprise = await OrganizationFactory.merge({
      name: 'Flotte Entreprise',
      plan: 'enterprise',
      aiProvider: 'anthropic',
    }).create()
    const idle = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const byokOnly = await OrganizationFactory.merge({
      name: 'Copilote Seul',
      plan: 'pro',
      aiProvider: 'openai',
    }).create()
    await usage(pro.id, 250_000)
    // Tokens BYOK du copilote : mesurés à part, hors quota (#1132).
    await usage(enterprise.id, 900_000, monthOf(0), 300_000)
    // N'a consommé que sur sa clé : classé, part du quota nulle.
    await usage(byokOnly.id, 0, monthOf(0), 40_000)
    // Réservation relâchée, rien consommé : absente du classement.
    await usage(idle.id, 0)
    // Un autre mois ne compte pas.
    await usage(pro.id, 777, monthOf(-1))
    // Clé enregistrée sans être activée (`ai_provider` nul).
    await OrganizationAiKey.create({
      organizationId: pro.id,
      provider: 'openai',
      apiKeyEncrypted: 'chiffrée',
    })
    await OrganizationAiKey.create({
      organizationId: enterprise.id,
      provider: 'anthropic',
      apiKeyEncrypted: 'chiffrée',
    })

    const props = await show(client, admin)

    assert.equal(props.organizationTokens, 1_150_000)
    assert.equal(props.organizationByokTokens, 340_000)
    assert.equal(props.organizations.meta.total, 3)
    assert.deepEqual(props.organizations.data, [
      {
        id: enterprise.id,
        name: 'Flotte Entreprise',
        plan: 'enterprise',
        tokensUsed: 900_000,
        byokTokensUsed: 300_000,
        quota: null,
        quotaShare: null,
        byokProvider: 'anthropic',
        quotaOverrideExpiresAt: null,
      },
      {
        id: pro.id,
        name: 'Voiles Pro',
        plan: 'pro',
        tokensUsed: 250_000,
        byokTokensUsed: 0,
        quota: PLAN_LIMITS.pro.aiTokensPerMonth,
        quotaShare: 250_000 / PLAN_LIMITS.pro.aiTokensPerMonth!,
        // Clé enregistrée mais pas activée : la plateforme paie.
        byokProvider: null,
        quotaOverrideExpiresAt: null,
      },
      {
        id: byokOnly.id,
        name: 'Copilote Seul',
        plan: 'pro',
        tokensUsed: 0,
        byokTokensUsed: 40_000,
        quota: PLAN_LIMITS.pro.aiTokensPerMonth,
        quotaShare: 0,
        byokProvider: 'openai',
        quotaOverrideExpiresAt: null,
      },
    ])
    assert.notInclude(JSON.stringify(props), 'chiffrée')
  })

  test('un mois passé de l’historique se consulte', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    await usage(org.id, 1_200_000, monthOf(-3))
    await usage(org.id, 10)

    const props = await show(client, admin, { month: monthOf(-3) })

    assert.equal(props.filters.month, monthOf(-3))
    assert.equal(props.organizationTokens, 1_200_000)
    assert.equal(props.organizations.data[0].quotaShare, 1.2)
  })

  test('la démo publique est exclue', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG, plan: 'pro' }).create()
    const org = await OrganizationFactory.create()
    await usage(demo.id, 500_000)
    await usage(demo.id, 500_000, monthOf(-1))
    await usage(org.id, 1_000)

    const props = await show(client, admin)

    assert.equal(props.organizationTokens, 1_000)
    assert.deepEqual(
      props.organizations.data.map((row) => row.id),
      [org.id]
    )
    assert.equal(props.history.at(-2)?.organizationTokens, 0)
  })

  test('pagination ; une page au-delà de la dernière rend la dernière', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const organizations = await OrganizationFactory.createMany(ADMIN_AI_USAGE_PER_PAGE + 1)
    for (const [index, org] of organizations.entries()) await usage(org.id, 1_000 + index)

    const second = await show(client, admin, { page: 2 })
    assert.equal(second.organizations.meta.lastPage, 2)
    assert.lengthOf(second.organizations.data, 1)
    // Le moins consommateur ferme la marche.
    assert.equal(second.organizations.data[0].id, organizations[0].id)

    const beyond = await show(client, admin, { page: 99 })
    assert.equal(beyond.filters.page, 2)
    assert.equal(beyond.organizations.meta.currentPage, 2)
  })
})

test.group('Admin — consommation IA : ventilation par feature (#1346)', (group) => {
  group.each.setup(() => truncateDb())

  async function featureUsage(
    organizationId: number,
    feature: AiFeature,
    tokensUsed: number,
    byokTokensUsed = 0,
    month = monthOf(0)
  ) {
    return AiFeatureTokenUsage.create({
      organizationId,
      month,
      feature,
      tokensUsed,
      byokTokensUsed,
    })
  }

  test('somme par feature sur le mois, démo et autres mois exclus, reste non ventilé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const [first, second] = await OrganizationFactory.createMany(2)
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()

    await usage(first.id, 1_000, monthOf(0), 70)
    await usage(second.id, 500)
    await usage(demo.id, 9_000)
    await featureUsage(first.id, 'fleet_analysis', 300)
    await featureUsage(first.id, 'assistant', 100, 70)
    await featureUsage(second.id, 'boat_suggestions', 450)
    await featureUsage(second.id, 'fleet_analysis', 50)
    await featureUsage(demo.id, 'fleet_analysis', 9_000)
    await featureUsage(first.id, 'fleet_analysis', 777, 0, monthOf(-1))

    const props = await show(client, admin)

    assert.deepEqual(props.features, [
      { feature: 'boat_suggestions', tokensUsed: 450, byokTokensUsed: 0 },
      { feature: 'fleet_analysis', tokensUsed: 350, byokTokensUsed: 0 },
      { feature: 'assistant', tokensUsed: 100, byokTokensUsed: 70 },
      { feature: 'unattributed', tokensUsed: 600, byokTokensUsed: 0 },
    ])
    assert.equal(
      props.features.reduce((sum, row) => sum + row.tokensUsed, 0),
      props.organizationTokens
    )
  })

  test('aucune consommation : aucune ligne', async ({ client, assert }) => {
    const props = await show(client, await createPlatformAdmin())
    assert.deepEqual(props.features, [])
  })
})

test.group('Admin — consommation IA : usage public et évolution (#1126)', (group) => {
  group.each.setup(() => truncateDb())

  test('usage public par surface et par jour, sans les lignes par visiteur', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const month = DateTime.now().minus({ months: 1 })
    const first = month.startOf('month')
    const second = first.plus({ days: 1 })

    await publicRow(first, 'diagnosis', PUBLIC_AI_GLOBAL_CLIENT_KEY, 3, 24_000)
    await publicRow(first, 'part_search', PUBLIC_AI_GLOBAL_CLIENT_KEY, 1, 8_000)
    await publicRow(second, 'diagnosis', PUBLIC_AI_GLOBAL_CLIENT_KEY, 2, 16_000)
    // Ligne `all` du budget et ligne d'un visiteur : jamais dans le détail.
    await publicRow(first, PUBLIC_AI_GLOBAL_SURFACE, PUBLIC_AI_GLOBAL_CLIENT_KEY, 0, 32_000)
    await publicRow(first, 'diagnosis', 'c'.repeat(32), 3, 24_000)
    // Le mois suivant ne compte pas.
    await publicRow(first.plus({ months: 1 }), 'diagnosis', PUBLIC_AI_GLOBAL_CLIENT_KEY, 9, 9)

    const props = await show(client, admin, { month: month.toFormat('yyyy-MM') })

    assert.deepEqual(props.public.totals, {
      diagnosis: { conversations: 5, tokensUsed: 40_000 },
      part_search: { conversations: 1, tokensUsed: 8_000 },
    })
    assert.deepEqual(props.public.days, [
      {
        day: second.toISODate()!,
        bySurface: {
          diagnosis: { conversations: 2, tokensUsed: 16_000 },
          part_search: { conversations: 0, tokensUsed: 0 },
        },
      },
      {
        day: first.toISODate()!,
        bySurface: {
          diagnosis: { conversations: 3, tokensUsed: 24_000 },
          part_search: { conversations: 1, tokensUsed: 8_000 },
        },
      },
    ])
    assert.notInclude(JSON.stringify(props), 'c'.repeat(32))
  })

  test('évolution : les mois qui finissent au mois choisi, zéro sans ligne', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.create()
    await usage(org.id, 100, monthOf(-1))
    await usage(org.id, 300, monthOf(-1 - (ADMIN_AI_USAGE_HISTORY_MONTHS - 1)))
    // Avant la fenêtre, et après le mois choisi : hors évolution.
    await usage(org.id, 999, monthOf(-1 - ADMIN_AI_USAGE_HISTORY_MONTHS))
    await usage(org.id, 999, monthOf(0))
    await publicRow(
      DateTime.now().minus({ months: 1 }).startOf('month'),
      PUBLIC_AI_GLOBAL_SURFACE,
      PUBLIC_AI_GLOBAL_CLIENT_KEY,
      0,
      50
    )

    const props = await show(client, admin, { month: monthOf(-1) })

    assert.lengthOf(props.history, ADMIN_AI_USAGE_HISTORY_MONTHS)
    assert.deepEqual(props.history.at(-1), {
      month: monthOf(-1),
      organizationTokens: 100,
      publicTokens: 50,
    })
    assert.deepEqual(props.history[0], {
      month: monthOf(-ADMIN_AI_USAGE_HISTORY_MONTHS),
      organizationTokens: 300,
      publicTokens: 0,
    })
    assert.equal(
      props.history.reduce((sum, m) => sum + m.organizationTokens, 0),
      400
    )
  })

  test('évolution : les mois purgés ne sont pas montrés comme des mois à zéro', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const oldest = monthOf(-AI_TOKEN_USAGE_RETENTION_MONTHS)

    const props = await show(client, admin, { month: oldest })

    assert.deepEqual(
      props.history.map((m) => m.month),
      [oldest]
    )
  })
})
