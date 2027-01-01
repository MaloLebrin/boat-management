import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/** Écrans Annonces du back-office plateforme (#1364). */

const calls = vi.hoisted(() => ({
  mutations: [] as Array<[string, string, Record<string, unknown>?]>,
  visits: [] as Array<[string, Record<string, unknown>]>,
  errors: {} as Record<string, string>,
}))

vi.mock('@inertiajs/vue3', async () => {
  const { reactive } = await import('vue')
  return {
    usePage: () => ({ props: { path: '/admin/announcements', isPlatformAdmin: true } }),
    Head: { template: '<span />' },
    router: {
      get: vi.fn(),
      delete: (url: string) => calls.mutations.push(['delete', url]),
    },
    useForm: (data: Record<string, unknown>) => {
      const form = reactive({
        ...data,
        errors: calls.errors,
        processing: false,
        post: (url: string) => calls.mutations.push(['post', url, values()]),
        put: (url: string) => calls.mutations.push(['put', url, values()]),
      }) as Record<string, unknown>
      const values = () => Object.fromEntries(Object.keys(data).map((key) => [key, form[key]]))
      return form
    },
  }
})
vi.mock('~/composables/use_list_filters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/use_list_filters')>()),
  visitList: (url: string, query: Record<string, unknown>) => calls.visits.push([url, query]),
}))
vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
    locale: { value: 'fr' },
  }),
}))
vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))
vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import Create from '../../inertia/pages/admin/announcements/create.vue'
import Edit from '../../inertia/pages/admin/announcements/edit.vue'
import Index from '../../inertia/pages/admin/announcements/index.vue'
import type { AdminAnnouncementRow, AdminAnnouncementsIndexProps } from '../../shared/types/admin'

const row: AdminAnnouncementRow = {
  id: 12,
  kind: 'maintenance',
  audience: 'pro',
  status: 'scheduled',
  messageFr: 'Coupure dimanche.',
  messageEn: 'Outage on Sunday.',
  startsAt: '2027-01-10T22:00',
  endsAt: '2027-01-11T06:30',
}

function indexProps(
  over: Partial<AdminAnnouncementsIndexProps> = {}
): AdminAnnouncementsIndexProps {
  return {
    announcements: { data: [row], meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 } },
    filters: { status: '', page: 1 },
    ...over,
  }
}

beforeEach(() => {
  calls.mutations = []
  calls.visits = []
  calls.errors = {}
  document.body.innerHTML = ''
})

describe('admin/announcements/index', () => {
  test('une ligne : deux langues, statut, type, cible et heures de Paris telles quelles', () => {
    const text = mount(Index, { props: indexProps() })
      .get('[data-testid="admin-announcement-row-12"]')
      .text()
    expect(text).toContain('Coupure dimanche.')
    expect(text).toContain('Outage on Sunday.')
    expect(text).toContain('admin.announcements.statuses.scheduled')
    expect(text).toContain('admin.announcements.kinds.maintenance')
    expect(text).toContain('admin.announcements.audiences.pro')
    expect(text).toContain('10/01/2027 22:00')
    expect(text).toContain('11/01/2027 06:30')
  })

  test('liens de création et de modification', () => {
    const hrefs = mount(Index, { props: indexProps() })
      .findAll('a')
      .map((link) => link.attributes('href'))
    expect(hrefs).toContain('/admin/announcements/create')
    expect(hrefs).toContain('/admin/announcements/12/edit')
  })

  test('filtrer revient à la première page, paginer garde le filtre', async () => {
    const wrapper = mount(Index, {
      props: indexProps({
        announcements: {
          data: [row],
          meta: { total: 60, perPage: 25, currentPage: 2, lastPage: 3 },
        },
        filters: { status: 'scheduled', page: 2 },
      }),
    })
    await wrapper.get('select').setValue('ended')
    wrapper.getComponent({ name: 'BasePagination' }).vm.$emit('update:page', 3)
    expect(calls.visits).toEqual([
      ['/admin/announcements', { status: 'ended', page: 1 }],
      ['/admin/announcements', { status: 'scheduled', page: 3 }],
    ])
  })

  test('liste vide', () => {
    const wrapper = mount(Index, {
      props: indexProps({
        announcements: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.announcements.empty')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  test('supprimer demande confirmation', async () => {
    const wrapper = mount(Index, { props: indexProps(), attachTo: document.body })
    await wrapper.get('[data-testid="admin-announcement-delete-12"]').trigger('click')
    expect(calls.mutations).toEqual([])
    expect(document.body.textContent).toContain('admin.announcements.deleteMessage')

    wrapper.getComponent({ name: 'BaseConfirmModal' }).vm.$emit('confirm')
    expect(calls.mutations).toEqual([['delete', '/admin/announcements/12']])
    wrapper.unmount()
  })
})

describe('formulaire d’annonce', () => {
  test('création : POST des champs saisis', async () => {
    const wrapper = mount(Create)
    expect(wrapper.text()).not.toContain('admin.announcements.form.editNotice')
    await wrapper.get('#kind').setValue('feature')
    await wrapper.get('#audience').setValue('enterprise')
    await wrapper.get('#messageFr').setValue('Nouveau')
    await wrapper.get('#messageEn').setValue('New')
    await wrapper.get('#startsAt').setValue('2027-02-01T08:00')
    await wrapper.get('#endsAt').setValue('2027-02-08T08:00')
    await wrapper.get('form').trigger('submit')
    expect(calls.mutations).toEqual([
      [
        'post',
        '/admin/announcements',
        {
          kind: 'feature',
          audience: 'enterprise',
          messageFr: 'Nouveau',
          messageEn: 'New',
          startsAt: '2027-02-01T08:00',
          endsAt: '2027-02-08T08:00',
        },
      ],
    ])
  })

  test('modification : champs préremplis, avertissement et PUT', async () => {
    const wrapper = mount(Edit, { props: { announcement: row } })
    expect((wrapper.get('#startsAt').element as HTMLInputElement).value).toBe('2027-01-10T22:00')
    expect((wrapper.get('#audience').element as HTMLSelectElement).value).toBe('pro')
    expect(wrapper.text()).toContain('admin.announcements.form.editNotice')
    await wrapper.get('#endsAt').setValue('2027-01-11T08:00')
    await wrapper.get('form').trigger('submit')
    expect(calls.mutations).toEqual([
      [
        'put',
        '/admin/announcements/12',
        expect.objectContaining({ messageFr: 'Coupure dimanche.', endsAt: '2027-01-11T08:00' }),
      ],
    ])
  })

  test('une erreur du serveur s’affiche sous son champ', () => {
    calls.errors = { endsAt: 'La fin doit être après le début.' }
    const wrapper = mount(Create)
    expect(wrapper.get('#endsAt').attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('La fin doit être après le début.')
  })
})
