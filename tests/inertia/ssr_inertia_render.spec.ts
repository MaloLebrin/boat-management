// @vitest-environment node
import { createInertiaApp } from '@inertiajs/vue3'
import { renderToString } from '@vue/server-renderer'
import { expect, test } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import { useAssistantPanel } from '../../inertia/composables/use_assistant_panel'
import { useNotifications } from '../../inertia/composables/use_notifications'

/**
 * Rendu serveur complet par Inertia (#1074), sans doublon de `usePage` : la
 * même chaîne que `inertia/ssr.ts` (`createInertiaApp` + `renderToString`),
 * pour l'utilisateur A puis pour B dans le même process. Le HTML de B ne doit
 * rien contenir de A. `ssr_module_state.spec.ts` couvre le cas entrelacé.
 */

const Page = defineComponent({
  setup() {
    const { unreadCount, recentNotifications } = useNotifications()
    const { conversation, aiUsage, hasLoaded } = useAssistantPanel()
    return () =>
      h('main', [
        h('p', `unread=${unreadCount.value}`),
        h('p', `titles=${recentNotifications.value.map((item) => item.title).join('|')}`),
        h('p', `token=${conversation.value?.token ?? 'none'}`),
        h('p', `used=${aiUsage.value?.used ?? 'none'};loaded=${hasLoaded.value}`),
      ])
  },
})

async function renderPage(props: Record<string, unknown>): Promise<string> {
  const result = await createInertiaApp({
    page: { component: 'probe', props, url: '/dashboard', version: '1' } as never,
    render: renderToString,
    resolve: () => Page,
    setup: ({ App, props: appProps, plugin }) =>
      createSSRApp({ render: () => h(App, appProps) }).use(plugin),
  })
  return (result as unknown as { body: string }).body
}

const alice = {
  user: { id: 1 },
  currentPlan: 'pro',
  notifications: {
    unreadCount: 7,
    recent: [{ id: 1, title: 'Vidange Alice', isRead: false }],
  },
  assistantConversation: {
    conversation: {
      token: 'alice-token',
      status: 'active',
      messages: [],
      pendingAction: null,
      userMessagesCount: 1,
    },
    aiUsage: { used: 4242, limit: 1_000_000 },
    starters: [],
  },
}

/** Visite complète ordinaire : ni notification, ni prop « optional » de l'assistant. */
const bob = {
  user: { id: 2 },
  currentPlan: 'pro',
  notifications: { unreadCount: 0, recent: [] },
}

test('deux pages rendues à la suite par Inertia : celle de B ne contient rien de A', async () => {
  const htmlA = await renderPage(alice)
  expect(htmlA).toContain('unread=7')
  expect(htmlA).toContain('titles=Vidange Alice')
  expect(htmlA).toContain('token=alice-token')

  const htmlB = await renderPage(bob)
  expect(htmlB).toContain('unread=0')
  expect(htmlB).toContain('token=none')
  expect(htmlB).toContain('used=none;loaded=false')
  expect(htmlB).not.toContain('Alice')
  expect(htmlB).not.toContain('alice-token')
  expect(htmlB).not.toContain('4242')
})
