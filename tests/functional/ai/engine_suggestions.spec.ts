import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { DateTime } from 'luxon'
import AiAnalysis from '#models/ai_analysis'
import { AiAnalysisFactory } from '#database/factories/ai_analysis_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser, createMechanicUser } from '#tests/functional/helpers'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'

test.group('AI engine suggestions — engineSuggestions (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('POST /ai/boats/:boatId/engines/:engineId/suggestions redirects to /login when unauthenticated', async ({
    client,
  }) => {
    const response = await client.post('/ai/boats/1/engines/1/suggestions').redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
  })

  test('a starter plan is refused with the quota flash', async ({ client }) => {
    const user = await UserFactory.with('organization').create()

    const response = await client
      .post('/ai/boats/1/engines/1/suggestions')
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'AI features are not available on your current plan. Upgrade to Pro or Enterprise.'
    )
  })

  test('an unknown boat redirects silently to the engine page', async ({ client }) => {
    const user = await createAdminUser()

    const response = await client
      .post('/ai/boats/999999/engines/1/suggestions')
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/boats/999999/engines/1')
    response.assertFlashMissing('error')
  })

  test('an engine not belonging to the boat flashes engine.notFound', async ({ client }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/ai/boats/${boat.id}/engines/999999/suggestions`)
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'Engine not found.')
  })

  test('the happy path persists an engine_suggestions analysis and redirects to the engine page', async ({
    client,
    assert,
  }) => {
    swapFakeAiProvider('[{"text":"Vérifier la turbine"}]')
    try {
      const user = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/engines/${engine.id}/suggestions`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', `/boats/${boat.id}/engines/${engine.id}`)

      const analysis = await AiAnalysis.query()
        .where('kind', 'engine_suggestions')
        .where('boatEngineId', engine.id)
        .firstOrFail()
      assert.equal(analysis.userId, user.id)
      assert.equal(analysis.organizationId, user.organizationId)
      assert.equal(analysis.boatId, boat.id)
      assert.match(analysis.contextHash ?? '', /^[0-9a-f]{64}$/)
      assert.deepEqual(JSON.parse(analysis.responseText), [{ text: 'Vérifier la turbine' }])
    } finally {
      restoreFakeAiProvider()
    }
  })

  test("« rien à signaler » : analyse vide enregistrée, message d'information, pas d'erreur (#1345)", async ({
    client,
    assert,
  }) => {
    swapFakeAiProvider('{"suggestions":[]}')
    try {
      const user = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/engines/${engine.id}/suggestions`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertFlashMissing('error')
      response.assertFlashMessage('info', 'Analysis complete: nothing to report for now.')

      const analysis = await AiAnalysis.query()
        .where('kind', 'engine_suggestions')
        .where('boatEngineId', engine.id)
        .firstOrFail()
      assert.deepEqual(JSON.parse(analysis.responseText), [])
    } finally {
      restoreFakeAiProvider()
    }
  })

  test('refresh sans changement : analyse réutilisée, et le message le dit (#1346)', async ({
    client,
    assert,
  }) => {
    const calls = swapFakeAiProvider('[{"text":"Vérifier la turbine"}]')
    try {
      const user = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
      const refresh = () =>
        client
          .post(`/ai/boats/${boat.id}/engines/${engine.id}/suggestions`)
          .loginAs(user)
          .redirects(0)
      await refresh()

      const response = await refresh()

      response.assertFlashMissing('error')
      assert.include(String(response.flashMessages().info), 'Nothing has changed since the')
      assert.lengthOf(calls, 1)
    } finally {
      restoreFakeAiProvider()
    }
  })

  test("une sortie illisible reste une erreur : rien d'enregistré, pas de « rien à signaler » (#1345)", async ({
    client,
    assert,
  }) => {
    swapFakeAiProvider('pas du JSON')
    try {
      const user = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/engines/${engine.id}/suggestions`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertFlashMissing('info')
      assert.property(response.flashMessages(), 'error')
      assert.isNull(await AiAnalysis.query().where('boatEngineId', engine.id).first())
    } finally {
      restoreFakeAiProvider()
    }
  })

  test('the deferred aiSuggestions prop is never null without any analysis (#478)', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

    const response = await client
      .get(`/boats/${boat.id}/engines/${engine.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/engine_show', ['aiSuggestions'])

    response.assertStatus(200)
    const props = response.inertiaProps as { aiSuggestions: unknown }
    assert.deepEqual(props.aiSuggestions, { analyzed: false, suggestions: [] })
  })

  test('the deferred aiSuggestions prop surfaces a scheduled analysis (userId NULL)', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

    // Ligne générée par le job planifié : pas d'utilisateur déclencheur, mais
    // visible de tous les membres de l'organisation. Locale `en` : celle de la
    // requête de test (locale par défaut), le filtre #460 s'applique.
    await AiAnalysisFactory.merge({
      userId: null,
      organizationId: user.organizationId!,
      boatId: boat.id,
      boatEngineId: engine.id,
      kind: 'engine_suggestions',
      locale: 'en',
      responseText: JSON.stringify([{ text: 'Scheduled suggestion' }]),
      createdAt: DateTime.now(),
    }).create()

    const response = await client
      .get(`/boats/${boat.id}/engines/${engine.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/engine_show', ['aiSuggestions'])

    response.assertStatus(200)
    const props = response.inertiaProps as { aiSuggestions: unknown }
    assert.deepEqual(props.aiSuggestions, {
      analyzed: true,
      suggestions: [{ text: 'Scheduled suggestion' }],
    })
  })

  for (const plan of ['starter', 'pro'] as const) {
    test(`a role without boats.view is denied before the plan check (${plan})`, async ({
      client,
      assert,
    }) => {
      const admin = await createAdminUser(plan)
      const mechanic = await createMechanicUser(admin.organizationId!)
      const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()
      const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/engines/${engine.id}/suggestions`)
        .loginAs(mechanic)
        .redirects(0)

      // « accès refusé », pas « quota » (#1195) — même ordre que fleetAnalysis.
      response.assertStatus(302)
      response.assertFlashMessage('error', 'Access denied')
      assert.property(response.flashMessages().errorsBag as object, 'E_AUTHORIZATION_FAILURE')
    })
  }
})
