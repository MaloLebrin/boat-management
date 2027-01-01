import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/** Journal des actions admin du back-office plateforme (#1127). */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/actions', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn() },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/composables/use_list_filters')>()
  return {
    ...actual,
    visitList: (url: string, query: Record<string, unknown>) => {
      visits.calls.push([url, query])
    },
  }
})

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
  useDateFormat: () => ({
    formatDateTime: (v: string) => `datetime:${v.slice(0, 16)}`,
    formatDate: (v: string) => `date:${v.slice(0, 10)}`,
  }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :data-route="route" :data-params="JSON.stringify(params ?? {})" :href="href"><slot /></a>',
    props: ['href', 'route', 'params', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import ActionsIndex from '../../inertia/pages/admin/actions/index.vue'
import type {
  AdminActionFilters,
  AdminActionRow,
  AdminActionsIndexProps,
} from '../../shared/types/admin'

const filters: AdminActionFilters = { admin: null, action: '', organization: null, page: 1 }

const globalRow: AdminActionRow = {
  id: 1,
  action: 'featureFlagGlobalSet',
  targetType: 'featureFlag',
  targetId: 'csvImport',
  targetLabel: 'Import CSV / Excel',
  adminUserId: 7,
  adminEmail: 'ops@example.test',
  organizationId: null,
  organizationName: null,
  metadata: { before: null, after: false },
  ipAddress: '203.0.113.9',
  createdAt: '2026-12-18T09:30:00.000Z',
}

const overrideRow: AdminActionRow = {
  ...globalRow,
  id: 2,
  action: 'featureFlagOverrideSet',
  organizationId: 42,
  organizationName: 'Marina Bleue',
  metadata: { before: false, after: true },
}

function indexProps(over: Partial<AdminActionsIndexProps> = {}): AdminActionsIndexProps {
  return {
    actions: {
      data: [globalRow, overrideRow],
      meta: { total: 2, perPage: 50, currentPage: 1, lastPage: 1 },
    },
    filters,
    admins: [{ id: 7, label: 'ops@example.test' }],
    organizations: [{ id: 42, label: 'Marina Bleue' }],
    ...over,
  }
}

function linksOf(wrapper: ReturnType<typeof mount>, rowId: number) {
  return wrapper.get(`[data-testid="admin-action-row-${rowId}"]`).findAll('a')
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/actions/index', () => {
  test('entrée de référentiel (#1362) : lien vers sa fiche, champs corrigés, nom s’il a changé', () => {
    const renamed: AdminActionRow = {
      ...globalRow,
      id: 3,
      action: 'catalogEntryUpdated',
      targetType: 'catalogEntry',
      targetId: '12',
      targetLabel: 'Marques de moteur · Yamaha',
      metadata: {
        before: 'Yamahaa',
        after: 'Yamaha',
        catalog: 'engine-brands',
        fields: ['name', 'aliases'],
      },
    }
    const corrected: AdminActionRow = {
      ...renamed,
      id: 4,
      metadata: { ...renamed.metadata, before: 'Yamaha', fields: ['country'] },
    }
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [renamed, corrected],
          meta: { total: 2, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })

    const target = linksOf(wrapper, 3).at(-1)!
    expect(target.text()).toBe('Marques de moteur · Yamaha')
    expect(target.attributes('data-route')).toBe('admin.catalogs.edit')
    expect(JSON.parse(target.attributes('data-params')!)).toEqual({
      kind: 'engine-brands',
      id: '12',
    })
    const changes = wrapper.findAll('[data-testid="admin-action-change"]')
    expect(changes[0].text()).toContain(
      'admin.actions.changedFields(admin.catalogs.fields.name, admin.catalogs.fields.aliases)'
    )
    expect(changes[0].text()).toContain('Yamahaa → Yamaha')
    expect(changes[1].text()).toBe('admin.actions.changedFields(admin.catalogs.fields.country)')
  })

  test('une ligne par action : date, auteur, action, cible liée, changement et IP', () => {
    const wrapper = mount(ActionsIndex, { props: indexProps() })
    const row = wrapper.get('[data-testid="admin-action-row-1"]')
    const [admin, target] = linksOf(wrapper, 1)

    expect(admin.attributes('data-route')).toBe('admin.users.show')
    expect(JSON.parse(admin.attributes('data-params') ?? '{}')).toEqual({ id: 7 })
    expect(admin.text()).toBe('ops@example.test')
    expect(target.attributes('data-route')).toBe('admin.featureFlags.show')
    expect(JSON.parse(target.attributes('data-params') ?? '{}')).toEqual({ flag: 'csvImport' })
    expect(target.text()).toBe('Import CSV / Excel')
    expect(row.text()).toContain('datetime:2026-12-18T09:30')
    expect(row.text()).toContain('admin.actions.types.featureFlagGlobalSet')
    expect(row.text()).toContain('203.0.113.9')
    expect(row.get('[data-testid="admin-action-change"]').text()).toBe(
      'admin.actions.values.none → admin.actions.values.disabled'
    )
    expect(wrapper.text()).toContain('admin.actions.count(2,2)')
  })

  test('une annonce modifiée : extrait, fin, champs changés et lien vers la liste (#1364)', () => {
    const announcementRow: AdminActionRow = {
      ...globalRow,
      id: 4,
      action: 'announcementUpdated',
      targetType: 'announcement',
      targetId: '12',
      targetLabel: 'Annonce 12',
      metadata: {
        before: 'Maintenance samedi',
        after: 'Maintenance dimanche',
        expiresAt: '2027-01-10T22:00:00.000+01:00',
        fields: ['messageFr', 'endsAt'],
      },
    }
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [announcementRow],
          meta: { total: 1, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const target = linksOf(wrapper, 4)[1]
    expect(target.attributes('data-route')).toBe('admin.announcements.index')
    expect(target.text()).toBe('Annonce 12')

    const change = wrapper.get(
      '[data-testid="admin-action-row-4"] [data-testid="admin-action-change"]'
    )
    expect(change.text()).toContain('Maintenance samedi → Maintenance dimanche')
    expect(change.text()).toContain('date:2027-01-10')
    expect(change.text()).toContain(
      'admin.actions.changedFields(admin.announcements.fields.messageFr, admin.announcements.fields.endsAt)'
    )
  })

  test('une action de support renvoie vers la fiche du compte, date lisible (#1135)', () => {
    const suspendRow: AdminActionRow = {
      ...globalRow,
      id: 3,
      action: 'userSuspended',
      targetType: 'user',
      targetId: '55',
      targetLabel: 'cible@example.test',
      metadata: { before: null, after: '2026-12-18T10:00:00.000Z' },
    }
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [suspendRow],
          meta: { total: 1, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const target = linksOf(wrapper, 3)[1]
    const row = wrapper.get('[data-testid="admin-action-row-3"]')

    expect(target.attributes('data-route')).toBe('admin.users.show')
    expect(JSON.parse(target.attributes('data-params') ?? '{}')).toEqual({ id: '55' })
    expect(target.text()).toBe('cible@example.test')
    expect(row.text()).toContain('admin.actions.types.userSuspended')
    expect(row.get('[data-testid="admin-action-change"]').text()).toBe(
      'admin.actions.values.none → datetime:2026-12-18T10:00'
    )
  })

  test('une action sur une organisation : fiche liée, rôles traduits, membre et échéance (#1140)', () => {
    const transferRow: AdminActionRow = {
      ...overrideRow,
      id: 4,
      action: 'organizationOwnershipTransferred',
      targetType: 'organization',
      targetId: '42',
      targetLabel: 'Marina Bleue',
      metadata: { before: 'member', after: 'admin', userId: 55 },
    }
    const quotaRow: AdminActionRow = {
      ...transferRow,
      id: 5,
      action: 'organizationAiQuotaOverrideSet',
      metadata: { before: null, after: 3_000_000, expiresAt: '2027-01-31T23:59:59.999Z' },
    }
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [transferRow, quotaRow],
          meta: { total: 2, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })

    const target = linksOf(wrapper, 4)[1]
    expect(target.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(target.attributes('data-params') ?? '{}')).toEqual({ id: '42' })
    const transferChange = wrapper
      .get('[data-testid="admin-action-row-4"]')
      .get('[data-testid="admin-action-change"]')
    expect(transferChange.text()).toContain(
      'settings.members.roles.member → settings.members.roles.admin'
    )
    const member = transferChange.get('a')
    expect(member.attributes('data-route')).toBe('admin.users.show')
    expect(JSON.parse(member.attributes('data-params') ?? '{}')).toEqual({ id: 55 })

    const quotaChange = wrapper
      .get('[data-testid="admin-action-row-5"]')
      .get('[data-testid="admin-action-change"]')
    expect(quotaChange.text()).toContain('admin.actions.values.none → 3000000')
    expect(quotaChange.text()).toContain('admin.actions.until(date:2027-01-31)')
  })

  test('offre d’abonnement et module offert : plan traduit, durée, module', () => {
    const base: AdminActionRow = {
      ...globalRow,
      targetType: 'organization',
      targetId: '42',
      targetLabel: 'Marina Bleue',
    }
    const rows: AdminActionRow[] = [
      {
        ...base,
        id: 20,
        action: 'organizationSubscriptionOffered',
        metadata: {
          before: 'starter',
          after: 'pro',
          offeredMonths: 3,
          expiresAt: '2027-03-31T10:00:00.000Z',
        },
      },
      {
        ...base,
        id: 21,
        action: 'organizationFreePeriodGranted',
        metadata: { before: 'pro', after: 'pro', offeredMonths: null },
      },
      {
        ...base,
        id: 22,
        action: 'organizationModuleGranted',
        metadata: { before: 0, after: 1, module: 'charter' },
      },
    ]
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: { data: rows, meta: { total: 3, perPage: 50, currentPage: 1, lastPage: 1 } },
      }),
    })
    const changeOf = (id: number) =>
      wrapper
        .get(`[data-testid="admin-action-row-${id}"]`)
        .get('[data-testid="admin-action-change"]')
        .text()

    expect(changeOf(20)).toContain(
      'settings.billing.planName.starter → settings.billing.planName.pro'
    )
    expect(changeOf(20)).toContain('admin.organizations.subscription.months(3)')
    expect(changeOf(20)).toContain('admin.actions.until(date:2027-03-31)')
    expect(changeOf(21)).toContain('admin.organizations.subscription.forever')
    expect(changeOf(22)).toContain('0 → 1')
    expect(changeOf(22)).toContain('admin.organizations.modules.charter')
  })

  test('une exception renvoie vers la fiche de son organisation', () => {
    const wrapper = mount(ActionsIndex, { props: indexProps() })
    const organization = linksOf(wrapper, 2)[2]

    expect(organization.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(organization.attributes('data-params') ?? '{}')).toEqual({ id: 42 })
    expect(organization.text()).toBe('Marina Bleue')
    expect(
      wrapper.get('[data-testid="admin-action-row-2"] [data-testid="admin-action-change"]').text()
    ).toBe('admin.actions.values.disabled → admin.actions.values.enabled')
  })

  test('auteur et organisation supprimés depuis : identifiant, sans lien', () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [{ ...overrideRow, adminEmail: null, organizationName: null, ipAddress: null }],
          meta: { total: 1, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const row = wrapper.get('[data-testid="admin-action-row-2"]')

    expect(row.text()).toContain('admin.actions.deletedAdmin(7)')
    expect(row.text()).toContain('admin.actions.deletedOrganization(42)')
    expect(row.findAll('a').map((a) => a.attributes('data-route'))).not.toContain(
      'admin.organizations.show'
    )
  })

  test('un message de contact renvoie vers sa fiche, statuts traduits (#1136)', () => {
    const id = '4f1c2b7e-9a0d-4c3e-8b21-6d5f0a1e2c3b'
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [
            {
              ...globalRow,
              id: 3,
              action: 'contactMessageHandled',
              targetType: 'contactMessage',
              targetId: id,
              targetLabel: 'Message 4f1c2b7e',
              metadata: { before: 'new', after: 'handled' },
            },
          ],
          meta: { total: 1, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const target = linksOf(wrapper, 3)[1]

    expect(target.attributes('data-route')).toBe('admin.contactMessages.show')
    expect(JSON.parse(target.attributes('data-params') ?? '{}')).toEqual({ id })
    expect(target.text()).toBe('Message 4f1c2b7e')
    expect(
      wrapper.get('[data-testid="admin-action-row-3"] [data-testid="admin-action-change"]').text()
    ).toBe('admin.contactMessages.statuses.new → admin.contactMessages.statuses.handled')
  })

  test('un export renvoie vers son écran et affiche son nombre de lignes (#1335)', () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [
            {
              ...globalRow,
              id: 4,
              action: 'simulatorLeadsExported',
              targetType: 'simulatorLeads',
              targetId: 'all',
              targetLabel: 'Leads du simulateur',
              metadata: { before: null, after: null, count: 27 },
            },
          ],
          meta: { total: 1, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })

    expect(linksOf(wrapper, 4)[1].attributes('data-route')).toBe('admin.simulatorLeads.index')
    expect(
      wrapper.get('[data-testid="admin-action-row-4"] [data-testid="admin-action-change"]').text()
    ).toBe('admin.actions.rows(27,27)')
  })

  test('une relance renvoie vers les imports ou les exports, états traduits (#1365)', () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [
            {
              ...globalRow,
              id: 5,
              action: 'dataImportRetried',
              targetType: 'dataImport',
              targetId: '12',
              targetLabel: 'Import n° 12',
              metadata: { before: 'stalled', after: 'queued' },
            },
            {
              ...globalRow,
              id: 6,
              action: 'dataExportRetried',
              targetType: 'dataExport',
              targetId: '13',
              targetLabel: 'Export n° 13',
              metadata: { before: 'failed', after: 'queued' },
            },
          ],
          meta: { total: 2, perPage: 50, currentPage: 1, lastPage: 1 },
        },
      }),
    })

    expect(linksOf(wrapper, 5)[1].attributes('href')).toBe('/admin/data-transfers?kind=import')
    expect(linksOf(wrapper, 6)[1].attributes('href')).toBe('/admin/data-transfers?kind=export')
    expect(
      wrapper.get('[data-testid="admin-action-row-5"] [data-testid="admin-action-change"]').text()
    ).toBe('admin.dataTransfers.states.stalled → admin.dataTransfers.states.queued')
  })

  test('état vide sans résultat', () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: { data: [], meta: { total: 0, perPage: 50, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.actions.empty')
    expect(wrapper.find('[data-testid="admin-actions-table"]').exists()).toBe(false)
  })

  test('changer de page garde les filtres', async () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({
        actions: {
          data: [globalRow],
          meta: { total: 60, perPage: 50, currentPage: 1, lastPage: 2 },
        },
        filters: { ...filters, admin: 7 },
      }),
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next?.trigger('click')

    expect(visits.calls).toEqual([['/admin/actions', { ...filters, admin: 7, page: 2 }]])
  })

  test('chaque filtre revient en page 1 ; « tous » repasse à null', async () => {
    const wrapper = mount(ActionsIndex, {
      props: indexProps({ filters: { ...filters, page: 3 } }),
    })
    const [admin, action, organization] = wrapper
      .get('[data-testid="admin-actions-toolbar"]')
      .findAll('select')

    expect(action.findAll('option').map((option) => option.attributes('value'))).toEqual([
      '',
      'featureFlagGlobalSet',
      'featureFlagOverrideSet',
      'featureFlagOverrideRemoved',
      'contactMessageHandled',
      'contactMessageReopened',
      'contactMessageArchived',
      'userAccessRevoked',
      'userVerificationEmailSent',
      'userPasswordResetSent',
      'userSuspended',
      'userUnsuspended',
      'userImpersonationStarted',
      'userImpersonationEnded',
      'userDeletionRequested',
      'userDeletionCancelled',
      'organizationOwnershipTransferred',
      'organizationAiQuotaOverrideSet',
      'organizationAiQuotaOverrideRemoved',
      'organizationCreated',
      'organizationOwnerInvited',
      'organizationSubscriptionOffered',
      'organizationPlanChanged',
      'organizationFreePeriodGranted',
      'organizationModuleGranted',
      'organizationModuleRevoked',
      'simulatorLeadsExported',
      'catalogEntryCreated',
      'catalogEntryUpdated',
      'dataImportRetried',
      'dataExportRetried',
      'announcementCreated',
      'announcementUpdated',
      'announcementDeleted',
    ])

    await admin.setValue('7')
    await action.setValue('featureFlagOverrideSet')
    await organization.setValue('42')
    await organization.setValue('')

    expect(visits.calls).toEqual([
      ['/admin/actions', { ...filters, admin: 7, page: 1 }],
      ['/admin/actions', { ...filters, action: 'featureFlagOverrideSet', page: 1 }],
      ['/admin/actions', { ...filters, organization: 42, page: 1 }],
      ['/admin/actions', { ...filters, organization: null, page: 1 }],
    ])
  })
})
