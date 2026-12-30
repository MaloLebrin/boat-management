import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import app from '@adonisjs/core/services/app'
import { BoatFactory } from '#database/factories/boat_factory'
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { createAdminUser, createMechanicUser } from '#tests/functional/helpers'
import BoatHullService from '#services/boat_hull_service'
import AiAnalysis from '#models/ai_analysis'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'

test.group('AI boat suggestions — boatSuggestions (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('POST /ai/boats/:id/suggestions redirects to /login when unauthenticated', async ({
    client,
  }) => {
    const response = await client.post('/ai/boats/1/suggestions').redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
  })

  test('POST /ai/boats/:id/suggestions redirects silently when boat not found', async ({
    client,
  }) => {
    const user = await UserFactory.with('organization', 1, (org) =>
      org.merge({ plan: 'pro' })
    ).create()

    const response = await client.post('/ai/boats/999999/suggestions').loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/boats/999999')
    response.assertFlashMissing('error')
  })

  test('POST /ai/boats/:id/suggestions re-throws AuthorizationException when bouncer denies', async ({
    client,
    assert,
  }) => {
    const orgA = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const orgB = await OrganizationFactory.create()
    const user = await UserFactory.merge({ organizationId: orgA.id }).create()
    const boatFromOrgB = await BoatFactory.merge({ organizationId: orgB.id }).create()

    // Bypass getForUserOrFail org-scoping to force BoatPolicy.view to return false
    // and verify E_AUTHORIZATION_FAILURE is re-thrown (not swallowed as analysisError)
    app.container.swap(
      BoatHullService,
      () =>
        ({
          getForUserOrFail: async () => boatFromOrgB,
        }) as unknown as BoatHullService
    )

    try {
      const response = await client
        .post(`/ai/boats/${boatFromOrgB.id}/suggestions`)
        .loginAs(user)
        .redirects(0)

      // Bouncer redirects back for POST HTML requests and flashes errorsBag.E_AUTHORIZATION_FAILURE
      response.assertStatus(302)
      assert.property(response.flashMessages(), 'errorsBag')
      assert.property(response.flashMessages().errorsBag as object, 'E_AUTHORIZATION_FAILURE')
    } finally {
      app.container.restore(BoatHullService)
    }
  })

  for (const plan of ['starter', 'pro'] as const) {
    test(`a role without boats.view is denied before the plan check (${plan})`, async ({
      client,
      assert,
    }) => {
      const admin = await createAdminUser(plan)
      const mechanic = await createMechanicUser(admin.organizationId!)
      const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/suggestions`)
        .loginAs(mechanic)
        .redirects(0)

      // « accès refusé », pas « quota » (#1195) — même ordre que fleetAnalysis.
      response.assertStatus(302)
      response.assertFlashMessage('error', 'Access denied')
      assert.property(response.flashMessages().errorsBag as object, 'E_AUTHORIZATION_FAILURE')
    })
  }

  test("« rien à signaler » : analyse vide enregistrée et message d'information (#1345)", async ({
    client,
    assert,
  }) => {
    swapFakeAiProvider('{"suggestions":[]}')
    try {
      const admin = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/suggestions`)
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', `/boats/${boat.id}`)
      response.assertFlashMissing('error')
      response.assertFlashMessage('info', 'Analysis complete: nothing to report for now.')

      const analysis = await AiAnalysis.query()
        .where('kind', 'boat_suggestions')
        .where('boatId', boat.id)
        .firstOrFail()
      assert.deepEqual(JSON.parse(analysis.responseText), [])
    } finally {
      restoreFakeAiProvider()
    }
  })

  test('des suggestions trouvées ne déclenchent pas le message « rien à signaler » (#1345)', async ({
    client,
  }) => {
    swapFakeAiProvider('{"suggestions":[{"text":"Remplacer les fusées périmées"}]}')
    try {
      const admin = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()

      const response = await client
        .post(`/ai/boats/${boat.id}/suggestions`)
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      response.assertFlashMissing('info')
      response.assertFlashMissing('error')
    } finally {
      restoreFakeAiProvider()
    }
  })

  test("l'analyse de flotte part du contexte enrichi et accepte la liste vide (#1345)", async ({
    client,
    assert,
  }) => {
    const calls = swapFakeAiProvider('{"suggestions":[]}')
    try {
      const admin = await createAdminUser()
      await BoatFactory.merge({ organizationId: admin.organizationId!, name: 'Vaurien' }).create()

      const response = await client.post('/ai/fleet-analysis').loginAs(admin).redirects(0)

      response.assertStatus(302)
      response.assertFlashMissing('error')
      // Le panneau du tableau de bord affiche lui-même « aucune suggestion ».
      response.assertFlashMissing('info')

      const userMessage = calls[0].messages.find((message) => message.role === 'user')!.content
      assert.include(userMessage, "Today's date:")
      assert.include(userMessage, 'Safety compliance:')
      assert.include(userMessage, 'Vaurien')
      const analysis = await AiAnalysis.query()
        .where('kind', 'fleet_analysis')
        .where('userId', admin.id)
        .firstOrFail()
      assert.deepEqual(JSON.parse(analysis.responseText), [])
    } finally {
      restoreFakeAiProvider()
    }
  })

  for (const [label, reply, message] of [
    [
      'avec suggestions',
      '{"suggestions":[{"text":"Remplacer les fusées périmées"}]}',
      'it still applies',
    ],
    ['vide', '{"suggestions":[]}', 'still nothing to report'],
  ] as const) {
    test(`refresh sans changement (analyse ${label}) : réutilisée, et l'écran le dit (#1346)`, async ({
      client,
      assert,
    }) => {
      const calls = swapFakeAiProvider(reply)
      try {
        const admin = await createAdminUser()
        const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()
        const refresh = () =>
          client.post(`/ai/boats/${boat.id}/suggestions`).loginAs(admin).redirects(0)
        await refresh()

        const response = await refresh()

        response.assertStatus(302)
        response.assertHeader('location', `/boats/${boat.id}`)
        response.assertFlashMissing('error')
        const info = String(response.flashMessages().info)
        assert.include(info, 'Nothing has changed since the')
        assert.include(info, message)
        assert.include(info, 'no tokens were used')
        assert.lengthOf(calls, 1)
      } finally {
        restoreFakeAiProvider()
      }
    })
  }

  test("l'analyse de flotte inchangée est réutilisée, avec un message (#1346)", async ({
    client,
    assert,
  }) => {
    const calls = swapFakeAiProvider('{"suggestions":[{"text":"Contrôler Vaurien"}]}')
    try {
      const admin = await createAdminUser()
      await BoatFactory.merge({ organizationId: admin.organizationId!, name: 'Vaurien' }).create()
      const refresh = () => client.post('/ai/fleet-analysis').loginAs(admin).redirects(0)
      const first = await refresh()
      first.assertFlashMissing('info')

      const second = await refresh()

      second.assertHeader('location', '/')
      assert.include(String(second.flashMessages().info), 'Nothing has changed since the')
      assert.lengthOf(calls, 1)
    } finally {
      restoreFakeAiProvider()
    }
  })

  test('a starter plan is refused with the quota flash when the role is allowed', async ({
    client,
  }) => {
    const admin = await createAdminUser('starter')
    const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()

    const response = await client
      .post(`/ai/boats/${boat.id}/suggestions`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'AI features are not available on your current plan. Upgrade to Pro or Enterprise.'
    )
  })
})
