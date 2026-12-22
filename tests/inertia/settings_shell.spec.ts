import { mount } from '@vue/test-utils'
import { test, expect, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale: { value: 'fr' } }),
}))

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return {
    ...actual,
    usePage: vi.fn(),
  }
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
}))

import { usePage } from '@inertiajs/vue3'
import SettingsShell from '../../inertia/components/settings/SettingsShell.vue'
import { ROLE_PERMISSIONS } from '../../shared/types/permissions'
import type { Capability } from '../../shared/types/permissions'
import type { OrgRole } from '../../shared/types/organization'

const ALL_SETTINGS_CAPABILITIES: Capability[] = [
  'members.view',
  'subscription.view',
  'ai.configure',
  'audit_log.view',
  'branding.configure',
]

function mountShell(
  capabilities: Capability[],
  url = '/settings/me',
  currentPlan = 'enterprise',
  featureFlags: string[] = [],
  role: OrgRole = 'member'
) {
  vi.mocked(usePage).mockReturnValue({
    props: { currentPlan, featureFlags, permissions: { role, capabilities } },
    url,
  } as ReturnType<typeof usePage>)

  return mount(SettingsShell, {
    global: {
      stubs: {
        BaseHeading: { template: '<div><slot /></div>' },
      },
    },
  })
}

test('a user with every settings capability sees all sections (enterprise plan)', () => {
  const w = mountShell(ALL_SETTINGS_CAPABILITIES)
  expect(w.text()).toContain('settings.sections.me')
  expect(w.text()).toContain('settings.sections.org')
  expect(w.text()).toContain('settings.sections.members')
  expect(w.text()).toContain('settings.sections.billing')
  expect(w.text()).toContain('settings.sections.ai')
  expect(w.text()).toContain('settings.sections.auditLog')
  expect(w.text()).toContain('settings.sections.branding')
})

test('mechanic/boat_owner (no capability) only sees the personal "me" section', () => {
  const w = mountShell([])
  expect(w.text()).toContain('settings.sections.me')
  expect(w.text()).not.toContain('settings.sections.org')
  expect(w.text()).not.toContain('settings.sections.members')
  expect(w.text()).not.toContain('settings.sections.billing')
  expect(w.text()).not.toContain('settings.sections.ai')
  expect(w.text()).not.toContain('settings.sections.auditLog')
  expect(w.text()).not.toContain('settings.sections.branding')
})

test('a member (view-only capabilities) does not see admin-only ai/branding sections', () => {
  const w = mountShell(['members.view', 'subscription.view', 'audit_log.view'])
  expect(w.text()).toContain('settings.sections.org')
  expect(w.text()).toContain('settings.sections.members')
  expect(w.text()).toContain('settings.sections.billing')
  expect(w.text()).toContain('settings.sections.auditLog')
  expect(w.text()).not.toContain('settings.sections.ai')
  expect(w.text()).not.toContain('settings.sections.branding')
})

// Import de la flotte dès Starter (#872) : l'admin voit la section import,
// pas celle des exports que son plan n'ouvre pas.
test('starter : l’import est visible pour qui a import.run, sans les exports', () => {
  const admin = mountShell(['import.run'], '/settings/me', 'starter')
  expect(admin.text()).toContain('settings.sections.import')
  expect(admin.text()).not.toContain('settings.sections.exports')

  const member = mountShell([], '/settings/me', 'starter')
  expect(member.text()).not.toContain('settings.sections.import')
})

const ACTIVE_CLASSES = ['bg-brand/10', 'text-brand']

function activeLabels(url: string) {
  const w = mountShell(ALL_SETTINGS_CAPABILITIES, url)
  return w
    .findAll('a')
    .filter((link) => ACTIVE_CLASSES.every((c) => link.classes().includes(c)))
    .map((link) => link.text())
}

test('only the current section is highlighted on /settings/me', () => {
  expect(activeLabels('/settings/me')).toEqual(['settings.sections.me'])
})

// « me » est un préfixe de « members » : un startsWith brut surlignait les deux. Cf. #471.
test('"me" is not highlighted on /settings/members', () => {
  expect(activeLabels('/settings/members')).toEqual(['settings.sections.members'])
})

test('a query string does not break the active section', () => {
  expect(activeLabels('/settings/audit-log?page=2')).toEqual(['settings.sections.auditLog'])
})

test('a trailing slash does not break the active section', () => {
  expect(activeLabels('/settings/import/')).toEqual(['settings.sections.import'])
})

test('a sub-path keeps its parent section highlighted', () => {
  expect(activeLabels('/settings/billing/checkout')).toEqual(['settings.sections.billing'])
})

test('Tags (#1157) : visible seulement avec le flag `tags` et la capability `tags.view`', () => {
  expect(mountShell(['tags.view']).text()).not.toContain('settings.sections.tags')
  expect(mountShell([], '/settings/me', 'enterprise', ['tags']).text()).not.toContain(
    'settings.sections.tags'
  )
  expect(mountShell(['tags.view'], '/settings/me', 'starter', ['tags']).text()).toContain(
    'settings.sections.tags'
  )
})

// #1188 — le plan ouvre Import/Exports (`canExport`) sans regarder le rôle : un
// boat_owner, client externe, voyait ces onglets organisation. Il n'a plus que
// ses réglages personnels, quel que soit le plan.
test('boat_owner : seulement « me » et « notifications », même en Entreprise', () => {
  const w = mountShell([], '/settings/me', 'enterprise', ['tags'], 'boat_owner')
  const labels = w.findAll('a').map((link) => link.text())
  expect(labels).toEqual(['settings.sections.me', 'settings.sections.notifications'])
})

// Un membre interne garde Import et Exports que son plan lui ouvre (#843).
test('mechanic : Import et Exports restent visibles sur un plan qui exporte', () => {
  const w = mountShell(['maintenance.view'], '/settings/me', 'pro', [], 'mechanic')
  expect(w.text()).toContain('settings.sections.import')
  expect(w.text()).toContain('settings.sections.exports')
})

// #1220 — le backend ouvre `/settings/billing` au mechanic (`STAFF_ROLES`,
// lecture seule, #843) : l'onglet suit, avec les vraies capabilities du rôle.
test('mechanic : l’onglet Facturation est visible, comme la page côté serveur', () => {
  const w = mountShell([...ROLE_PERMISSIONS.mechanic], '/settings/me', 'pro', [], 'mechanic')
  expect(w.text()).toContain('settings.sections.billing')
})

test('boat_owner : pas d’onglet Facturation', () => {
  const w = mountShell([...ROLE_PERMISSIONS.boat_owner], '/settings/me', 'pro', [], 'boat_owner')
  expect(w.text()).not.toContain('settings.sections.billing')
})
