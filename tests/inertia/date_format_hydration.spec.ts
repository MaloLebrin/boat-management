import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { useDateFormat } from '../../inertia/composables/use_date_format'
import { mountPage } from '../../inertia/utils/hydration'

/** Serveur et navigateur dans deux fuseaux : même premier rendu, puis heure locale (#1193). */

vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props: { appT: {}, locale: 'fr' } }) }))

const INSTANT = '2026-06-24T02:30:00.000Z'
const initialZone = process.env.TZ

const Page = defineComponent({
  props: { value: { type: null, required: true } },
  setup(props) {
    const { formatDate, formatDateTime } = useDateFormat()
    return () =>
      h('div', [
        h('p', formatDateTime(props.value as string)),
        h('p', formatDate(props.value as string)),
      ])
  },
})

async function renderOnServer(value: unknown, zone: string) {
  process.env.TZ = zone
  vi.stubGlobal('window', undefined)
  try {
    return await renderToString(createSSRApp(Page, { value }))
  } finally {
    vi.unstubAllGlobals()
  }
}

/** Hydrate `html` dans le fuseau `zone` ; rend les avertissements et le texte final. */
async function hydrateInBrowser(html: string, value: unknown, zone: string) {
  process.env.TZ = zone
  const el = document.createElement('div')
  el.innerHTML = html
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = createSSRApp(Page, { value })
  mountPage(el, () => app.mount(el))
  await nextTick()
  const logs = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
  const text = [...el.querySelectorAll('p')].map((p) => p.textContent)
  app.unmount()
  return { logs, text }
}

beforeEach(() => {
  process.env.TZ = 'UTC'
})

afterEach(() => {
  vi.restoreAllMocks()
  if (initialZone === undefined) delete process.env.TZ
  else process.env.TZ = initialZone
})

describe('dates et hydratation (#1193)', () => {
  test.each([INSTANT, Date.parse(INSTANT)])(
    "un instant (%s) s'hydrate sans écart, puis passe à l'heure du navigateur",
    async (value) => {
      const html = await renderOnServer(value, 'Europe/Paris')
      expect(html).toContain('24/06/2026 02:30')

      const { logs, text } = await hydrateInBrowser(html, value, 'America/New_York')
      expect(logs).not.toMatch(/Hydration/)
      expect(text).toEqual(['23/06/2026 22:30', '23/06/2026'])
    }
  )

  test.each(['America/New_York', 'Pacific/Auckland'])(
    'une date sans heure garde son jour (%s)',
    async (zone) => {
      const html = await renderOnServer('2026-06-24', 'UTC')
      expect(html).toContain('24/06/2026')

      const { logs, text } = await hydrateInBrowser(html, '2026-06-24', zone)
      expect(logs).not.toMatch(/Hydration/)
      expect(text[1]).toBe('24/06/2026')
    }
  )

  test('un `Date` construit dans le navigateur (calendrier) reste en heure locale', async () => {
    process.env.TZ = 'Pacific/Auckland'
    const el = document.createElement('div')
    el.innerHTML = '<div><p>24/06/2026 00:00</p><p>24/06/2026</p></div>'
    const { logs } = await hydrateInBrowser(el.innerHTML, new Date(2026, 5, 24), 'Pacific/Auckland')
    expect(logs).not.toMatch(/Hydration/)
  })

  test("sans hydratation (navigation Inertia), l'heure locale s'affiche d'emblée", () => {
    process.env.TZ = 'America/New_York'
    const wrapper = mount(Page, { props: { value: INSTANT } })
    expect(wrapper.text()).toContain('23/06/2026 22:30')
    wrapper.unmount()
  })
})
