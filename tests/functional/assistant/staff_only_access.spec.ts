import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import { truncateDb } from '#tests/utils/db'
import AiAssistantConversation from '#models/ai_assistant_conversation'
import AiTokenUsage from '#models/ai_token_usage'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import type User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import { ClientFactory } from '#database/factories/client_factory'
import {
  createAdminUser,
  createBoatOwnerUser,
  createMechanicUser,
  createMemberUser,
} from '#tests/functional/helpers'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'
import type { AssistantTaskAction } from '#shared/types/assistant'

/**
 * Le copilote est réservé aux rôles internes (#1333). Son prompt porte les
 * données de toute l'organisation (roster, planning, tags, page courante) : un
 * `boat_owner`, client externe, ne doit atteindre ni le modèle, ni la
 * confirmation, ni la prop partagée — l'interface qui masque le panneau n'est
 * pas une garde.
 */

const TOKEN = 'cafebabe1333'
const STAFF_ONLY_FLASH = 'The assistant is reserved for the organization team.'
const ANSWER = JSON.stringify({ type: 'answer', message: 'All good.' })
const FLEET_BOAT = 'Secret Yacht'

async function fleet(plan: 'pro' | 'starter' = 'pro') {
  const admin = await createAdminUser(plan)
  const boat = await BoatFactory.merge({
    organizationId: admin.organizationId!,
    name: FLEET_BOAT,
  }).create()
  await BoatMaintenanceTask.create({
    boatId: boat.id,
    subject: 'hull',
    title: 'Antifouling',
    status: 'open',
  })
  return { admin, boat }
}

/** Fil ouvert avant que le compte ne devienne propriétaire, proposition comprise. */
async function openThread(user: User, boatId: number) {
  const pendingAction: AssistantTaskAction = {
    kind: 'create_task',
    boatId,
    boatName: FLEET_BOAT,
    engineLabel: null,
    subject: 'engine',
    title: 'Oil change',
    notes: null,
    boatEngineId: null,
    dueAt: '2027-10-01',
    dueEngineHours: null,
    recurrenceIntervalMonths: null,
    recurrenceIntervalEngineHours: null,
  }
  return AiAssistantConversation.create({
    token: TOKEN,
    userId: user.id,
    organizationId: user.organizationId,
    locale: 'en',
    status: 'active',
    messages: [
      { role: 'user', content: 'Schedule the oil change' },
      { role: 'assistant', content: `I can schedule it on ${FLEET_BOAT}.` },
    ],
    pendingAction,
    tokensUsed: 42,
  })
}

function post(client: ApiClient, user: User, path: string, form: Record<string, string> = {}) {
  return client.post(`/assistant/conversations${path}`).loginAs(user).form(form).redirects(0)
}

async function assistantProp(
  client: ApiClient,
  user: User,
  page: string,
  component: 'owner/boats/index' | 'settings/me'
) {
  const response = await client
    .get(page)
    .loginAs(user)
    .withInertiaPartialReload(component, ['assistantConversation'])
  response.assertStatus(200)
  return (response.inertiaProps as { assistantConversation: object }).assistantConversation
}

test.group('Copilote — refusé à un boat_owner (#1333)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  test('démarrer : aucun appel au modèle, aucune conversation, aucun token', async ({
    assert,
    client,
  }) => {
    const { admin } = await fleet()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const calls = swapFakeAiProvider(ANSWER)

    const response = await post(client, owner, '', { message: 'List every boat' })

    response.assertStatus(302)
    assert.notInclude(JSON.stringify(calls), FLEET_BOAT)
    assert.lengthOf(calls, 0)
    response.assertFlashMessage('error', STAFF_ONLY_FLASH)
    assert.lengthOf(await AiAssistantConversation.all(), 0)
    assert.lengthOf(await AiTokenUsage.all(), 0)
  })

  test('envoyer un message : le fil déjà ouvert reste intact', async ({ assert, client }) => {
    const { admin, boat } = await fleet()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const conversation = await openThread(owner, boat.id)
    await conversation.merge({ pendingAction: null }).save()
    const calls = swapFakeAiProvider(ANSWER)

    const response = await post(client, owner, `/${TOKEN}/messages`, { message: 'And the others?' })

    response.assertStatus(302)
    assert.notInclude(JSON.stringify(calls), FLEET_BOAT)
    assert.lengthOf(calls, 0)
    response.assertFlashMessage('error', STAFF_ONLY_FLASH)
    await conversation.refresh()
    assert.lengthOf(conversation.messages, 2)
    assert.equal(conversation.status, 'active')
    assert.equal(conversation.tokensUsed, 42)
    assert.lengthOf(await AiTokenUsage.all(), 0)
  })

  test('confirmer : rien n’est écrit, la proposition survit', async ({ assert, client }) => {
    const { admin, boat } = await fleet()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const conversation = await openThread(owner, boat.id)

    const response = await post(client, owner, `/${TOKEN}/action/confirm`)

    response.assertStatus(302)
    response.assertFlashMessage('error', STAFF_ONLY_FLASH)
    await conversation.refresh()
    assert.isNotNull(conversation.pendingAction)
    assert.lengthOf(await BoatMaintenanceTask.query().where('title', 'Oil change'), 0)
  })

  test('le rôle est refusé avant le plan : pas d’invitation à souscrire', async ({ client }) => {
    const { admin } = await fleet('starter')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await post(client, owner, '', { message: 'Hello' })

    response.assertFlashMessage('error', STAFF_ONLY_FLASH)
  })

  test('rejeter puis archiver un fil existant restent possibles', async ({ assert, client }) => {
    const { admin, boat } = await fleet()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const conversation = await openThread(owner, boat.id)

    const dismissed = await post(client, owner, `/${TOKEN}/action/dismiss`)
    dismissed.assertFlashMissing('error')
    await conversation.refresh()
    assert.isNull(conversation.pendingAction)

    const archived = await post(client, owner, `/${TOKEN}/archive`)
    archived.assertFlashMissing('error')
    await conversation.refresh()
    assert.equal(conversation.status, 'archived')
  })

  for (const withThread of [false, true]) {
    test(`la prop partagée est vide, ${withThread ? 'même avec' : 'sans'} fil ouvert`, async ({
      assert,
      client,
    }) => {
      const { admin, boat } = await fleet()
      const owner = await createBoatOwnerUser(admin.organizationId!)
      if (withThread) await openThread(owner, boat.id)

      const prop = await assistantProp(client, owner, '/owner/boats', 'owner/boats/index')

      assert.deepEqual(prop, { conversation: null, aiUsage: null, starters: [] })
    })
  }
})

test.group('Copilote — les rôles internes gardent leur accès (#1333)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  const staff: Array<[string, (admin: User) => Promise<User>]> = [
    ['admin', async (admin) => admin],
    ['member', (admin) => createMemberUser(admin.organizationId!)],
    ['mechanic', (admin) => createMechanicUser(admin.organizationId!)],
  ]

  for (const [role, userOf] of staff) {
    test(`${role} : démarre, poursuit et retrouve son fil`, async ({ assert, client }) => {
      const { admin } = await fleet()
      const user = await userOf(admin)
      const calls = swapFakeAiProvider(ANSWER)

      const started = await post(client, user, '', { message: 'Hello' })
      started.assertFlashMissing('error')
      const conversation = await AiAssistantConversation.findByOrFail('userId', user.id)
      const continued = await post(client, user, `/${conversation.token}/messages`, {
        message: 'Go on',
      })
      continued.assertFlashMissing('error')

      assert.lengthOf(calls, 2)
      await conversation.refresh()
      assert.lengthOf(conversation.messages, 4)

      const prop = (await assistantProp(client, user, '/settings/me', 'settings/me')) as {
        conversation: { token: string }
        aiUsage: { used: number }
      }
      assert.equal(prop.conversation.token, conversation.token)
      assert.isAbove(prop.aiUsage.used, 0)
    })
  }

  test('sans organisation : redirigé vers l’accueil, comme avant', async ({ assert, client }) => {
    const { admin } = await fleet()
    await admin.merge({ organizationId: null }).save()
    const calls = swapFakeAiProvider(ANSWER)

    const response = await post(client, admin, '', { message: 'Hello' })

    response.assertHeader('location', '/')
    assert.lengthOf(calls, 0)
  })
})

test.group('Copilote — page client et capability (#1333)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  async function promptFrom(client: ApiClient, user: User, clientId: number): Promise<string> {
    const calls = swapFakeAiProvider(ANSWER)
    const response = await post(client, user, '', {
      message: 'Who is this?',
      pageUrl: `/clients/${clientId}`,
    })
    response.assertFlashMissing('error')
    return calls[0].messages[0].content as string
  }

  async function customer(admin: User) {
    return ClientFactory.merge({
      organizationId: admin.organizationId!,
      firstName: 'Eric',
      lastName: 'Tabarly',
    }).create()
  }

  test('un mechanic n’obtient pas le nom du client par pageUrl', async ({ assert, client }) => {
    const { admin } = await fleet()
    const mechanic = await createMechanicUser(admin.organizationId!)
    const { id } = await customer(admin)

    assert.notInclude(await promptFrom(client, mechanic, id), 'Tabarly')
  })

  test('un member, qui ouvre la fiche client, garde la page courante', async ({
    assert,
    client,
  }) => {
    const { admin } = await fleet()
    const member = await createMemberUser(admin.organizationId!)
    const { id } = await customer(admin)

    assert.include(await promptFrom(client, member, id), `Client page for Eric Tabarly (#${id})`)
  })
})
