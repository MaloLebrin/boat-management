import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'

/**
 * Socle du back-office plateforme (#1121) : entrée « Back-office » de la
 * sidebar, coquille `AdminShell`, rubriques admin de la sidebar (#1170) et
 * tableau de bord `/admin`.
 */

const mockProps = vi.hoisted(() => ({
  value: { path: '/dashboard' } as Record<string, unknown>,
}))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({
    get props() {
      return mockProps.value
    },
  }),
  Head: { template: '<span />' },
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (v: string) => `date:${v.slice(0, 10)}` }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :href="href" :data-route="route" :aria-current="ariaCurrent"><slot /></a>',
    props: ['href', 'route', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import AdminShell from '../../inertia/components/admin/AdminShell.vue'
import AdminBackToAppLink from '../../inertia/components/layout/AdminBackToAppLink.vue'
import AdminSidebarNav from '../../inertia/components/layout/AdminSidebarNav.vue'
import PlatformAdminNavItem from '../../inertia/components/layout/PlatformAdminNavItem.vue'
import AdminDashboard from '../../inertia/pages/admin/dashboard.vue'
import type { AdminDashboardProps } from '../../shared/types/admin'

function setProps(props: Record<string, unknown>) {
  mockProps.value = props
}

describe('PlatformAdminNavItem', () => {
  test('rendu pour un admin plateforme, vers admin.dashboard', () => {
    setProps({ path: '/dashboard', isPlatformAdmin: true })
    const wrapper = mount(PlatformAdminNavItem)

    const link = wrapper.get('[data-testid="platform-admin-nav"]')
    expect(link.attributes('data-route')).toBe('admin.dashboard')
    expect(link.text()).toContain('nav.platformAdmin')
  })

  test('absent quand la prop partagée manque', () => {
    setProps({ path: '/dashboard' })
    const wrapper = mount(PlatformAdminNavItem)
    expect(wrapper.find('[data-testid="platform-admin-nav"]').exists()).toBe(false)
  })

  test('actif sur /admin et ses sous-écrans', () => {
    setProps({ path: '/admin/feature-flags', isPlatformAdmin: true })
    const wrapper = mount(PlatformAdminNavItem)
    expect(wrapper.get('[data-testid="platform-admin-nav"]').classes()).toContain('bg-navy-700')
  })

  test.each([
    'inertia/components/layout/AsideMenu.vue',
    'inertia/components/layout/MobileSidebarDrawer.vue',
  ])('%s monte l’entrée Back-office', (path) => {
    const content = readFileSync(resolve(process.cwd(), path), 'utf8')
    expect(content).toContain('<PlatformAdminNavItem')
  })
})

describe('AdminSidebarNav (#1170)', () => {
  function links(path: string) {
    setProps({ path, isPlatformAdmin: true })
    const wrapper = mount(AdminSidebarNav)
    return { wrapper, items: wrapper.findAll('[data-testid="admin-nav"] a') }
  }

  /** Routes des entrées allumées. */
  function current(items: ReturnType<typeof links>['items']) {
    return items
      .filter((item) => item.attributes('aria-current') === 'page')
      .map((item) => item.attributes('data-route'))
  }

  test('liste le tableau de bord, les organisations, les utilisateurs, les messages, les leads, les référentiels, les abonnements, les annonces, l’IA, les jobs, les imports et exports, les feature flags et le journal', () => {
    const { wrapper, items } = links('/admin')
    expect(items.map((item) => item.attributes('data-route'))).toEqual([
      'admin.dashboard',
      'admin.organizations.index',
      'admin.users.index',
      'admin.contactMessages.index',
      'admin.simulatorLeads.index',
      'admin.catalogs.index',
      'admin.subscriptions.index',
      'admin.announcements.index',
      'admin.aiUsage.index',
      'admin.jobs.index',
      'admin.dataTransfers.index',
      'admin.featureFlags.index',
      'admin.actions.index',
    ])
    // Titre court : le bandeau de la page dit déjà « Back-office plateforme »
    expect(wrapper.text()).toContain('nav.platformAdmin')
    expect(wrapper.text()).not.toContain('admin.shell.title')
  })

  test('pas de <nav> imbriqué : la liste est nommée par son titre', () => {
    const { wrapper } = links('/admin')
    expect(wrapper.find('nav').exists()).toBe(false)
    const titleId = wrapper.get('p').attributes('id')
    expect(titleId).toBeTruthy()
    expect(wrapper.get('[data-testid="admin-nav"]').attributes('aria-labelledby')).toBe(titleId)
  })

  test('le tableau de bord n’est actif que sur /admin', () => {
    const { items } = links('/admin/')
    expect(items[0].attributes('aria-current')).toBe('page')
    expect(items[1].attributes('aria-current')).toBeUndefined()
  })

  test('un sous-écran de feature flags allume son entrée, pas le tableau de bord', () => {
    const { items } = links('/admin/feature-flags/csvImport')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.featureFlags.index'])
  })

  test('le journal des actions allume l’entrée Journal (#1127)', () => {
    const { items } = links('/admin/actions')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.actions.index'])
  })

  test('l’écran Santé des jobs allume l’entrée Jobs (#1159)', () => {
    const { items } = links('/admin/jobs')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.jobs.index'])
  })

  test('l’écran Imports et exports allume son entrée (#1365)', () => {
    const { items } = links('/admin/data-transfers')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.dataTransfers.index'])
  })

  test('l’écran Consommation IA allume l’entrée IA (#1126)', () => {
    const { items } = links('/admin/ai-usage')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.aiUsage.index'])
  })

  test('l’écran Abonnements allume l’entrée Abonnements (#1155)', () => {
    const { items } = links('/admin/subscriptions')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(current(items)).toEqual(['admin.subscriptions.index'])
  })

  test('la correction d’une entrée allume l’entrée Référentiels (#1362)', () => {
    const { items } = links('/admin/catalogs/engine-models/7/edit')
    expect(current(items)).toEqual(['admin.catalogs.index'])
  })

  test('une fiche organisation allume l’entrée Organisations (#1123)', () => {
    const { items } = links('/admin/organizations/42')
    expect(items[0].attributes('aria-current')).toBeUndefined()
    expect(items[1].attributes('aria-current')).toBe('page')
  })

  test('une fiche utilisateur allume l’entrée Utilisateurs (#1124)', () => {
    const { items } = links('/admin/users/42')
    expect(items[1].attributes('aria-current')).toBeUndefined()
    expect(items[2].attributes('aria-current')).toBe('page')
  })

  test('une fiche message allume l’entrée Messages (#1125)', () => {
    const { items } = links(
      `/admin/contact-messages/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}`
    )
    expect(items[2].attributes('aria-current')).toBeUndefined()
    expect(items[3].attributes('aria-current')).toBe('page')
  })

  test('un clic sur une rubrique émet navigate (fermeture du tiroir mobile)', async () => {
    const { wrapper, items } = links('/admin')
    await items[1].trigger('click')
    expect(wrapper.emitted('navigate')).toHaveLength(1)
  })
})

describe('AdminShell', () => {
  test('garde le bandeau et le contenu, sans navigation propre (#1170)', () => {
    setProps({ path: '/admin' })
    const wrapper = mount(AdminShell, { slots: { default: '<p class="content">x</p>' } })
    expect(wrapper.text()).toContain('admin.shell.title')
    expect(wrapper.find('.content').exists()).toBe(true)
    expect(wrapper.find('nav').exists()).toBe(false)
  })
})

describe('AdminBackToAppLink (#1170)', () => {
  test('ramène au tableau de bord de l’application', () => {
    setProps({ path: '/admin' })
    const link = mount(AdminBackToAppLink).get('[data-testid="admin-back-to-app"]')
    expect(link.attributes('data-route')).toBe('dashboard')
    expect(link.text()).toContain('nav.backToApp')
  })

  test('libellé présent dans les deux locales', () => {
    for (const locale of ['en', 'fr']) {
      const json = JSON.parse(
        readFileSync(resolve(process.cwd(), `resources/lang/${locale}/nav.json`), 'utf8')
      ) as Record<string, string>
      expect(json.backToApp, locale).toBeTruthy()
    }
  })
})

describe('page admin/dashboard', () => {
  const props: AdminDashboardProps = {
    recentDays: 30,
    overview: {
      organizations: {
        total: 4,
        newRecently: 2,
        byPlan: { starter: 2, pro: 1, enterprise: 1 },
        pendingDeletion: 1,
      },
      users: { total: 9, newRecently: 3, activeRecently: 5 },
      subscriptions: { active: 2, pastDue: 1 },
      boats: 12,
      contactMessagesRecently: 7,
      contactMessagesUnhandled: 3,
      simulatorLeads: { total: 20, newRecently: 6 },
      aiTokens: { month: '2026-12', used: 1500, byokUsed: 0 },
      jobs: { recentFailures: 0, lateSchedules: 0 },
      dataTransfers: { import: { failed: 0, stalled: 0 }, export: { failed: 0, stalled: 0 } },
    },
    recentOrganizations: [
      { id: 1, name: 'Voiles du Port', plan: 'pro', createdAt: '2026-12-10T09:00:00.000Z' },
    ],
  }

  function mountPage(over: Partial<AdminDashboardProps> = {}) {
    setProps({ path: '/admin', isPlatformAdmin: true })
    return mount(AdminDashboard, { props: { ...props, ...over } })
  }

  test('affiche les indicateurs avec leurs valeurs', () => {
    const wrapper = mountPage()
    const value = (key: string) => wrapper.get(`[data-testid="admin-stat-${key}"]`).text()

    expect(value('organizations')).toContain('4')
    expect(value('organizations')).toContain('admin.dashboard.stats.newRecently(2,30)')
    expect(value('users')).toContain('9')
    expect(value('activeUsers')).toContain('5')
    expect(value('boats')).toContain('12')
    expect(value('contactMessages')).toContain('3')
    expect(value('contactMessages')).toContain(
      'admin.dashboard.stats.contactMessagesReceived(7,30)'
    )
    expect(value('aiTokens')).toContain('1500')
    expect(value('pendingDeletion')).toContain('1')
  })

  test('signale à part les tokens payés par les clés BYOK (#1132)', () => {
    const none = mountPage().get('[data-testid="admin-stat-aiTokens"]').text()
    expect(none).not.toContain('aiTokensByok')

    const byok = mountPage({
      overview: { ...props.overview, aiTokens: { month: '2026-12', used: 1500, byokUsed: 800 } },
    }).get('[data-testid="admin-stat-aiTokens"]')
    expect(byok.text()).toContain('1500')
    expect(byok.text()).toContain('admin.dashboard.stats.aiTokensByok(800)')
  })

  test('signale les abonnements en retard de paiement', () => {
    const late = mountPage().get('[data-testid="admin-stat-subscriptions"]').text()
    expect(late).toContain('admin.dashboard.stats.pastDue(1)')

    const ok = mountPage({
      overview: { ...props.overview, subscriptions: { active: 2, pastDue: 0 } },
    })
    expect(ok.get('[data-testid="admin-stat-subscriptions"]').text()).not.toContain('pastDue')
  })

  test('répartit les organisations par plan, en pourcentage du total', () => {
    const text = mountPage().get('[data-testid="admin-plan-breakdown"]').text()
    expect(text).toContain('settings.billing.planName.starter')
    expect(text).toContain('2 · 50 %')
    expect(text).toContain('1 · 25 %')
  })

  test('liste les dernières inscriptions, ou un état vide', () => {
    const text = mountPage().get('[data-testid="admin-recent-organizations"]').text()
    expect(text).toContain('Voiles du Port')
    expect(text).toContain('date:2026-12-10')
    expect(text).toContain('settings.billing.planName.pro')

    const empty = mountPage({ recentOrganizations: [] })
    expect(empty.text()).toContain('admin.dashboard.recent.empty')
  })

  test('les tuiles Abonnements, Messages à traiter, Leads, Tokens IA, Jobs et Imports ouvrent leur écran filtré, les autres restent inertes (#1126, #1136, #1155, #1159, #1365)', () => {
    const wrapper = mountPage()
    const link = wrapper.get('[data-testid="admin-stat-contactMessages-link"]')
    expect(link.attributes('href')).toBe('/admin/contact-messages?status=new')
    expect(link.find('[data-testid="admin-stat-contactMessages"]').exists()).toBe(true)
    const ai = wrapper.get('[data-testid="admin-stat-aiTokens-link"]')
    expect(ai.attributes('href')).toBe('/admin/ai-usage')
    expect(ai.find('[data-testid="admin-stat-aiTokens"]').exists()).toBe(true)
    const jobs = wrapper.get('[data-testid="admin-stat-jobs-link"]')
    expect(jobs.attributes('href')).toBe('/admin/jobs')
    // Avec un impayé, la tuile Abonnements ouvre leur liste.
    expect(wrapper.get('[data-testid="admin-stat-subscriptions-link"]').attributes('href')).toBe(
      '/admin/subscriptions?status=past_due'
    )
    expect(wrapper.findAll('[data-testid="admin-stats"] a')).toHaveLength(6)
    const leads = wrapper.get('[data-testid="admin-stat-simulatorLeads-link"]')
    expect(leads.attributes('href')).toBe('/admin/simulator-leads')
    expect(leads.text()).toContain('20')
    expect(leads.text()).toContain('admin.dashboard.stats.newRecently(6,30)')

    const ok = mountPage({
      overview: { ...props.overview, subscriptions: { active: 2, pastDue: 0 } },
    })
    expect(ok.get('[data-testid="admin-stat-subscriptions-link"]').attributes('href')).toBe(
      '/admin/subscriptions'
    )
  })

  test('tuile Jobs : neutre sans incident, en alerte sur un échec ou une tâche en retard (#1159)', () => {
    const calm = mountPage().get('[data-testid="admin-stat-jobs"]')
    expect(calm.text()).toContain('admin.dashboard.stats.jobs(24)')
    expect(calm.text()).not.toContain('admin.dashboard.stats.jobsLate')
    expect(calm.text()).not.toContain('common.tone.warning')

    const alert = mountPage({
      overview: { ...props.overview, jobs: { recentFailures: 3, lateSchedules: 2 } },
    }).get('[data-testid="admin-stat-jobs"]')
    expect(alert.text()).toContain('3')
    expect(alert.text()).toContain('admin.dashboard.stats.jobsLate(2)')
    expect(alert.text()).toContain('common.tone.warning')
  })

  test('tuile Imports et exports : neutre sans incident, ouvre la liste concernée (#1365)', () => {
    const calm = mountPage()
    expect(calm.get('[data-testid="admin-stat-dataTransfers"]').text()).not.toContain(
      'common.tone.warning'
    )
    expect(calm.get('[data-testid="admin-stat-dataTransfers-link"]').attributes('href')).toBe(
      '/admin/data-transfers'
    )

    const none = { failed: 0, stalled: 0 }
    const alert = mountPage({
      overview: {
        ...props.overview,
        dataTransfers: { import: none, export: { failed: 3, stalled: 2 } },
      },
    })
    const tile = alert.get('[data-testid="admin-stat-dataTransfers"]').text()
    expect(tile).toContain('3')
    expect(tile).toContain('admin.dashboard.stats.dataTransfersStalled(2)')
    expect(tile).toContain('common.tone.warning')
    expect(alert.get('[data-testid="admin-stat-dataTransfers-link"]').attributes('href')).toBe(
      '/admin/data-transfers?kind=export'
    )

    const both = mountPage({
      overview: {
        ...props.overview,
        dataTransfers: { import: { failed: 1, stalled: 0 }, export: { failed: 3, stalled: 0 } },
      },
    })
    expect(both.get('[data-testid="admin-stat-dataTransfers-link"]').attributes('href')).toBe(
      '/admin/data-transfers'
    )
  })

  test('chaque inscription renvoie vers sa fiche organisation (#1123)', () => {
    const link = mountPage().get('[data-testid="admin-recent-organizations"] a')
    expect(link.attributes('data-route')).toBe('admin.organizations.show')
    expect(link.text()).toBe('Voiles du Port')
  })

  test('les parts arrondies totalisent toujours 100 %', () => {
    const wrapper = mountPage({
      overview: {
        ...props.overview,
        organizations: {
          total: 3,
          newRecently: 0,
          byPlan: { starter: 1, pro: 1, enterprise: 1 },
          pendingDeletion: 0,
        },
      },
    })
    const text = wrapper.get('[data-testid="admin-plan-breakdown"]').text()
    const shares = [...text.matchAll(/(\d+) %/g)].map((match) => Number(match[1]))
    expect(shares).toHaveLength(3)
    expect(shares.reduce((sum, share) => sum + share, 0)).toBe(100)
    expect(shares).toEqual([34, 33, 33])
  })

  test('aucun total : les parts restent à zéro', () => {
    const wrapper = mountPage({
      overview: {
        ...props.overview,
        organizations: {
          total: 0,
          newRecently: 0,
          byPlan: { starter: 0, pro: 0, enterprise: 0 },
          pendingDeletion: 0,
        },
      },
    })
    expect(wrapper.get('[data-testid="admin-plan-breakdown"]').text()).toContain('0 · 0 %')
  })
})
