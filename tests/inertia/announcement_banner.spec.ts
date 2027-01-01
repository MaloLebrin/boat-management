import { flushPromises, mount } from '@vue/test-utils'
import { renderToString } from '@vue/server-renderer'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, reactive } from 'vue'

const page = reactive<{ props: Record<string, unknown> }>({ props: {} })

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page }))
vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (k: string) => k }) }))

import AnnouncementBanner from '../../inertia/components/layout/AnnouncementBanner.vue'
import { ANNOUNCEMENTS_DISMISSED_MAX } from '../../shared/constants/announcement'
import type { SharedAnnouncement } from '../../shared/types/announcement'

const STORAGE_KEY = 'fleetai:dismissed-announcements'
const BANNER = '[data-testid="announcement-banner"]'
const DISMISS = '[data-testid="announcement-dismiss"]'

const maintenance: SharedAnnouncement = {
  key: '1:100',
  kind: 'maintenance',
  message: 'Coupure dimanche à 22 h.',
}
const feature: SharedAnnouncement = { key: '2:100', kind: 'feature', message: 'Export Excel.' }

function stored(): string[] {
  return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as string[]
}

/** Bandeau des annonces plateforme (#1364). */
describe('AnnouncementBanner', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.body.innerHTML = ''
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('rien sans annonce, ni quand la prop est absente', () => {
    page.props = { platformAnnouncements: [] }
    expect(mount(AnnouncementBanner).find(BANNER).exists()).toBe(false)
    page.props = {}
    expect(mount(AnnouncementBanner).find(BANNER).exists()).toBe(false)
  })

  test('affiche la première annonce, son type en toutes lettres', () => {
    page.props = { platformAnnouncements: [maintenance, feature] }
    const banner = mount(AnnouncementBanner).get(BANNER)
    expect(banner.attributes('role')).toBe('status')
    expect(banner.text()).toContain('common.announcement.kinds.maintenance')
    expect(banner.text()).toContain('Coupure dimanche à 22 h.')
    expect(banner.text()).not.toContain('Export Excel.')
  })

  test('le message est du texte : le HTML est échappé', () => {
    page.props = {
      platformAnnouncements: [{ ...feature, message: '<img src=x onerror=alert(1)>' }],
    }
    const wrapper = mount(AnnouncementBanner)
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
  })

  test('fermer montre la suivante, puis rien, et rend le focus au contenu', async () => {
    const main = document.createElement('main')
    main.id = 'main'
    main.tabIndex = -1
    document.body.append(main)
    page.props = { platformAnnouncements: [maintenance, feature] }
    const wrapper = mount(AnnouncementBanner, { attachTo: document.body })
    expect(wrapper.get(DISMISS).attributes('aria-label')).toBe('common.announcement.dismiss')

    await wrapper.get(DISMISS).trigger('click')
    expect(wrapper.text()).toContain('Export Excel.')
    expect(document.activeElement).not.toBe(main)

    await wrapper.get(DISMISS).trigger('click')
    await flushPromises()
    expect(wrapper.find(BANNER).exists()).toBe(false)
    expect(document.activeElement).toBe(main)
    expect(stored()).toEqual(['1:100', '2:100'])
    wrapper.unmount()
  })

  test('une annonce fermée le reste au montage suivant ; modifiée, elle revient', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['1:100']))
    page.props = { platformAnnouncements: [maintenance] }
    const wrapper = mount(AnnouncementBanner)
    await flushPromises()
    expect(wrapper.find(BANNER).exists()).toBe(false)

    page.props = { platformAnnouncements: [{ ...maintenance, key: '1:200' }] }
    await flushPromises()
    expect(wrapper.find(BANNER).exists()).toBe(true)
  })

  test('ne garde que les fermetures les plus récentes', async () => {
    const old = Array.from({ length: ANNOUNCEMENTS_DISMISSED_MAX }, (_, i) => `old:${i}`)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    page.props = { platformAnnouncements: [maintenance] }
    const wrapper = mount(AnnouncementBanner)
    await flushPromises()
    await wrapper.get(DISMISS).trigger('click')
    expect(stored()).toHaveLength(ANNOUNCEMENTS_DISMISSED_MAX)
    expect(stored().at(-1)).toBe('1:100')
    expect(stored()).not.toContain('old:0')
  })

  test.each(['{pas du json', '{"a":1}', '[1,null]'])(
    'stockage corrompu (%s) : l’annonce s’affiche',
    async (raw) => {
      window.localStorage.setItem(STORAGE_KEY, raw)
      page.props = { platformAnnouncements: [maintenance] }
      const wrapper = mount(AnnouncementBanner)
      await flushPromises()
      expect(wrapper.find(BANNER).exists()).toBe(true)
    }
  )

  test('stockage bloqué : la fermeture vaut quand même pour la page', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqué')
      },
      setItem: () => {
        throw new Error('bloqué')
      },
    })
    page.props = { platformAnnouncements: [maintenance] }
    const wrapper = mount(AnnouncementBanner)
    await flushPromises()
    await wrapper.get(DISMISS).trigger('click')
    expect(wrapper.find(BANNER).exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  test('en impersonation : visible même si l’admin l’a fermée, et sans bouton', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['1:100']))
    page.props = { platformAnnouncements: [maintenance], impersonation: { userEmail: 'a@b.c' } }
    const wrapper = mount(AnnouncementBanner)
    await flushPromises()
    expect(wrapper.find(BANNER).exists()).toBe(true)
    expect(wrapper.find(DISMISS).exists()).toBe(false)
  })

  test('hydratation : le HTML du serveur porte l’annonce, masquée après le montage', async () => {
    page.props = { platformAnnouncements: [maintenance] }
    const html = await renderToString(createSSRApp(AnnouncementBanner))
    expect(html).toContain('Coupure dimanche à 22 h.')

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['1:100']))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const root = document.createElement('div')
    root.innerHTML = html
    const app = createSSRApp(AnnouncementBanner)
    app.mount(root)
    await flushPromises()
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(root.querySelector(BANNER)).toBeNull()
    app.unmount()
  })
})
