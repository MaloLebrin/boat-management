import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { reactive } from 'vue'

const { patch, shared } = vi.hoisted(() => ({
  patch: vi.fn(),
  shared: { featureFlags: ['tags'] as string[], tagOptions: [] },
}))

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: shared }),
  useForm: (initial: { tags: string[] }) => {
    const form = reactive({
      ...initial,
      errors: {},
      processing: false,
      clearErrors: () => {},
      patch: (url: string, options: { onSuccess: () => void }) => {
        patch(url, [...form.tags], options)
        options.onSuccess()
      },
    })
    return form
  },
}))

import InstrumentDeviceTags from '../../inertia/components/boats/show/tabs/instruments/InstrumentDeviceTags.vue'

const device = { id: 4, tags: [{ id: 1, name: 'Hivernage', color: 'mint' }] }
const render = (canEdit = true) =>
  mount(InstrumentDeviceTags, { props: { boatId: 7, device, canEdit } as never })

beforeEach(() => {
  patch.mockClear()
  shared.featureFlags = ['tags']
})

test('le formulaire part des tags de l’appareil et n’envoie qu’eux', async () => {
  const w = render()
  expect(w.text()).toContain('Hivernage')

  await w.get('[data-testid="device-tags-edit"]').trigger('click')
  await w.get('[data-testid="device-tags-form"]').trigger('submit')

  expect(patch).toHaveBeenCalledWith(
    '/boats/7/instrument-devices/4/tags',
    ['Hivernage'],
    expect.objectContaining({ preserveScroll: true, only: ['inventory', 'tagOptions'] })
  )
  expect(w.find('[data-testid="device-tags-form"]').exists()).toBe(false)
})

test('inventaire en cache sans tags : rien ne casse, et rien ne s’édite', () => {
  const w = mount(InstrumentDeviceTags, {
    props: { boatId: 7, device: { id: 4 }, canEdit: true } as never,
  })
  expect(w.find('[data-testid="tag-list"]').exists()).toBe(false)
  expect(w.find('[data-testid="device-tags-edit"]').exists()).toBe(false)
})

test('pas de bouton sans le droit, ni flag coupé', () => {
  expect(render(false).find('[data-testid="device-tags-edit"]').exists()).toBe(false)
  shared.featureFlags = []
  expect(render().find('[data-testid="device-tags-edit"]').exists()).toBe(false)
})
