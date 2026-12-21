import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Création d'une organisation et invitation de son responsable depuis le
 * back-office (#1152) : formulaire de création, carte d'invitation de la
 * fiche d'une organisation sans membre.
 */

const mutations = vi.hoisted(() => ({
  calls: [] as Array<[string, string, Record<string, unknown>]>,
}))

const forms = vi.hoisted(() => ({ last: null as null | Record<string, unknown> }))

const ui = vi.hoisted(() => ({ locale: 'fr' }))

vi.mock('@inertiajs/vue3', async () => {
  const { reactive } = await import('vue')
  return {
    Head: { template: '<span />' },
    useForm: (initial: Record<string, unknown>) => {
      const keys = Object.keys(initial)
      const form: Record<string, unknown> = reactive({
        ...initial,
        errors: {} as Record<string, string>,
        processing: false,
        post: (url: string) =>
          mutations.calls.push([
            'post',
            url,
            Object.fromEntries(keys.map((key) => [key, form[key]])),
          ]),
      })
      forms.last = form
      return form
    },
  }
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: {
    props: ['route'],
    template: '<form :data-route="route"><slot :processing="false" :errors="{}" /></form>',
  },
  Link: { props: ['route', 'params'], template: '<a :data-route="route"><slot /></a>' },
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
    locale: { value: ui.locale },
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDateTime: (v: string) => `dt:${v.slice(0, 10)}` }),
}))

import AdminOrganizationOwnerInvitation from '../../inertia/components/admin/organizations/AdminOrganizationOwnerInvitation.vue'
import OrganizationCreate from '../../inertia/pages/admin/organizations/create.vue'
import type { AdminOrganizationDetail } from '../../shared/types/admin'

const AdminShell = { template: '<div><slot /></div>' }

const detail: AdminOrganizationDetail = {
  id: 7,
  name: 'Voiles du Ponant',
  slug: 'voiles-du-ponant',
  plan: 'free',
  type: null,
  fleetSize: null,
  currency: 'EUR',
  requireTwoFactor: false,
  ssoDomain: null,
  storageUsedBytes: 0,
  createdAt: '2026-12-18T00:00:00.000Z',
  deletionRequestedAt: null,
  subscription: null,
  modules: [],
  members: [],
  boatCount: 0,
  aiTokens: { month: '2026-12', used: 0, byokUsed: 0 },
  aiQuota: { planLimit: null, override: null },
  flagOverrides: [],
  ownerInvitation: {
    email: 'capitaine@ponant.fr',
    expiresAt: '2026-12-25T10:00:00.000Z',
    expired: false,
  },
}

function mountInvitation(over: Partial<AdminOrganizationDetail> = {}) {
  return mount(AdminOrganizationOwnerInvitation, {
    props: { organization: { ...detail, ...over } },
  })
}

beforeEach(() => {
  mutations.calls = []
  ui.locale = 'fr'
})

describe('admin/organizations/create (#1152)', () => {
  test('poste vers admin.organizations.store avec ses cinq champs', () => {
    const wrapper = mount(OrganizationCreate, { global: { stubs: { AdminShell } } })
    const form = wrapper.get('[data-testid="admin-organization-create-form"]')
    expect(form.attributes('data-route')).toBe('admin.organizations.store')
    for (const name of ['organizationName', 'organizationType', 'fleetSize', 'email', 'locale']) {
      expect(form.find(`[name="${name}"]`).exists(), name).toBe(true)
    }
    expect(form.get('[name="email"]').attributes('type')).toBe('email')
    expect(wrapper.text()).toContain('admin.organizations.create.submit')
  })

  test('propose les types et tailles de flotte de l’inscription', () => {
    const wrapper = mount(OrganizationCreate, { global: { stubs: { AdminShell } } })
    const types = wrapper.findAll('[name="organizationType"] option').map((o) => o.text())
    expect(types).toContain('auth.signup.orgTypes.rental')
    const sizes = wrapper.findAll('[name="fleetSize"] option').map((o) => o.text())
    expect(sizes).toContain('auth.signup.fleetSizes.s4')
  })

  test('langue de l’invitation (#1172) : FR et EN proposés, celle de l’écran par défaut', async () => {
    ui.locale = 'en'
    const wrapper = mount(OrganizationCreate, { global: { stubs: { AdminShell } } })
    const select = wrapper.get<HTMLSelectElement>('select[name="locale"]')
    const values = select.findAll('option').map((o) => o.attributes('value'))
    expect(values).toEqual(expect.arrayContaining(['fr', 'en']))
    expect(select.findAll('option').map((o) => o.text())).toContain(
      'admin.organizations.invitationLocales.fr'
    )
    expect(select.element.value).toBe('en')

    await select.setValue('fr')
    expect(select.element.value).toBe('fr')
  })
})

describe('AdminOrganizationOwnerInvitation (#1152)', () => {
  test('montre l’invitation en attente et sa date de fin', () => {
    const wrapper = mountInvitation()
    const pending = wrapper.get('[data-testid="admin-owner-invitation-pending"]')
    expect(pending.text()).toContain('capitaine@ponant.fr')
    expect(pending.text()).toContain('admin.organizations.ownerInvitation.expiresAt(dt:2026-12-25)')
    expect(wrapper.text()).toContain('admin.organizations.ownerInvitation.resend')
  })

  test('signale un lien expiré', () => {
    const wrapper = mountInvitation({
      ownerInvitation: { ...detail.ownerInvitation!, expired: true },
    })
    expect(wrapper.text()).toContain('admin.organizations.ownerInvitation.expired')
    expect(wrapper.text()).not.toContain('admin.organizations.ownerInvitation.expiresAt')
  })

  test('renvoie à l’adresse pré-remplie', async () => {
    const wrapper = mountInvitation()
    await wrapper.get('form').trigger('submit')
    expect(mutations.calls).toEqual([
      [
        'post',
        '/admin/organizations/7/owner-invitation',
        { email: 'capitaine@ponant.fr', locale: 'fr' },
      ],
    ])
  })

  test('sans invitation : champ vide, bouton « Envoyer » désactivé tant qu’il est vide', async () => {
    const wrapper = mountInvitation({ ownerInvitation: null })
    expect(wrapper.find('[data-testid="admin-owner-invitation-none"]').exists()).toBe(true)
    const submit = wrapper.get('[data-testid="admin-owner-invitation-submit"]')
    expect(submit.text()).toContain('admin.organizations.ownerInvitation.send')
    expect(submit.attributes('disabled')).toBeDefined()

    await wrapper.get('form').trigger('submit')
    expect(mutations.calls).toEqual([])

    await wrapper.get('input[name="email"]').setValue('reprise@orpheline.fr')
    await wrapper.get('form').trigger('submit')
    expect(mutations.calls).toEqual([
      [
        'post',
        '/admin/organizations/7/owner-invitation',
        { email: 'reprise@orpheline.fr', locale: 'fr' },
      ],
    ])
  })

  test('envoie la langue choisie (#1172)', async () => {
    const wrapper = mountInvitation()
    await wrapper.get('select[name="locale"]').setValue('en')
    await wrapper.get('form').trigger('submit')
    expect(mutations.calls).toEqual([
      [
        'post',
        '/admin/organizations/7/owner-invitation',
        { email: 'capitaine@ponant.fr', locale: 'en' },
      ],
    ])
  })

  test('affiche l’erreur de validation du serveur sous le champ', async () => {
    const wrapper = mountInvitation()
    ;(forms.last!.errors as Record<string, string>).email = 'validator.email'
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="admin-organization-owner-invitation"]').text()).toContain(
      'validator.email'
    )
  })

  test('à la suppression programmée : pas de formulaire', () => {
    const wrapper = mountInvitation({ deletionRequestedAt: '2026-12-18T00:00:00.000Z' })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('admin.organizations.management.pendingDeletion')
  })
})
