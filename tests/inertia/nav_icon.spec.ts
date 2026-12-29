import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * #1174 — chaque entrée des menus (application et back-office) doit avoir un
 * tracé dans `nav_icon_paths.ts`, sinon elle s'affiche sans icône : c'était le
 * cas de `receipt` (Factures, Abonnements).
 */

const mockRole = vi.hoisted(() => ({ value: 'admin' }))

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (k: string) => k }) }))
vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props: { path: '/admin' } }) }))
// Tout est accordé : les menus sont au complet, seul le rôle les fait varier.
vi.mock('~/composables/use_permissions', () => ({
  usePermissions: () => ({
    isBoatOwner: { value: mockRole.value === 'boat_owner' },
    isMechanic: { value: mockRole.value === 'mechanic' },
    can: () => true,
  }),
}))
vi.mock('~/composables/use_plan', () => ({
  usePlan: () => ({
    effectiveQuotas: { value: new Proxy({}, { get: () => true }) },
  }),
}))

import NavIcon from '../../inertia/components/layout/NavIcon.vue'
import { NAV_ICON_PATHS, type NavIconName } from '../../inertia/components/layout/nav_icon_paths'
import { useAdminNav } from '../../inertia/composables/use_admin_nav'
import { useNavSections } from '../../inertia/composables/use_nav_sections'

function renderedPaths(name: NavIconName): (string | undefined)[] {
  return mount(NavIcon, { props: { name } })
    .findAll('svg path')
    .map((path) => path.attributes('d'))
}

describe('NavIcon (#1174)', () => {
  beforeEach(() => {
    mockRole.value = 'admin'
  })

  test('rend les tracés du module, en icône décorative', () => {
    expect(mount(NavIcon, { props: { name: 'gear' } }).attributes('aria-hidden')).toBe('true')
    expect(renderedPaths('gear')).toEqual(NAV_ICON_PATHS.gear)
  })

  test.each(['admin', 'mechanic', 'boat_owner'])(
    "menu de l'application (%s) : chaque entrée a une icône rendue",
    (role) => {
      mockRole.value = role
      const { navSections, settingsItem, bottomNavItems } = useNavSections()
      const items = [
        ...navSections.value.flatMap((section) => section.items),
        settingsItem.value,
        ...bottomNavItems.value,
      ]

      // Garde-fou : le menu complet contient bien l'entrée qui était sans icône.
      if (role === 'admin') expect(items.map((item) => item.path)).toContain('/invoices')
      for (const { icon, path } of items) {
        expect(renderedPaths(icon).length, `${path} (${icon})`).toBeGreaterThan(0)
      }
    }
  )

  test('menu du back-office : chaque rubrique a une icône rendue, et la sienne', () => {
    const links = useAdminNav().adminLinks.value

    expect(links.map((link) => link.path)).toContain('/admin/subscriptions')
    for (const { icon, path } of links) {
      expect(renderedPaths(icon).length, `${path} (${icon})`).toBeGreaterThan(0)
    }
    expect(new Set(links.map((link) => link.icon)).size).toBe(links.length)
  })
})
