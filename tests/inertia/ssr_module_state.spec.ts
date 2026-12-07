// @vitest-environment node
import { renderToString } from '@vue/server-renderer'
import { describe, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'

/**
 * État de module partagé en SSR (#1074).
 *
 * Le bundle SSR est chargé une seule fois par process : ces tests rejouent
 * deux rendus serveur dans le même module (environnement `node`, sans
 * `window`) et vérifient qu'aucun ne voit l'état de l'autre — à la suite, puis
 * entrelacés autour d'une frontière asynchrone.
 */

const current = vi.hoisted(() => ({ page: { props: {} as Record<string, unknown> } }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => current.page,
  router: { reload: vi.fn(), on: vi.fn() },
}))

import { useAssistantPanel } from '../../inertia/composables/use_assistant_panel'
import { useNotifications } from '../../inertia/composables/use_notifications'

type Read = () => () => string

/** Lit le composable au `setup`, puis rend — après `gate` si fourni. */
function probe(read: Read, gate?: Promise<void>) {
  return defineComponent({
    async setup() {
      const text = read()
      if (gate) await gate
      return () => h('div', text())
    },
  })
}

function render(props: Record<string, unknown>, read: Read, gate?: Promise<void>) {
  current.page = { props }
  return renderToString(createSSRApp(probe(read, gate)))
}

/** Rend A jusqu'à sa frontière asynchrone, rend B en entier, puis termine A. */
async function renderInterleaved(
  propsA: Record<string, unknown>,
  propsB: Record<string, unknown>,
  read: Read
) {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const pendingA = render(propsA, read, gate)
  const htmlB = await render(propsB, read)
  release()
  return { htmlA: await pendingA, htmlB }
}

function notification(id: number, title: string) {
  return {
    id,
    type: 'maintenance_due',
    severity: 'warning',
    title,
    body: null,
    actionUrl: null,
    metadata: null,
    readAt: null,
    isRead: false,
    createdAt: '2026-12-08T10:00:00.000Z',
  }
}

const readNotifications: Read = () => {
  const { unreadCount, recentNotifications, hasUnread } = useNotifications()
  return () =>
    `unread=${unreadCount.value};has=${hasUnread.value};titles=${recentNotifications.value
      .map((item) => item.title)
      .join('|')}`
}

const readAssistant: Read = () => {
  const { conversation, aiUsage, starters, hasLoaded, isOpen } = useAssistantPanel()
  return () =>
    `token=${conversation.value?.token ?? 'none'};used=${aiUsage.value?.used ?? 'none'};` +
    `starters=${starters.value.map((starter) => starter.id).join('|')};` +
    `loaded=${hasLoaded.value};open=${isOpen.value}`
}

const aliceNotifications = {
  user: { id: 1 },
  notifications: { unreadCount: 7, recent: [notification(1, 'Vidange Alice')] },
}
const bobNotifications = {
  user: { id: 2 },
  notifications: { unreadCount: 2, recent: [notification(2, 'Carénage Bob')] },
}

const aliceAssistant = {
  currentPlan: 'pro',
  assistantConversation: {
    conversation: {
      token: 'alice-token',
      status: 'active',
      messages: [],
      pendingAction: null,
      userMessagesCount: 3,
    },
    aiUsage: { used: 4242, limit: 1_000_000 },
    starters: [{ id: 'starter-alice', i18nKey: 'assistant.starters.fleet', params: {} }],
  },
}
/** La prop « optional » est absente d'une visite complète : rien ne l'écrase. */
const bobAssistant = { currentPlan: 'pro' }

describe('useNotifications — rendu serveur (#1074)', () => {
  test('rend les notifications de la requête en cours', async () => {
    const html = await render(aliceNotifications, readNotifications)
    expect(html).toContain('unread=7;has=true;titles=Vidange Alice')
  })

  test('deux rendus à la suite : le second ne contient rien du premier', async () => {
    await render(aliceNotifications, readNotifications)
    const html = await render({ user: { id: 2 } }, readNotifications)
    expect(html).toContain('unread=0;has=false;titles=<')
    expect(html).not.toContain('Alice')
  })

  test('deux rendus entrelacés : chacun garde ses notifications', async () => {
    const { htmlA, htmlB } = await renderInterleaved(
      aliceNotifications,
      bobNotifications,
      readNotifications
    )
    expect(htmlA).toContain('unread=7;has=true;titles=Vidange Alice')
    expect(htmlA).not.toContain('Bob')
    expect(htmlB).toContain('unread=2;has=true;titles=Carénage Bob')
    expect(htmlB).not.toContain('Alice')
  })
})

describe('useAssistantPanel — rendu serveur (#1074)', () => {
  test('rend la conversation de la requête en cours, panneau fermé', async () => {
    const html = await render(aliceAssistant, readAssistant)
    expect(html).toContain(
      'token=alice-token;used=4242;starters=starter-alice;loaded=true;open=false'
    )
  })

  test('deux rendus à la suite : le second ne contient rien du premier', async () => {
    await render(aliceAssistant, readAssistant)
    const html = await render(bobAssistant, readAssistant)
    expect(html).toContain('token=none;used=none;starters=;loaded=false;open=false')
    expect(html).not.toContain('alice')
  })

  test('deux rendus entrelacés : chacun garde sa conversation', async () => {
    const bobWithConversation = {
      currentPlan: 'pro',
      assistantConversation: {
        conversation: { ...aliceAssistant.assistantConversation.conversation, token: 'bob-token' },
        aiUsage: { used: 17, limit: 1_000_000 },
        starters: [],
      },
    }
    const { htmlA, htmlB } = await renderInterleaved(
      aliceAssistant,
      bobWithConversation,
      readAssistant
    )
    expect(htmlA).toContain('token=alice-token;used=4242;starters=starter-alice')
    expect(htmlB).toContain('token=bob-token;used=17;starters=;')
  })
})
