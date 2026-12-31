import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { reactive } from 'vue'

/** Écran Référentiels du back-office plateforme (#1362). */

const visits = vi.hoisted(() => ({
  lists: [] as Array<[string, Record<string, unknown>]>,
  gets: [] as string[],
  sent: [] as Array<{ method: string; url: string; data: Record<string, unknown> }>,
  errors: {} as Record<string, string>,
}))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/catalogs', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: (url: string) => visits.gets.push(url) },
  useForm: (initial: Record<string, unknown>) => {
    let transform = (data: Record<string, unknown>) => data
    const send = (method: string) => (url: string) =>
      visits.sent.push({ method, url, data: transform(form) })
    const form: Record<string, unknown> = reactive({
      ...initial,
      errors: visits.errors,
      processing: false,
      transform: (fn: typeof transform) => (transform = fn),
      post: send('post'),
      put: send('put'),
    })
    return form
  },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/composables/use_list_filters')>()
  return {
    ...actual,
    visitList: (url: string, query: Record<string, unknown>) => visits.lists.push([url, query]),
  }
})

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    locale: { value: 'fr' },
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template: '<a :data-route="route" :data-params="JSON.stringify(params)"><slot /></a>',
    props: ['href', 'route', 'params'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import CatalogForm from '../../inertia/pages/admin/catalogs/form.vue'
import CatalogsIndex from '../../inertia/pages/admin/catalogs/index.vue'
import type {
  AdminCatalogFormProps,
  AdminCatalogRow,
  AdminCatalogsIndexProps,
} from '../../shared/types/admin_catalog'

function row(over: Partial<AdminCatalogRow> = {}): AdminCatalogRow {
  return {
    id: 7,
    name: 'F150',
    slug: 'f150',
    aliases: [],
    parentId: 3,
    parentName: 'Yamaha',
    tags: ['outboard_thermal'],
    detail: '63P',
    active: true,
    edited: false,
    usage: { linked: 0, matched: 0, organizations: 0 },
    ...over,
  }
}

function indexProps(over: Partial<AdminCatalogsIndexProps> = {}): AdminCatalogsIndexProps {
  return {
    kind: 'engine-models',
    entries: { data: [row()], meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 } },
    filters: { q: '', parent: null, state: '', page: 1 },
    parents: [{ id: 3, label: 'Yamaha' }],
    ...over,
  }
}

function formProps(over: Partial<AdminCatalogFormProps> = {}): AdminCatalogFormProps {
  return {
    kind: 'engine-brands',
    entry: null,
    parents: [],
    parentId: null,
    countryOptions: [{ value: 'FR', label: 'France' }],
    ...over,
  }
}

const entry = {
  id: 3,
  name: 'Yamaha',
  slug: 'yamaha',
  parentName: null,
  edited: false,
  values: {
    name: 'Yamaha',
    country: null,
    families: ['outboard_thermal'],
    aliases: ['yam'],
    isActive: true,
  },
  usage: { linked: 4, matched: 2, organizations: 3 },
}

beforeEach(() => {
  visits.lists.length = 0
  visits.gets.length = 0
  visits.sent.length = 0
  visits.errors = {}
})

describe('admin/catalogs/index', () => {
  test('une ligne dit son parent, sa famille, son utilisation et son état', () => {
    const wrapper = mount(CatalogsIndex, {
      props: indexProps({
        entries: {
          data: [row({ edited: true, usage: { linked: 4, matched: 0, organizations: 2 } })],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const text = wrapper.get('[data-testid="admin-catalog-row-7"]').text()
    expect(text).toContain('Yamaha')
    expect(text).toContain('63P')
    expect(text).toContain('boats.options.engineCatalogFamily.outboard_thermal')
    expect(text).toContain('admin.catalogs.usage.linked(4,4)')
    expect(text).not.toContain('admin.catalogs.usage.matched')
    expect(text).toContain('admin.catalogs.states.edited')
    expect(wrapper.get('[data-route="admin.catalogs.edit"]').attributes('data-params')).toBe(
      '{"kind":"engine-models","id":7}'
    )
  })

  test('une entrée sans utilisation le dit', () => {
    const wrapper = mount(CatalogsIndex, { props: indexProps() })
    expect(wrapper.get('[data-testid="admin-catalog-usage"]').text()).toBe(
      'admin.catalogs.usage.none'
    )
  })

  test('les ports se consultent : ni ajout ni correction, lien vers l’organisation', () => {
    const wrapper = mount(CatalogsIndex, {
      props: indexProps({
        kind: 'ports',
        entries: {
          data: [
            row({
              slug: null,
              tags: ['FR'],
              usage: { linked: 5, matched: 0, organizations: 1 },
            }),
          ],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    expect(wrapper.find('[data-testid="admin-catalogs-create"]').exists()).toBe(false)
    expect(wrapper.find('[data-route="admin.catalogs.edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-route="admin.organizations.show"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('admin.catalogs.portsIntro')
    expect(wrapper.text()).toContain('France')
    expect(wrapper.text()).toContain('admin.catalogs.usage.total(5,5)')
  })

  test('onglets, filtre par marque, pagination et liste vide', async () => {
    const wrapper = mount(CatalogsIndex, {
      props: indexProps({
        entries: {
          data: [row()],
          meta: { total: 60, perPage: 25, currentPage: 1, lastPage: 3 },
        },
      }),
    })
    await wrapper.get('[data-testid="admin-catalogs-tabs"]').findAll('button')[0].trigger('click')
    expect(visits.gets).toEqual(['/admin/catalogs/boat-brands'])

    await wrapper.get('#admin-catalogs-parent').setValue('3')
    expect(visits.lists.at(-1)).toEqual([
      '/admin/catalogs/engine-models',
      { q: '', parent: 3, state: '', page: 1 },
    ])

    wrapper.getComponent({ name: 'BasePagination' }).vm.$emit('update:page', 2)
    expect(visits.lists.at(-1)?.[1]).toMatchObject({ page: 2 })

    const empty = mount(CatalogsIndex, {
      props: indexProps({
        entries: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(empty.text()).toContain('admin.catalogs.empty')
    expect(empty.find('[data-testid="admin-catalogs-table"]').exists()).toBe(false)
  })

  test('seule une marque propose l’état « désactivée »', () => {
    const states = (kind: AdminCatalogsIndexProps['kind']) =>
      mount(CatalogsIndex, { props: indexProps({ kind }) })
        .get('#admin-catalogs-state')
        .findAll('option')
        .map((option) => option.attributes('value'))
    expect(states('engine-brands')).toEqual(['', 'edited', 'inactive'])
    expect(states('engine-models')).toEqual(['', 'edited'])
  })
})

describe('admin/catalogs/form', () => {
  test('la correction annonce l’utilisation avant l’enregistrement', () => {
    const wrapper = mount(CatalogForm, { props: formProps({ entry }) })
    const notice = wrapper.get('[data-testid="admin-catalog-usage-notice"]').text()
    expect(notice).toContain('admin.catalogs.notice.edit')
    expect(notice).toContain('admin.catalogs.usage.linked(4,4)')
    expect(notice).toContain('admin.catalogs.usage.organizations(3,3)')
    expect(visits.sent).toEqual([])
  })

  test('la correction envoie toutes les valeurs, sans parent', async () => {
    const wrapper = mount(CatalogForm, { props: formProps({ entry }) })
    await wrapper.get('#admin-catalog-name').setValue('Yamaha Marine')
    await wrapper.get('#admin-catalog-country').setValue('FR')
    await wrapper.get('#admin-catalog-aliases').setValue('yam\n\n  yamaha motor ')
    await wrapper.get('#admin-catalog-families-jet').setValue(true)
    await wrapper.get('#admin-catalog-isActive').trigger('click')
    await wrapper.get('form').trigger('submit')
    expect(visits.sent).toEqual([
      {
        method: 'put',
        url: '/admin/catalogs/engine-brands/3',
        data: {
          name: 'Yamaha Marine',
          country: 'FR',
          families: ['outboard_thermal', 'jet'],
          aliases: ['yam', 'yamaha motor'],
          isActive: false,
        },
      },
    ])
  })

  test('repart des valeurs enregistrées, mais garde la saisie après un refus', async () => {
    const wrapper = mount(CatalogForm, { props: formProps({ entry }) })
    await wrapper.get('#admin-catalog-name').setValue('Marine Motors')
    // Refus du serveur : mêmes valeurs enregistrées, nouvel objet.
    await wrapper.setProps({ entry: structuredClone(entry) })
    expect(wrapper.get<HTMLInputElement>('#admin-catalog-name').element.value).toBe('Marine Motors')

    // Enregistré : le serveur a gardé l'ancien nom en alias.
    const values = { ...entry.values, name: 'Marine Motors', aliases: ['yam', 'Yamaha'] }
    await wrapper.setProps({ entry: { ...entry, name: 'Marine Motors', values } })
    await wrapper.get('form').trigger('submit')
    expect(visits.sent.at(-1)?.data).toEqual(values)
  })

  test('l’ajout d’un modèle demande sa marque et envoie des nombres', async () => {
    const wrapper = mount(CatalogForm, {
      props: formProps({
        kind: 'engine-models',
        parents: [
          { id: 3, label: 'Yamaha' },
          { id: 4, label: 'Suzuki' },
        ],
        parentId: 3,
      }),
    })
    await wrapper.get('#admin-catalog-parentId').setValue('4')
    await wrapper.get('#admin-catalog-name').setValue('DF60')
    await wrapper.get('#admin-catalog-family').setValue('outboard_thermal')
    await wrapper.get('#admin-catalog-powerHp').setValue('60')
    await wrapper.get('#admin-catalog-cylinders').setValue('trois')
    await wrapper.get('form').trigger('submit')
    expect(visits.sent[0]).toMatchObject({
      method: 'post',
      url: '/admin/catalogs/engine-models',
      data: { parentId: 4, name: 'DF60', powerHp: 60, cylinders: 'trois', fuel: null, aliases: [] },
    })
  })

  test('la pièce d’une référence est figée après la création', () => {
    const create = mount(CatalogForm, { props: formProps({ kind: 'engine-part-references' }) })
    expect(create.find('#admin-catalog-partKey').exists()).toBe(true)
    const edit = mount(CatalogForm, {
      props: formProps({
        kind: 'engine-part-references',
        entry: { ...entry, slug: null, values: { reference: 'A-1', sourceLabel: 'Notice' } },
      }),
    })
    expect(edit.find('#admin-catalog-partKey').exists()).toBe(false)
  })

  test('une erreur du serveur s’affiche sur son champ', () => {
    visits.errors = { name: 'Nom obligatoire', families: 'Choisissez une famille' }
    const wrapper = mount(CatalogForm, { props: formProps() })
    expect(wrapper.text()).toContain('Nom obligatoire')
    expect(wrapper.text()).toContain('Choisissez une famille')
  })
})
