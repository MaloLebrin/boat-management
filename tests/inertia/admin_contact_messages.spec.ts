import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Messages de contact du back-office plateforme (#1125) : liste
 * filtrable et fiche en lecture seule.
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/contact-messages', isPlatformAdmin: true } }),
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
    formatDate: (v: string) => `date:${v.slice(0, 10)}`,
    formatDateTime: (v: string) => `datetime:${v.slice(0, 16)}`,
  }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :data-route="route" :data-params="JSON.stringify(params ?? {})"><slot /></a>',
    props: ['href', 'route', 'params', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import MessagesIndex from '../../inertia/pages/admin/contact_messages/index.vue'
import MessageShow from '../../inertia/pages/admin/contact_messages/show.vue'
import type {
  AdminContactMessageDetail,
  AdminContactMessageFilters,
  AdminContactMessageRow,
  AdminContactMessagesIndexProps,
} from '../../shared/types/admin'

const ID = '4f1c2b7e-9a0d-4c3e-8b21-6d5f0a1e2c3b'

const filters: AdminContactMessageFilters = { q: '', subject: '', period: '', page: 1 }

const row: AdminContactMessageRow = {
  id: ID,
  subject: 'demo',
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.test',
  organization: 'Marina Bleue',
  excerpt: 'Bonjour, je voudrais une démo.',
  createdAt: '2026-12-10T09:30:00.000Z',
}

function indexProps(
  over: Partial<AdminContactMessagesIndexProps> = {}
): AdminContactMessagesIndexProps {
  return {
    messages: { data: [row], meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 } },
    filters,
    ...over,
  }
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/contact_messages/index', () => {
  test('affiche une ligne par message, liée à sa fiche', () => {
    const wrapper = mount(MessagesIndex, { props: indexProps() })
    const table = wrapper.get('[data-testid="admin-contact-messages-table"]')
    const link = table.get('a')

    expect(link.attributes('data-route')).toBe('admin.contactMessages.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: ID })
    expect(link.text()).toBe('Ada Lovelace')
    expect(table.text()).toContain('ada@example.test')
    expect(table.text()).toContain('admin.contactMessages.subjects.demo')
    expect(table.text()).toContain('Marina Bleue')
    expect(table.text()).toContain('Bonjour, je voudrais une démo.')
    expect(table.text()).toContain('datetime:2026-12-10T09:30')
    expect(wrapper.text()).toContain('admin.contactMessages.count(1,1)')
  })

  test('message sans organisation', () => {
    const wrapper = mount(MessagesIndex, {
      props: indexProps({
        messages: {
          data: [{ ...row, organization: null }],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    expect(wrapper.get('[data-testid="admin-contact-messages-table"]').text()).toContain(
      'admin.contactMessages.noOrganization'
    )
  })

  test('état vide sans résultat', () => {
    const wrapper = mount(MessagesIndex, {
      props: indexProps({
        messages: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.contactMessages.empty')
    expect(wrapper.find('[data-testid="admin-contact-messages-table"]').exists()).toBe(false)
  })

  test('changer de page garde les filtres', async () => {
    const wrapper = mount(MessagesIndex, {
      props: indexProps({
        messages: { data: [row], meta: { total: 30, perPage: 25, currentPage: 1, lastPage: 2 } },
        filters: { ...filters, q: 'ada', subject: 'pricing' },
      }),
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next?.trigger('click')

    expect(visits.calls).toEqual([
      ['/admin/contact-messages', { ...filters, q: 'ada', subject: 'pricing', page: 2 }],
    ])
  })

  test('le filtre sujet propose chaque sujet et revient en page 1', async () => {
    const wrapper = mount(MessagesIndex, {
      props: indexProps({ filters: { ...filters, page: 3 } }),
    })
    const select = wrapper.findAll('[data-testid="admin-contact-messages-toolbar"] select')[0]
    const values = select.findAll('option').map((option) => option.attributes('value'))
    expect(values).toEqual(
      expect.arrayContaining(['demo', 'pricing', 'migration', 'technical', 'partnership', 'other'])
    )

    await select.setValue('technical')
    expect(visits.calls.at(-1)).toEqual([
      '/admin/contact-messages',
      { ...filters, subject: 'technical', page: 1 },
    ])
  })

  test('le filtre période propose les derniers jours et revient en page 1', async () => {
    const wrapper = mount(MessagesIndex, {
      props: indexProps({ filters: { ...filters, page: 3 } }),
    })
    const select = wrapper.findAll('[data-testid="admin-contact-messages-toolbar"] select')[1]
    const recent = select.get('option[value="recent"]')
    expect(recent.text()).toBe('admin.contactMessages.periods.recent(30)')

    await select.setValue('recent')
    expect(visits.calls.at(-1)).toEqual([
      '/admin/contact-messages',
      { ...filters, period: 'recent', page: 1 },
    ])
  })
})

describe('admin/contact_messages/show', () => {
  const detail: AdminContactMessageDetail = {
    id: ID,
    subject: 'migration',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.test',
    organization: 'Marina Bleue',
    fleetSize: '5-20',
    message: 'Ligne 1\nLigne 2',
    locale: 'en',
    createdAt: '2026-12-10T09:30:00.000Z',
  }

  function mountShow(over: Partial<AdminContactMessageDetail> = {}) {
    return mount(MessageShow, { props: { message: { ...detail, ...over } } })
  }

  test('rend le message, l’expéditeur et le sujet', () => {
    const wrapper = mountShow()
    expect(wrapper.get('h1').text()).toBe('Ada Lovelace')
    expect(wrapper.text()).toContain('admin.contactMessages.subjects.migration')
    expect(wrapper.get('[data-testid="admin-contact-message-body"]').text()).toBe(
      'Ligne 1\nLigne 2'
    )

    const details = wrapper.get('[data-testid="admin-contact-message-details"]').text()
    expect(details).toContain('ada@example.test')
    expect(details).toContain('Marina Bleue')
    expect(details).toContain('5-20')
    expect(details).toContain('admin.contactMessages.locales.en')
    expect(details).toContain('datetime:2026-12-10T09:30')
  })

  test('sans organisation ni taille de flotte', () => {
    const details = mountShow({ organization: null, fleetSize: null })
      .get('[data-testid="admin-contact-message-details"]')
      .text()
    expect(details.match(/admin\.contactMessages\.show\.none/g)).toHaveLength(2)
  })

  test('une locale hors de l’app reste affichée telle quelle', () => {
    const details = mountShow({ locale: 'de' })
      .get('[data-testid="admin-contact-message-details"]')
      .text()
    expect(details).toContain('de')
    expect(details).not.toContain('admin.contactMessages.locales')
  })

  test('le bouton Répondre ouvre le client mail, hors routage Inertia', () => {
    const reply = mountShow().get('[data-testid="admin-contact-message-reply"]')
    expect(reply.element.tagName).toBe('A')
    expect(reply.attributes('href')).toBe('mailto:ada@example.test')
    expect(reply.attributes('data-inertia-link')).toBeUndefined()
  })

  test('le lien retour mène à la liste', () => {
    const back = mountShow().get('header a[data-inertia-link]')
    expect(back.attributes('data-route')).toBe('admin.contactMessages.index')
  })
})
