import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'

/**
 * #1174 — `NavIcon` rend les tracés de `nav_icon_paths.ts`. Chaque nom
 * d'icône écrit dans le code doit y exister, sinon l'entrée s'affiche sans
 * icône (c'était le cas de `receipt`, Factures).
 */

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (k: string) => k }) }))
vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props: { path: '/admin' } }) }))

import NavIcon from '../../inertia/components/layout/NavIcon.vue'
import { NAV_ICON_PATHS } from '../../inertia/components/layout/nav_icon_paths'
import { useAdminNav } from '../../inertia/composables/use_admin_nav'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|vue)$/.test(entry) ? [path] : []
  })
}

describe('NavIcon (#1174)', () => {
  test('un tracé par entrée, icône décorative', () => {
    const svg = mount(NavIcon, { props: { name: 'gear' } }).get('svg')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.findAll('path').map((p) => p.attributes('d'))).toEqual(NAV_ICON_PATHS.gear)
  })

  test('un nom inconnu ne rend rien', () => {
    expect(
      mount(NavIcon, { props: { name: 'inconnue' } })
        .find('svg')
        .exists()
    ).toBe(false)
  })

  test('chaque icône citée dans inertia/ existe', () => {
    const used = new Set<string>()
    for (const file of sourceFiles(resolve(process.cwd(), 'inertia'))) {
      const content = readFileSync(file, 'utf8')
      for (const match of content.matchAll(/\bicon(?:=|: )["']([a-z-]+)["']/g)) {
        used.add(match[1])
      }
    }
    expect(used.size).toBeGreaterThan(10)
    const missing = [...used].filter((name) => !(name in NAV_ICON_PATHS))
    expect(missing).toEqual([])
  })

  test('les rubriques du back-office ont chacune leur icône', () => {
    const icons = useAdminNav().adminLinks.value.map((link) => link.icon)
    expect(new Set(icons).size).toBe(icons.length)
    for (const icon of icons) expect(NAV_ICON_PATHS[icon], icon).toBeDefined()
  })
})
