import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { usePageTransitionKey } from '../../inertia/composables/use_page_transition_key'

enableAutoUnmount(afterEach)

const page = vi.hoisted(() => ({ current: { url: '/boats/new' } }))

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page.current }))

function mountKey() {
  page.current = reactive({ url: '/boats/new' })
  let key: { value: string } = { value: '' }
  mount(
    defineComponent({
      setup() {
        key = usePageTransitionKey()
        return () => h('div')
      },
    })
  )
  return () => key.value
}

async function visit(url: string, visitOptions: { only?: string[]; except?: string[] } = {}) {
  document.dispatchEvent(
    new CustomEvent('inertia:start', {
      detail: { visit: { only: visitOptions.only ?? [], except: visitOptions.except ?? [] } },
    })
  )
  page.current.url = url
  await nextTick()
}

describe('usePageTransitionKey', () => {
  test('starts from the page URL', () => {
    expect(mountKey()()).toBe('/boats/new')
  })

  test('keeps the key on a partial reload of the same path (#571)', async () => {
    const key = mountKey()
    await visit('/boats/new?brandId=3', { only: ['catalogModels', 'catalogBrandId'] })
    expect(key()).toBe('/boats/new')
  })

  test('changes the key on a full visit, even on the same path', async () => {
    const key = mountKey()
    await visit('/boats/new?brandId=3')
    expect(key()).toBe('/boats/new?brandId=3')
  })

  test('changes the key when a partial visit lands on another path', async () => {
    const key = mountKey()
    await visit('/boats/12', { only: ['boat'] })
    expect(key()).toBe('/boats/12')
  })

  test('a full visit after a partial one changes the key again', async () => {
    const key = mountKey()
    await visit('/boats/new?brandId=3', { except: ['ports'] })
    await visit('/boats')
    expect(key()).toBe('/boats')
  })

  describe("retour à l'adresse déjà affichée (#1287)", () => {
    const originalUrl = window.location.href
    afterEach(() => window.history.replaceState({}, '', originalUrl))

    test("garde la clé quand l'onglet avait changé sans qu'Inertia le sache", async () => {
      const key = mountKey()
      window.history.replaceState({}, '', '/boats/new?tab=fuel')
      await visit('/boats/new?tab=fuel')
      expect(key()).toBe('/boats/new')
    })

    test('change encore la clé si la réponse mène à un autre onglet', async () => {
      const key = mountKey()
      window.history.replaceState({}, '', '/boats/new?tab=fuel')
      await visit('/boats/new?tab=tasks')
      expect(key()).toBe('/boats/new?tab=tasks')
    })

    test('change la clé sur un retour du navigateur, sans visite', async () => {
      window.history.replaceState({}, '', '/boats/new')
      const key = mountKey()
      await visit('/boats')
      page.current.url = '/boats/new'
      await nextTick()
      expect(key()).toBe('/boats/new')
    })

    test('change la clé au retour vers une URL que la clé gardée porte déjà', async () => {
      const key = mountKey()
      window.history.replaceState({}, '', '/boats/new?tab=fuel')
      await visit('/boats/new?tab=fuel')
      const kept = key()
      await visit('/boats/new')
      expect(key()).not.toBe(kept)
    })
  })
})
