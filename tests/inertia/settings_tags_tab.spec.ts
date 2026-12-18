import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Capability } from '../../shared/types/permissions'
import type { SettingsTagsProps, TagRow } from '../../shared/types/tag'

const routerDelete = vi.fn()
const formPost = vi.fn()
const formPut = vi.fn()
let capabilities: Capability[] = []

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}))

vi.mock('~/composables/use_permissions', () => ({
  usePermissions: () => ({ can: (capability: Capability) => capabilities.includes(capability) }),
}))

vi.mock('@inertiajs/vue3', () => ({
  router: { delete: (...args: unknown[]) => routerDelete(...args) },
  useForm: (data: Record<string, unknown>) => ({
    ...data,
    errors: {},
    processing: false,
    post: (...args: unknown[]) => formPost(...args),
    put: (...args: unknown[]) => formPut(...args),
    reset: vi.fn(),
    defaults: vi.fn(),
    clearErrors: vi.fn(),
  }),
}))

import SettingsTagsTab from '../../inertia/components/settings/tags/SettingsTagsTab.vue'
import BaseConfirmModal from '../../inertia/components/base/BaseConfirmModal.vue'

function row(overrides: Partial<TagRow> = {}): TagRow {
  return { id: 1, name: 'Urgent', color: 'coral', usageCount: 3, ...overrides }
}

function mountTab(props: Partial<SettingsTagsProps> = {}) {
  return mount(SettingsTagsTab, {
    props: { tags: [], limit: 200, ...props },
    global: { stubs: { teleport: true } },
  })
}

describe('SettingsTagsTab (#1157)', () => {
  beforeEach(() => {
    routerDelete.mockReset()
    formPost.mockReset()
    formPut.mockReset()
    capabilities = ['tags.view', 'tags.manage', 'tags.delete']
  })

  test('catalogue vide : état vide et formulaire de création', () => {
    const w = mountTab()
    expect(w.text()).toContain('settings.tags.empty.title')
    expect(w.find('[data-testid="tag-form"]').exists()).toBe(true)
  })

  test('liste les tags avec leur nombre d’objets', () => {
    const w = mountTab({ tags: [row(), row({ id: 2, name: 'Hivernage', usageCount: 0 })] })
    expect(w.find('[data-testid="tag-row-1"]').text()).toContain('Urgent')
    expect(w.find('[data-testid="tag-row-1"]').text()).toContain(
      'settings.tags.usage:{"count":"3"}'
    )
    expect(w.find('[data-testid="tags-count"]').text()).toBe(
      'settings.tags.count:{"count":"2","limit":"200"}'
    )
  })

  test('le formulaire de création poste sur /settings/tags', async () => {
    const w = mountTab()
    await w.find('#tag-name').setValue('Hivernage')
    await w.find('[data-testid="tag-form"] form').trigger('submit')
    expect(formPost).toHaveBeenCalledWith('/settings/tags', expect.anything())
  })

  test('éditer une ligne puis enregistrer envoie un PUT', async () => {
    const w = mountTab({ tags: [row()] })
    await w.find('[data-testid="tag-edit"]').trigger('click')
    await w.find('[data-testid="tag-row-1"] form').trigger('submit')
    expect(formPut).toHaveBeenCalledWith('/settings/tags/1', expect.anything())
  })

  test('supprimer passe par une confirmation qui annonce le nombre d’objets', async () => {
    const w = mountTab({ tags: [row()] })
    await w.find('[data-testid="tag-delete"]').trigger('click')
    const modal = w.findComponent(BaseConfirmModal)
    expect(modal.props('open')).toBe(true)
    expect(modal.props('message')).toBe('settings.tags.deleteMessage:{"count":"3"}')
    modal.vm.$emit('confirm')
    expect(routerDelete).toHaveBeenCalledWith('/settings/tags/1', expect.anything())
  })

  test('un member n’a ni suppression ; sans tags.manage, ni création ni édition', () => {
    capabilities = ['tags.view', 'tags.manage']
    const member = mountTab({ tags: [row()] })
    expect(member.find('[data-testid="tag-delete"]').exists()).toBe(false)
    expect(member.find('[data-testid="tag-edit"]').exists()).toBe(true)

    capabilities = ['tags.view']
    const reader = mountTab({ tags: [row()] })
    expect(reader.find('[data-testid="tag-form"]').exists()).toBe(false)
    expect(reader.find('[data-testid="tag-edit"]').exists()).toBe(false)
  })

  test('limite atteinte : le champ de création est désactivé', () => {
    const w = mountTab({ tags: [row()], limit: 1 })
    expect(w.find('#tag-name').attributes('disabled')).toBeDefined()
  })
})
