import { test } from '@japa/runner'
import AiAnalysis from '#models/ai_analysis'
import AiTokenUsage from '#models/ai_token_usage'
import { AiInvalidResponseError, AiProviderTimeoutError } from '#exceptions/ai_errors'
import { AI_ANALYSIS_TIMEOUT_MS, AI_SUGGESTIONS_TEMPERATURE } from '#shared/constants/ai'
import { AiAnalysisFactory } from '#database/factories/ai_analysis_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import app from '@adonisjs/core/services/app'
import AiAnalysisService from '#services/ai_analysis_service'
import type { AiModelMessage } from '#shared/types/ai'
import type { BoatSuggestionsInput, FleetAnalysisInput } from '#shared/types/ai'
import { PLAN_LIMITS } from '#shared/types/plan'
import { DateTime } from 'luxon'
import { restoreFakeAiProvider, swapFakeAiProvider, type FakeAiCall } from '#tests/support/fakes'
import { parisDay } from '#utils/paris_day'

test.group('AiAnalysisService — organization scoping', () => {
  test('getLatestFleetAnalysis returns null when org has no analyses', async ({ assert }) => {
    const orgA = await OrganizationFactory.create()
    const orgB = await OrganizationFactory.create()
    const userA = await UserFactory.merge({ organizationId: orgA.id }).create()
    const userB = await UserFactory.merge({ organizationId: orgB.id }).create()

    await AiAnalysisFactory.merge({
      userId: userA.id,
      organizationId: orgA.id,
      kind: 'fleet_analysis',
    }).create()

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestFleetAnalysis(userB.id, orgB.id, 'fr')
    assert.isNull(result)
  })

  test('getLatestFleetAnalysis does not leak across orgs', async ({ assert }) => {
    const orgA = await OrganizationFactory.create()
    const orgB = await OrganizationFactory.create()
    const userA = await UserFactory.merge({ organizationId: orgA.id }).create()

    await AiAnalysisFactory.merge({
      userId: userA.id,
      organizationId: orgA.id,
      kind: 'fleet_analysis',
      responseText: JSON.stringify([{ text: 'Org A analysis' }]),
    }).create()

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestFleetAnalysis(userA.id, orgB.id, 'fr')
    assert.isNull(result)
  })

  test('getLatestFleetAnalysis returns the most recent for the correct org', async ({ assert }) => {
    const orgA = await OrganizationFactory.create()
    const userA = await UserFactory.merge({ organizationId: orgA.id }).create()

    const older = await AiAnalysisFactory.merge({
      userId: userA.id,
      organizationId: orgA.id,
      kind: 'fleet_analysis',
      responseText: JSON.stringify([{ text: 'Older' }]),
      createdAt: DateTime.now().minus({ hours: 2 }),
    }).create()

    const newer = await AiAnalysisFactory.merge({
      userId: userA.id,
      organizationId: orgA.id,
      kind: 'fleet_analysis',
      responseText: JSON.stringify([{ text: 'Newer' }]),
      createdAt: DateTime.now().minus({ hours: 1 }),
    }).create()

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestFleetAnalysis(userA.id, orgA.id, 'fr')
    assert.isNotNull(result)
    assert.equal(result!.id, newer.id)
    assert.notEqual(result!.id, older.id)
  })

  test('getLatestBoatSuggestions does not leak across orgs', async ({ assert }) => {
    const orgA = await OrganizationFactory.create()
    const orgB = await OrganizationFactory.create()
    const userA = await UserFactory.merge({ organizationId: orgA.id }).create()
    const boat = await BoatFactory.merge({ organizationId: orgA.id }).create()

    await AiAnalysis.create({
      userId: userA.id,
      organizationId: orgA.id,
      boatId: boat.id,
      kind: 'boat_suggestions',
      locale: 'fr',
      responseText: JSON.stringify([{ text: 'Org A boat suggestion' }]),
      createdAt: DateTime.now(),
    })

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestBoatSuggestions(userA.id, boat.id, orgB.id, 'fr')
    assert.isNull(result)
  })

  test('getLatestBoatSuggestions returns result for correct org', async ({ assert }) => {
    const orgA = await OrganizationFactory.create()
    const userA = await UserFactory.merge({ organizationId: orgA.id }).create()
    const boat = await BoatFactory.merge({ organizationId: orgA.id }).create()

    const created = await AiAnalysis.create({
      userId: userA.id,
      organizationId: orgA.id,
      boatId: boat.id,
      kind: 'boat_suggestions',
      locale: 'fr',
      responseText: JSON.stringify([{ text: 'suggestion' }]),
      createdAt: DateTime.now(),
    })

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestBoatSuggestions(userA.id, boat.id, orgA.id, 'fr')
    assert.isNotNull(result)
    assert.equal(result!.id, created.id)
  })
})

test.group('AiAnalysisService — locale scoping (#460)', () => {
  test('getLatestFleetAnalysis ignores an analysis generated in another locale', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    await AiAnalysisFactory.merge({
      userId: user.id,
      organizationId: org.id,
      kind: 'fleet_analysis',
      locale: 'fr',
      responseText: JSON.stringify([{ text: 'Vidanger le moteur du Sun Odyssey 35' }]),
    }).create()

    const svc = await app.container.make(AiAnalysisService)

    assert.isNull(await svc.getLatestFleetAnalysis(user.id, org.id, 'en'))
    assert.isNotNull(await svc.getLatestFleetAnalysis(user.id, org.id, 'fr'))
  })

  test('getLatestFleetAnalysis returns the latest analysis of the requested locale', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const french = await AiAnalysisFactory.merge({
      userId: user.id,
      organizationId: org.id,
      kind: 'fleet_analysis',
      locale: 'fr',
      createdAt: DateTime.now().minus({ hours: 1 }),
    }).create()

    // Plus récente, mais dans l'autre langue : elle ne doit pas primer.
    await AiAnalysisFactory.merge({
      userId: user.id,
      organizationId: org.id,
      kind: 'fleet_analysis',
      locale: 'en',
      createdAt: DateTime.now(),
    }).create()

    const svc = await app.container.make(AiAnalysisService)
    const result = await svc.getLatestFleetAnalysis(user.id, org.id, 'fr')

    assert.isNotNull(result)
    assert.equal(result!.id, french.id)
  })

  test('getLatestBoatSuggestions ignores suggestions generated in another locale', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()

    await AiAnalysis.create({
      userId: user.id,
      organizationId: org.id,
      boatId: boat.id,
      kind: 'boat_suggestions',
      locale: 'en',
      responseText: JSON.stringify([{ text: 'Check the antifouling' }]),
      createdAt: DateTime.now(),
    })

    const svc = await app.container.make(AiAnalysisService)

    assert.isNull(await svc.getLatestBoatSuggestions(user.id, boat.id, org.id, 'fr'))
    assert.isNotNull(await svc.getLatestBoatSuggestions(user.id, boat.id, org.id, 'en'))
  })
})

const FLEET_INPUT: FleetAnalysisInput = {
  boats: [
    {
      name: 'Sun Odyssey 35',
      propulsionType: 'sail',
      enginesCount: 1,
      sailsCount: 2,
      hasRig: true,
      openTasks: 1,
      overdueTasks: 0,
      lowStockParts: [],
      safety: null,
    },
  ],
  urgentMaintenance: [
    {
      boatName: 'Sun Odyssey 35',
      title: 'Engine oil change',
      kind: 'date',
      dueAt: '2026-07-01',
      dueEngineHours: null,
      currentEngineHours: null,
    },
  ],
  stats: { boats: 1, engines: 1, sails: 2, rigs: 1, urgentMaintenance: 1 },
  safetyCompliance: { checked: 1, compliant: 1, withIssues: 0, withoutZone: 0 },
}

const BOAT_INPUT: BoatSuggestionsInput = {
  boat: {
    id: 1,
    name: 'Sun Odyssey 35',
    type: 'sailboat',
    propulsionType: 'sail',
    yearBuilt: 2010,
    manufacturer: 'Jeanneau',
    model: 'Sun Odyssey 35',
    homePort: 'La Rochelle',
    navigationCategory: 'A',
    engines: [],
    sails: [],
    rig: null,
    safetyEquipment: [],
    genericEquipment: [],
  },
  maintenanceTasks: [],
  maintenanceEvents: [],
}

// Pas de `truncate()` ici : la suite `integration` enveloppe chaque test dans une
// transaction globale (cf. `tests/bootstrap.ts`) et un TRUNCATE l'attendrait
// indéfiniment. Chaque test crée ses propres org/user/bateau et ne requête que
// les siens.
test.group('AiAnalysisService — generation honours the caller locale (#460)', (group) => {
  let calls: FakeAiCall[] = []

  group.each.setup(() => {
    calls = swapFakeAiProvider('[{"text":"A suggestion"}]')
    return () => restoreFakeAiProvider()
  })

  test('generateFleetAnalysis prompts in English and stamps the analysis with "en"', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'en')

    const system = calls.at(-1)!.messages.find((m) => m.role === 'system')!.content
    const userMessage = calls.at(-1)!.messages.find((m) => m.role === 'user')!.content

    assert.include(system, 'Write every suggestion in English')
    assert.notInclude(system, 'Tu es un expert en maintenance marine')
    assert.include(userMessage, 'Analyze this fleet of boats')
    assert.notInclude(userMessage, 'Analyse cette flotte')

    const stored = await AiAnalysis.query().where('userId', user.id).firstOrFail()
    assert.equal(stored.locale, 'en')
  })

  test('generateFleetAnalysis keeps the French prompt for a French user', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'fr')

    const system = calls.at(-1)!.messages.find((m) => m.role === 'system')!.content
    const userMessage = calls.at(-1)!.messages.find((m) => m.role === 'user')!.content

    assert.include(system, 'Tu es un expert en maintenance marine')
    assert.include(userMessage, 'Analyse cette flotte de bateaux')

    const stored = await AiAnalysis.query().where('userId', user.id).firstOrFail()
    assert.equal(stored.locale, 'fr')
  })

  test('generateBoatSuggestions prompts in English and stamps the analysis with "en"', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'en')

    const userMessage = calls.at(-1)!.messages.find((m) => m.role === 'user')!.content
    assert.include(userMessage, 'Analyze this boat')
    assert.include(userMessage, 'Home port:')

    const stored = await AiAnalysis.query().where('boatId', boat.id).firstOrFail()
    assert.equal(stored.locale, 'en')
  })

  test('an org custom system prompt is prefixed to the localized one', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'en', 'Focus on safety equipment.')

    const system = calls.at(-1)!.messages.find((m) => m.role === 'system')!.content
    assert.isTrue(system.startsWith('Focus on safety equipment.'))
    assert.include(system, 'Write every suggestion in English')
  })
})

test.group('AiAnalysisService — sortie fiable des suggestions (#1344)', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  const VALID = '{"suggestions":[{"text":"Vidanger le moteur"}]}'

  async function setup() {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()
    const svc = await app.container.make(AiAnalysisService)
    return { org, user, boat, svc }
  }

  test('les suggestions partent en température basse et en sortie JSON', async ({ assert }) => {
    const calls = swapFakeAiProvider(VALID)
    const { org, user, boat, svc } = await setup()

    const suggestions = await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.deepEqual(suggestions, [{ text: 'Vidanger le moteur' }])
    assert.lengthOf(calls, 1)
    assert.equal(calls[0].temperature, AI_SUGGESTIONS_TEMPERATURE)
    assert.isTrue(calls[0].jsonOutput)

    // Le format stocké reste le tableau lu par les panneaux.
    const stored = await AiAnalysis.query().where('boatId', boat.id).firstOrFail()
    assert.deepEqual(JSON.parse(stored.responseText), [{ text: 'Vidanger le moteur' }])
  })

  test('une sortie illisible est relancée une fois, avec la réponse fautive dans le fil', async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider(['Voici mes idées : vidanger.', VALID], 10)
    const { org, user, boat, svc } = await setup()

    const suggestions = await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.deepEqual(suggestions, [{ text: 'Vidanger le moteur' }])
    assert.lengthOf(calls, 2)
    const retry = calls[1].messages
    assert.equal(retry.at(-2)!.role, 'assistant')
    assert.equal(retry.at(-2)!.content, 'Voici mes idées : vidanger.')
    assert.equal(retry.at(-1)!.role, 'user')
    assert.include(retry.at(-1)!.content, 'Réponds uniquement')

    // Les tokens des deux appels sont émargés.
    const usage = await AiTokenUsage.query().where('organizationId', org.id).firstOrFail()
    assert.equal(usage.tokensUsed, 20)
  })

  test('une réponse vide est relancée depuis le prompt seul', async ({ assert }) => {
    const calls = swapFakeAiProvider(['', VALID])
    const { org, user, boat, svc } = await setup()

    await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.lengthOf(calls, 2)
    assert.deepEqual(calls[1].messages, calls[0].messages)
  })

  test("deux sorties inexploitables : l'appel lève, rien n'est enregistré, les tokens sont dus", async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider(['pas du JSON', '[]'], 10)
    const { org, user, boat, svc } = await setup()

    await assert.rejects(
      () => svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr'),
      AiInvalidResponseError
    )

    assert.lengthOf(calls, 2)
    assert.isNull(await AiAnalysis.query().where('boatId', boat.id).first())
    const usage = await AiTokenUsage.query().where('organizationId', org.id).firstOrFail()
    assert.equal(usage.tokensUsed, 20)
  })

  test('« rien à signaler » est enregistré tel quel, sans relance (#1345)', async ({ assert }) => {
    const calls = swapFakeAiProvider('{"suggestions":[]}')
    const { org, user, boat, svc } = await setup()

    const suggestions = await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.deepEqual(suggestions, [])
    assert.lengthOf(calls, 1)
    const stored = await AiAnalysis.query().where('boatId', boat.id).firstOrFail()
    assert.deepEqual(JSON.parse(stored.responseText), [])
    assert.equal(stored.contextHash, svc.boatContextHash(org, BOAT_INPUT, 'fr'))
  })

  test('une liste vide obtenue à la relance est enregistrée elle aussi (#1345)', async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider(['pas du JSON', '{"suggestions":[]}'])
    const { org, user, svc } = await setup()

    assert.deepEqual(await svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'fr'), [])

    assert.lengthOf(calls, 2)
    const stored = await AiAnalysis.query().where('userId', user.id).firstOrFail()
    assert.deepEqual(JSON.parse(stored.responseText), [])
  })

  test("la date du jour part au modèle sans entrer dans l'empreinte (#1345)", async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider(VALID)
    const { org, user, boat, svc } = await setup()
    const today = parisDay()

    await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    const userMessage = calls[0].messages.find((message) => message.role === 'user')!.content
    assert.include(userMessage, `Date du jour : ${today}`)
    // Sans échéance qui change de palier, l'empreinte tient d'un jour à
    // l'autre (#1346) : `context_fingerprint.spec.ts` le couvre jour par jour.
    const stored = await AiAnalysis.query().where('boatId', boat.id).firstOrFail()
    assert.equal(stored.contextHash, svc.boatContextHash(org, BOAT_INPUT, 'fr'))
    assert.notInclude(JSON.stringify(BOAT_INPUT), today)
  })

  test("l'analyse de flotte suit le même chemin", async ({ assert }) => {
    swapFakeAiProvider('rien')
    const { org, user, svc } = await setup()

    await assert.rejects(
      () => svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'fr'),
      AiInvalidResponseError
    )
    assert.isNull(await AiAnalysis.query().where('userId', user.id).first())
  })
})

test.group('AiAnalysisService — refresh manuel sans changement (#1346)', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  const VALID = '{"suggestions":[{"text":"Vidanger le moteur"}]}'
  const SUGGESTIONS = [{ text: 'Vidanger le moteur' }]

  async function setup() {
    const calls = swapFakeAiProvider(VALID)
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()
    const svc = await app.container.make(AiAnalysisService)
    return { calls, org, user, boat, svc }
  }

  async function tokensUsed(orgId: number): Promise<number> {
    const usage = await AiTokenUsage.query().where('organizationId', orgId).first()
    return Number(usage?.tokensUsed ?? 0)
  }

  test('bateau : le second refresh rend la même analyse, sans appel ni token', async ({
    assert,
  }) => {
    const { calls, org, user, boat, svc } = await setup()

    const first = await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')
    assert.deepEqual(first, { suggestions: SUGGESTIONS, reusedFrom: null })
    const spent = await tokensUsed(org.id)

    const second = await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.deepEqual(second.suggestions, SUGGESTIONS)
    assert.isString(second.reusedFrom)
    assert.lengthOf(calls, 1)
    assert.equal(await tokensUsed(org.id), spent)
    assert.lengthOf(await AiAnalysis.query().where('boatId', boat.id), 1)
  })

  test('quota épuisé : une analyse inchangée reste servie', async ({ assert }) => {
    const { calls, org, user, boat, svc } = await setup()
    await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')
    await AiTokenUsage.query()
      .where('organizationId', org.id)
      .update({ tokensUsed: PLAN_LIMITS.pro.aiTokensPerMonth })

    const again = await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.isNotNull(again.reusedFrom)
    assert.lengthOf(calls, 1)
  })

  test('contexte modifié, consignes modifiées ou autre langue : nouvelle analyse', async ({
    assert,
  }) => {
    const { calls, org, user, boat, svc } = await setup()
    const reusedFrom = async (input: BoatSuggestionsInput, locale: 'fr' | 'en' = 'fr') => {
      const refresh = await svc.refreshBoatSuggestions(user.id, boat.id, org, input, locale)
      return refresh.reusedFrom
    }
    await reusedFrom(BOAT_INPUT)

    const renamed = { ...BOAT_INPUT, boat: { ...BOAT_INPUT.boat, name: 'Renommé' } }
    assert.isNull(await reusedFrom(renamed))
    org.aiSystemPrompt = 'Priorité à la sécurité.'
    assert.isNull(await reusedFrom(renamed))
    assert.isNull(await reusedFrom(renamed, 'en'))
    assert.lengthOf(calls, 4)
  })

  test('une analyse planifiée est réutilisée sans être recopiée', async ({ assert }) => {
    const { calls, org, user, boat, svc } = await setup()
    await svc.generateBoatSuggestions(null, boat.id, org, BOAT_INPUT, 'fr')

    const refresh = await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.isNotNull(refresh.reusedFrom)
    assert.lengthOf(calls, 1)
    assert.lengthOf(await AiAnalysis.query().where('boatId', boat.id), 1)
  })

  test("l'analyse d'un collègue est recopiée avec sa date : elle devient visible", async ({
    assert,
  }) => {
    const { calls, org, user, boat, svc } = await setup()
    const colleague = await UserFactory.merge({ organizationId: org.id }).create()
    await svc.generateBoatSuggestions(colleague.id, boat.id, org, BOAT_INPUT, 'fr')
    const original = await AiAnalysis.query().where('boatId', boat.id).firstOrFail()
    assert.isNull(await svc.getLatestBoatSuggestions(user.id, boat.id, org.id, 'fr'))

    await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    assert.lengthOf(calls, 1)
    const visible = await svc.getLatestBoatSuggestions(user.id, boat.id, org.id, 'fr')
    assert.equal(visible!.responseText, original.responseText)
    assert.equal(visible!.createdAt.toMillis(), original.createdAt.toMillis())
  })

  test("l'analyse d'une autre organisation n'est jamais réutilisée", async ({ assert }) => {
    const { calls, org, user, boat, svc } = await setup()
    await svc.generateBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')
    const other = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const stranger = await UserFactory.merge({ organizationId: other.id }).create()

    const refresh = await svc.refreshBoatSuggestions(stranger.id, boat.id, other, BOAT_INPUT, 'fr')

    assert.isNull(refresh.reusedFrom)
    assert.lengthOf(calls, 2)
  })

  test('une analyse sans empreinte ou illisible est régénérée', async ({ assert }) => {
    const { calls, org, user, boat, svc } = await setup()
    await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')

    await AiAnalysis.query().where('boatId', boat.id).update({ responseText: 'pas du JSON' })
    await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')
    assert.lengthOf(calls, 2)

    await AiAnalysis.query().where('boatId', boat.id).update({ contextHash: null })
    await svc.refreshBoatSuggestions(user.id, boat.id, org, BOAT_INPUT, 'fr')
    assert.lengthOf(calls, 3)
  })

  test('flotte : réutilisée pour le même utilisateur seulement', async ({ assert }) => {
    const { calls, org, user, svc } = await setup()
    await svc.refreshFleetAnalysis(user.id, org, FLEET_INPUT, 'fr')

    const again = await svc.refreshFleetAnalysis(user.id, org, FLEET_INPUT, 'fr')
    assert.deepEqual(again.suggestions, SUGGESTIONS)
    assert.isNotNull(again.reusedFrom)
    assert.lengthOf(calls, 1)

    const colleague = await UserFactory.merge({ organizationId: org.id }).create()
    const other = await svc.refreshFleetAnalysis(colleague.id, org, FLEET_INPUT, 'fr')
    assert.isNull(other.reusedFrom)
    assert.lengthOf(calls, 2)
  })
})

test.group('AiAnalysisService — délai du fournisseur (#853)', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  test('une analyse passe la marge AI_ANALYSIS_TIMEOUT_MS, pas celle du chat', async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider('[{"text":"A suggestion"}]')
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'en')

    assert.equal(calls.at(-1)!.timeoutMs, AI_ANALYSIS_TIMEOUT_MS)
  })

  test('un délai dépassé remonte, libère la réservation et ne persiste rien', async ({
    assert,
  }) => {
    swapFakeAiProvider([{ error: new AiProviderTimeoutError(AI_ANALYSIS_TIMEOUT_MS) }])
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiAnalysisService)
    await assert.rejects(
      () => svc.generateFleetAnalysis(user.id, org, FLEET_INPUT, 'en'),
      AiProviderTimeoutError
    )

    const usage = await AiTokenUsage.query().where('organizationId', org.id).firstOrFail()
    assert.equal(Number(usage.reservedTokens), 0)
    assert.equal(Number(usage.tokensUsed), 0)
    assert.isNull(await AiAnalysis.query().where('userId', user.id).first())
  })
})
