import { mount } from '@vue/test-utils'
import { router } from '@inertiajs/vue3'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import AssistantPanel from '../../inertia/components/assistant/AssistantPanel.vue'

/**
 * Plan rétrogradé alors qu'un fil est ouvert (#1195) : le panneau charge et
 * affiche encore la conversation, sans saisie, avec refus et archivage.
 */

const pageProps: Record<string, unknown> = {
  appT: {
    'assistant.newConversation': 'Nouvelle conversation',
    'assistant.proposal.dismiss': 'Refuser',
    'assistant.proposal.confirm': 'Créer la tâche',
    'assistant.planEnded.text': 'Votre plan n’inclut plus l’assistant IA.',
    'assistant.planEnded.textPending': 'Vous pouvez encore refuser la proposition.',
    'assistant.planEnded.archive': 'Archiver la conversation',
    'assistant.upsell.title': 'Découvrez votre copilote',
  },
  locale: 'fr',
  currentPlan: 'starter',
  permissions: { role: 'admin', capabilities: ['maintenance.create'] },
}

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: pageProps, url: '/' }),
  router: { reload: vi.fn(), post: vi.fn() },
}))

vi.mock('@adonisjs/inertia/vue', () => ({ Link: { template: '<a><slot /></a>' } }))

function mountPanel() {
  return mount(AssistantPanel, { global: { stubs: { UpgradePlanModal: true } } })
}

describe('AssistantPanel — plan rétrogradé (#1195)', () => {
  beforeEach(() => {
    vi.mocked(router.post).mockClear()
    vi.mocked(router.reload).mockClear()
  })

  // En premier : `hasLoaded` est un singleton du module.
  test('demande la conversation au montage, sans upsell avant la réponse', async () => {
    const wrapper = mountPanel()

    expect(router.reload).toHaveBeenCalledTimes(1)
    const options = vi.mocked(router.reload).mock.calls[0][0]!
    expect(options.only).toEqual(['assistantConversation'])
    expect(wrapper.text()).not.toContain('Découvrez votre copilote')
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)

    // Chargement terminé sans prop (échec réseau) : l'upsell, pas un vide.
    options.onFinish!({} as never)
    await nextTick()
    expect(wrapper.text()).toContain('Découvrez votre copilote')
  })

  test('fil ouvert : lecture, refus et archivage, sans saisie ni confirmation', async () => {
    pageProps.assistantConversation = {
      conversation: {
        token: 'cafebabe1195',
        messages: [{ role: 'user', content: 'Planifie la vidange' }],
        userMessagesCount: 1,
        pendingAction: {
          kind: 'create_task',
          boatId: 1,
          boatName: 'Mistral II',
          engineLabel: null,
          subject: 'engine',
          title: 'Vidange',
          notes: null,
          boatEngineId: null,
          dueAt: '2026-10-01',
          dueEngineHours: null,
          recurrenceIntervalMonths: null,
          recurrenceIntervalEngineHours: null,
        },
      },
      aiUsage: null,
    }
    const wrapper = mountPanel()

    expect(wrapper.text()).toContain('Planifie la vidange')
    expect(wrapper.text()).toContain('Vous pouvez encore refuser la proposition.')
    expect(wrapper.text()).not.toContain('Découvrez votre copilote')
    expect(wrapper.find('textarea').exists()).toBe(false)

    const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)
    expect(button('Créer la tâche')).toBeUndefined()
    expect(wrapper.find('[aria-label="Nouvelle conversation"]').exists()).toBe(false)

    await button('Refuser')!.trigger('click')
    await button('Archiver la conversation')!.trigger('click')
    expect(vi.mocked(router.post).mock.calls.map(([url]) => url)).toEqual([
      '/assistant/conversations/cafebabe1195/action/dismiss',
      '/assistant/conversations/cafebabe1195/archive',
    ])
  })

  test('sans proposition en attente, le pied ne parle pas de refus', () => {
    const shared = pageProps.assistantConversation as { conversation: object }
    pageProps.assistantConversation = {
      ...shared,
      conversation: { ...shared.conversation, pendingAction: null },
    }
    const wrapper = mountPanel()

    expect(wrapper.text()).toContain('Votre plan n’inclut plus l’assistant IA.')
    expect(wrapper.text()).not.toContain('Vous pouvez encore refuser')
  })

  test('un double-clic sur « Archiver » n’envoie qu’une requête', async () => {
    const wrapper = mountPanel()
    vi.mocked(router.post).mockImplementation((_url, _data, options) => {
      options?.onStart?.({} as never)
    })
    const archive = wrapper.findAll('button').find((b) => b.text() === 'Archiver la conversation')!

    archive.element.click()
    archive.element.click()
    await nextTick()

    expect(router.post).toHaveBeenCalledTimes(1)
    expect(archive.attributes('disabled')).toBeDefined()

    vi.mocked(router.post).mock.calls[0][2]!.onFinish!({} as never)
    await nextTick()
    expect(archive.attributes('disabled')).toBeUndefined()
    vi.mocked(router.post).mockReset()
  })

  test('sans fil ouvert, l’upsell reste seul', () => {
    pageProps.assistantConversation = { conversation: null, aiUsage: null }
    const wrapper = mountPanel()

    expect(wrapper.text()).toContain('Découvrez votre copilote')
    expect(wrapper.text()).not.toContain('Archiver la conversation')
  })
})
