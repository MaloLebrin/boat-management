import { renderToString } from '@vue/server-renderer'
import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'

/**
 * Le serveur rend toujours le panneau Assistant fermé. Relire `localStorage`
 * dès le `setup` ouvrait le panneau au premier rendu client : l'arbre ne
 * correspondait plus au HTML reçu (écart d'hydratation, relevé en relisant
 * #1074). L'ouverture mémorisée n'est restaurée qu'au montage.
 */

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { currentPlan: 'starter' } }),
  router: { reload: vi.fn() },
}))

import { useAssistantPanel } from '../../inertia/composables/use_assistant_panel'

const Host = defineComponent({
  setup() {
    const { isOpen } = useAssistantPanel()
    return () => h('div', [isOpen.value ? h('aside', 'panneau') : null, h('p', 'page')])
  },
})

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test("s'hydrate sans mismatch quand le panneau était resté ouvert, puis le rouvre", async () => {
  vi.stubGlobal('window', undefined)
  const html = await renderToString(createSSRApp(Host))
  vi.unstubAllGlobals()
  expect(html).not.toContain('panneau')

  localStorage.setItem('fleetai:assistant:open', '1')
  const container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  createSSRApp(Host).mount(container)

  const logs = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
  expect(logs).not.toMatch(/hydration/i)

  await nextTick()
  expect(container.querySelector('aside')?.textContent).toBe('panneau')
})
