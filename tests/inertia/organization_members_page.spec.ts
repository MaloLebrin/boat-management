import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import MembersPage from '../../inertia/pages/organization/members.vue'
import SettingsMembersInviteForm from '../../inertia/components/settings/tabs/SettingsMembersInviteForm.vue'
import type { OrganizationMembersPageProps } from '../../shared/types/organization'

vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<span />' },
  router: { put: vi.fn(), delete: vi.fn() },
  useForm: () => ({
    email: '',
    role: 'member',
    boatIds: [],
    errors: {},
    processing: false,
    post: vi.fn(),
    reset: vi.fn(),
  }),
  usePage: () => ({ props: { appT: {}, locale: 'en' } }),
}))

const boatOptions = [
  { id: 1, name: 'Bora Bora' },
  { id: 2, name: 'Santorini' },
]

function mountPage(overrides: Partial<OrganizationMembersPageProps> = {}) {
  return mount(MembersPage, {
    props: {
      members: [
        {
          id: 10,
          userId: 2,
          fullName: 'Alice Skipper',
          email: 'alice@example.com',
          role: 'member',
          twoFactorEnabled: false,
        },
      ],
      canManageMembers: true,
      boatOptions,
      ...overrides,
    },
  })
}

describe('organization/members — ajout par invitation (#1186)', () => {
  test("l'ajout passe par le formulaire d'invitation, avec les bateaux de l'organisation", () => {
    const wrapper = mountPage()

    const form = wrapper.findComponent(SettingsMembersInviteForm)
    expect(form.exists()).toBe(true)
    expect(form.props('boatOptions')).toEqual(boatOptions)
    expect(form.props('dismissible')).toBe(false)
    expect(wrapper.text()).toContain('organization.members.invite.hint')
  })

  test("pas de formulaire d'ajout sans le droit de gérer les membres", () => {
    const wrapper = mountPage({ canManageMembers: false })

    expect(wrapper.findComponent(SettingsMembersInviteForm).exists()).toBe(false)
  })
})
