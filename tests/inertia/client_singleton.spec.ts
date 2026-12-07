import { afterEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { createClientSingleton, isServerRender } from '../../inertia/utils/client_singleton'
import { useAssistantPanel } from '../../inertia/composables/use_assistant_panel'
import { useNotifications } from '../../inertia/composables/use_notifications'

/**
 * `createClientSingleton` (#1074) : un singleton dans le navigateur, un état
 * neuf par appel pendant le rendu serveur.
 */

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => page,
  router: { reload: vi.fn(), on: vi.fn() },
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createClientSingleton', () => {
  test('dans le navigateur, tous les appels partagent le même état', () => {
    const factory = vi.fn(() => ({ count: ref(0) }))
    const useState = createClientSingleton(factory)

    expect(isServerRender()).toBe(false)
    useState().count.value = 3
    expect(useState().count.value).toBe(3)
    expect(factory).toHaveBeenCalledTimes(1)
  })

  test('pendant le rendu serveur, chaque appel reçoit un état neuf', () => {
    const useState = createClientSingleton(() => ({ count: ref(0) }))
    vi.stubGlobal('window', undefined)

    expect(isServerRender()).toBe(true)
    useState().count.value = 3
    expect(useState().count.value).toBe(0)
  })

  test('un rendu serveur ne touche pas au singleton déjà créé dans le navigateur', () => {
    const useState = createClientSingleton(() => ({ count: ref(0) }))
    useState().count.value = 5

    vi.stubGlobal('window', undefined)
    useState().count.value = 9
    vi.unstubAllGlobals()

    expect(useState().count.value).toBe(5)
  })
})

/** Monte un composant sonde : le composable s'exécute dans un vrai `setup`. */
function mountComposable<T>(useComposable: () => T): T {
  let result!: T
  mount(
    defineComponent({
      setup() {
        result = useComposable()
        return () => h('div')
      },
    })
  )
  return result
}

describe('singletons côté navigateur (#1074)', () => {
  test('useAssistantPanel : deux appelants partagent le panneau', () => {
    page.props = { currentPlan: 'starter' }
    const sidebar = mountComposable(useAssistantPanel)
    const layout = mountComposable(useAssistantPanel)

    sidebar.open()
    expect(layout.isOpen.value).toBe(true)
    sidebar.close()
    expect(layout.isOpen.value).toBe(false)
  })

  test('useNotifications : deux appelants lisent le même compteur', () => {
    page.props = { notifications: { unreadCount: 4, recent: [] } }
    const bell = mountComposable(useNotifications)
    expect(bell.unreadCount.value).toBe(4)

    // Le second appelant recopie ses props dans l'état partagé : le premier suit.
    page.props = { notifications: { unreadCount: 9, recent: [] } }
    const card = mountComposable(useNotifications)
    expect(card.unreadCount.value).toBe(9)
    expect(bell.unreadCount.value).toBe(9)
  })
})
