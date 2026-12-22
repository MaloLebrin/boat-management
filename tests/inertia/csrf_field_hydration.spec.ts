import { renderToString } from '@vue/server-renderer'
import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import CsrfField from '../../inertia/components/auth/CsrfField.vue'
import { mountPage } from '../../inertia/utils/hydration'

/**
 * Champ `_csrf` du HTML serveur (#1197). Shield lit `_csrf` avant l'en-tête
 * `X-XSRF-TOKEN` : un champ resté dans la page hydratée ferait échouer les
 * soumissions Inertia dès que le jeton de la page est périmé.
 */
const props = vi.hoisted(() => ({ csrfToken: undefined as string | undefined }))
vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props }) }))

const Host = defineComponent({ render: () => h('form', [h(CsrfField), h('button', 'Envoyer')]) })

async function renderOnServer(): Promise<string> {
  vi.stubGlobal('window', undefined)
  try {
    return await renderToString(createSSRApp(Host))
  } finally {
    vi.unstubAllGlobals()
  }
}

afterEach(() => {
  document.body.innerHTML = ''
  props.csrfToken = undefined
  vi.restoreAllMocks()
})

test("le champ est dans le HTML serveur, puis disparaît après l'hydratation sans mismatch", async () => {
  props.csrfToken = 'jeton'
  const container = document.createElement('div')
  container.innerHTML = await renderOnServer()
  document.body.append(container)
  expect(container.querySelector<HTMLInputElement>('input[name="_csrf"]')?.value).toBe('jeton')

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  mountPage(container, () => createSSRApp(Host).mount(container))
  await nextTick()

  expect([...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')).not.toMatch(
    /Hydration/
  )
  expect(container.querySelector('input[name="_csrf"]')).toBeNull()
  expect(container.querySelector('button')).not.toBeNull()
})

test('aucun champ vide quand le jeton est absent', async () => {
  expect(await renderOnServer()).not.toContain('_csrf')
})

test('aucun champ sur une page montée par une navigation Inertia', () => {
  props.csrfToken = 'jeton'
  const container = document.createElement('div')
  mountPage(container, () => createSSRApp(Host).mount(container))
  expect(container.querySelector('input[name="_csrf"]')).toBeNull()
})
