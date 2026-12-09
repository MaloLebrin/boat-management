import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { expect, test, vi } from 'vitest'

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return { ...actual, usePage: vi.fn() }
})

import { usePage } from '@inertiajs/vue3'
import { useFeatureFlags } from '../../inertia/composables/use_feature_flags'

function mountWithProps(props: Record<string, unknown>) {
  vi.mocked(usePage).mockReturnValue({ props } as ReturnType<typeof usePage>)

  let result: ReturnType<typeof useFeatureFlags> | undefined
  mount(
    defineComponent({
      setup() {
        result = useFeatureFlags()
        return {}
      },
      template: '<div />',
    })
  )
  return result!
}

test('une clé présente dans la prop partagée est active', () => {
  const { isEnabled } = mountWithProps({ featureFlags: ['csvImport'] })
  expect(isEnabled('csvImport')).toBe(true)
})

test('une clé absente (flag coupé ou caché) se lit false', () => {
  const { isEnabled } = mountWithProps({ featureFlags: [] })
  expect(isEnabled('csvImport')).toBe(false)
})

test('une page sans la prop (erreur, hors layout) ne casse pas la lecture', () => {
  const { isEnabled } = mountWithProps({})
  expect(isEnabled('csvImport')).toBe(false)
})
