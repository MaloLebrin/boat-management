import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import AssistantEntryButton from '../../inertia/components/assistant/AssistantEntryButton.vue'
import Logo from '../../inertia/components/Logo.vue'
import MobileSidebarDrawer from '../../inertia/components/layout/MobileSidebarDrawer.vue'
import { appBrandOf, isUnbrandedPage, UNBRANDED_PAGES } from '../../inertia/utils/app_brand'
import { pageTitle } from '../../inertia/utils/page_title'

const page = vi.hoisted(() => ({
  url: '/dashboard',
  component: 'dashboard',
  props: {} as Record<string, unknown>,
}))

vi.mock('@inertiajs/vue3', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@inertiajs/vue3')>()),
  usePage: () => page,
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
  Form: { template: '<form><slot /></form>' },
}))

const branding = {
  appName: 'Ponant Manager' as string | null,
  logoUrl: null as string | null,
  primaryColor: null,
  secondaryColor: null,
}

/** Sans marque blanche — ou sans le plan qui l'ouvre — le serveur ne partage pas `branding`. */
function visit(shared: typeof branding | undefined, component = 'dashboard', path = '/dashboard') {
  page.component = component
  page.props = {
    path,
    branding: shared,
    appT: { 'assistant.open': 'Ouvrir l’assistant {appName}' },
    locale: 'fr',
    flash: {},
    permissions: { role: 'admin', capabilities: [] },
  }
}

const drawer = () =>
  mount(MobileSidebarDrawer, {
    props: { open: true },
    global: { stubs: { transition: false, NavScrollArea: true } },
  })

beforeEach(() => visit(undefined))

describe('navigation', () => {
  test('affiche le nom et le logo personnalisés à la place de FleetAi', () => {
    visit({ ...branding, logoUrl: 'https://res.cloudinary.com/logo.png' })

    for (const wrapper of [mount(Logo), drawer()]) {
      expect(wrapper.text()).toContain('Ponant Manager')
      expect(wrapper.html()).not.toContain('FleetAi')
      expect(wrapper.text()).not.toContain('Fleet intelligence')
      expect(wrapper.find('img').attributes()).toMatchObject({
        src: 'https://res.cloudinary.com/logo.png',
        alt: 'Ponant Manager',
      })
    }
  })

  test("l'entrée de l'assistant porte le même nom, à l'écran et pour un lecteur d'écran", () => {
    visit(branding)
    const wrapper = mount(AssistantEntryButton)
    expect(wrapper.text()).toContain('Ponant Manager')
    expect(wrapper.attributes('aria-label')).toBe('Ouvrir l’assistant Ponant Manager')
  })

  test.each([
    ['sans marque blanche', undefined],
    ['sans nom personnalisé', { ...branding, appName: null }],
  ])('garde FleetAi %s', (_, shared) => {
    visit(shared)
    expect(mount(Logo).text()).toContain('FleetAi')
    expect(drawer().text()).toContain('FleetAi')
    const entry = mount(AssistantEntryButton)
    expect(entry.text()).toContain('FleetAi')
    expect(entry.attributes('aria-label')).toBe('Ouvrir l’assistant FleetAi')
  })

  test('garde FleetAi dans le back-office plateforme', () => {
    visit(branding, 'admin/dashboard', '/admin')
    expect(mount(Logo).text()).toContain('FleetAi')
  })
})

describe("titre d'onglet", () => {
  test('suffixe le nom personnalisé', () => {
    const current = { component: 'boats/index', props: { path: '/boats', branding } }
    expect(pageTitle('Bateaux', current)).toBe('Bateaux - Ponant Manager')
    expect(pageTitle('', current)).toBe('Ponant Manager')
  })

  test('garde FleetAi sans personnalisation', () => {
    expect(pageTitle('Bateaux', { component: 'boats/index', props: { path: '/boats' } })).toBe(
      'Bateaux - FleetAi'
    )
  })

  test('échappe le nom : Inertia insère ce titre tel quel dans le HTML', () => {
    const appName = '</title><script>alert("x")</script> & co'
    const title = pageTitle('Bateaux', {
      component: 'boats/index',
      props: { path: '/boats', branding: { ...branding, appName } },
    })
    expect(title).toBe(
      'Bateaux - &lt;/title&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co'
    )
  })

  test.each(['marketing/home', 'marketing/terms', 'marketing/privacy', 'book/show', 'pay/show'])(
    'garde FleetAi sur %s, même pour un utilisateur connecté',
    (component) => {
      const current = { component, props: { path: '/fr', branding } }
      expect(pageTitle('Page', current)).toBe('Page - FleetAi')
      expect(appBrandOf(current).logoUrl).toBeNull()
    }
  )
})

test("seules les pages hors du layout de l'application gardent FleetAi d'office", () => {
  const root = join(process.cwd(), 'inertia/pages')
  const pages = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.vue'))
    .map((entry) => join(entry.parentPath, entry.name))
  const outside = pages
    .filter((file) =>
      /from '~\/layouts\/(auth|bare|booking|public)\.vue'/.test(readFileSync(file, 'utf8'))
    )
    .map((file) => relative(root, file).replace(/\.vue$/, ''))
  const unbranded = pages
    .map((file) => relative(root, file).replace(/\.vue$/, ''))
    .filter(isUnbrandedPage)

  expect(unbranded.sort()).toEqual(outside.sort())
  expect(UNBRANDED_PAGES.length).toBeGreaterThan(0)
})
