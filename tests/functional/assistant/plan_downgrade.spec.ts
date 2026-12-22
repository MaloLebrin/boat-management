import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import { truncateDb } from '#tests/utils/db'
import AiAssistantConversation from '#models/ai_assistant_conversation'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import Organization from '#models/organization'
import type User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'
import type { AssistantTaskAction } from '#shared/types/assistant'

/**
 * Plan rétrogradé alors qu'un fil est ouvert et qu'une proposition attend
 * (#1195) : rejeter et archiver n'appellent pas le modèle et restent possibles ;
 * tout ce qui consomme l'IA ou exécute une proposition reste refusé.
 */

const TOKEN = 'cafebabe1195'
const AI_QUOTA_FLASH =
  'AI features are not available on your current plan. Upgrade to Pro or Enterprise.'
const CHAT_NOT_FOUND_FLASH = 'Conversation not found.'

/** Admin passé de Pro à Starter après que le copilote a proposé une tâche. */
async function downgradedWithProposal() {
  const user = await createAdminUser('pro')
  const boat = await BoatFactory.merge({
    organizationId: user.organizationId!,
    name: 'Mistral II',
  }).create()
  const pendingAction: AssistantTaskAction = {
    kind: 'create_task',
    boatId: boat.id,
    boatName: 'Mistral II',
    engineLabel: null,
    subject: 'engine',
    title: 'Oil change',
    notes: null,
    boatEngineId: null,
    dueAt: '2026-10-01',
    dueEngineHours: null,
    recurrenceIntervalMonths: null,
    recurrenceIntervalEngineHours: null,
  }
  const conversation = await AiAssistantConversation.create({
    token: TOKEN,
    userId: user.id,
    organizationId: user.organizationId,
    locale: 'en',
    status: 'active',
    messages: [
      { role: 'user', content: 'Schedule the oil change' },
      { role: 'assistant', content: 'I can schedule it.' },
    ],
    pendingAction,
    tokensUsed: 42,
  })
  await downgrade(user)
  return { user, conversation }
}

async function downgrade(user: User) {
  const organization = await Organization.findOrFail(user.organizationId!)
  await organization.merge({ plan: 'starter' }).save()
}

function post(client: ApiClient, user: User, path: string, form: Record<string, string> = {}) {
  return client.post(`/assistant/conversations${path}`).loginAs(user).form(form).redirects(0)
}

test.group('Copilote — plan rétrogradé (#1195)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  test('la proposition en attente se rejette', async ({ assert, client }) => {
    const { user, conversation } = await downgradedWithProposal()

    const response = await post(client, user, `/${TOKEN}/action/dismiss`)

    response.assertStatus(302)
    response.assertFlashMissing('error')
    await conversation.refresh()
    assert.isNull(conversation.pendingAction)
    assert.equal(conversation.status, 'active')
    assert.equal(conversation.messages.at(-1)!.card?.kind, 'task_dismissed')
    assert.lengthOf(await BoatMaintenanceTask.all(), 0)
  })

  test('la conversation s’archive, proposition comprise', async ({ assert, client }) => {
    const { user, conversation } = await downgradedWithProposal()

    const response = await post(client, user, `/${TOKEN}/archive`)

    response.assertStatus(302)
    response.assertFlashMissing('error')
    await conversation.refresh()
    assert.equal(conversation.status, 'archived')
    assert.isNull(conversation.pendingAction)
  })

  test('la conversation reste servie au panneau', async ({ assert, client }) => {
    const { user } = await downgradedWithProposal()

    const response = await client
      .get('/dashboard')
      .loginAs(user)
      .withInertiaPartialReload('dashboard', ['assistantConversation'])

    response.assertStatus(200)
    const props = response.inertiaProps as {
      assistantConversation: { conversation: { token: string; pendingAction: object | null } }
    }
    assert.equal(props.assistantConversation.conversation.token, TOKEN)
    assert.isNotNull(props.assistantConversation.conversation.pendingAction)
  })

  test('sans fil ouvert, ni consommation ni suggestions ne sont calculées', async ({
    assert,
    client,
  }) => {
    const user = await createAdminUser('starter')

    const response = await client
      .get('/dashboard')
      .loginAs(user)
      .withInertiaPartialReload('dashboard', ['assistantConversation'])

    response.assertStatus(200)
    const props = response.inertiaProps as { assistantConversation: object }
    assert.deepEqual(props.assistantConversation, {
      conversation: null,
      aiUsage: null,
      starters: [],
    })
  })

  test('confirmer reste refusé : rien n’est écrit, la proposition survit', async ({
    assert,
    client,
  }) => {
    const { user, conversation } = await downgradedWithProposal()

    const response = await post(client, user, `/${TOKEN}/action/confirm`)

    response.assertStatus(302)
    response.assertFlashMessage('error', AI_QUOTA_FLASH)
    await conversation.refresh()
    assert.isNotNull(conversation.pendingAction)
    assert.lengthOf(await BoatMaintenanceTask.all(), 0)
  })

  for (const [label, path] of [
    ['démarrer une conversation', ''],
    ['envoyer un message', `/${TOKEN}/messages`],
  ]) {
    test(`${label} reste refusé, sans appel au modèle`, async ({ assert, client }) => {
      const { user, conversation } = await downgradedWithProposal()
      const calls = swapFakeAiProvider('{"type":"answer","message":"ok"}')

      const response = await post(client, user, path, { message: 'Hello' })

      response.assertStatus(302)
      response.assertFlashMessage('error', AI_QUOTA_FLASH)
      assert.lengthOf(calls, 0)
      await conversation.refresh()
      assert.equal(conversation.status, 'active')
      assert.lengthOf(conversation.messages, 2)
    })
  }

  for (const action of ['action/dismiss', 'archive']) {
    test(`${action} : le fil d’autrui reste introuvable, même organisation ou non`, async ({
      assert,
      client,
    }) => {
      const { user, conversation } = await downgradedWithProposal()
      const outsider = await createAdminUser('starter')
      const colleague = await createAdminUser('starter')
      await colleague.merge({ organizationId: user.organizationId }).save()

      for (const intruder of [outsider, colleague]) {
        const response = await post(client, intruder, `/${TOKEN}/${action}`)

        response.assertStatus(302)
        response.assertFlashMessage('error', CHAT_NOT_FOUND_FLASH)
        await conversation.refresh()
        assert.equal(conversation.status, 'active')
        assert.isNotNull(conversation.pendingAction)
      }
    })
  }
})
