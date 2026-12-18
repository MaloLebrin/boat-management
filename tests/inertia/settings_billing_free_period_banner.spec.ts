import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, values?: Record<string, string>) =>
      values ? `${k}(${JSON.stringify(values)})` : k,
    locale: { value: 'fr' },
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDateLong: (d: string) => `long:${d}` }),
}))

import SettingsBillingFreePeriodBanner from '../../inertia/components/settings/SettingsBillingFreePeriodBanner.vue'

/** Bandeau de période offerte sans moyen de paiement (#1144). */
function mountBanner(canManageBilling: boolean) {
  return mount(SettingsBillingFreePeriodBanner, {
    props: { endsAt: '2031-04-01T00:00:00.000Z', canManageBilling },
    global: {
      stubs: {
        BaseButton: {
          emits: ['click'],
          template: '<button data-test="cta" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
}

test('shows the end date formatted by useDateFormat', () => {
  const w = mountBanner(true)
  expect(w.text()).toContain('settings.billing.freePeriod.title')
  expect(w.text()).toContain('long:2031-04-01T00:00:00.000Z')
  expect(w.text()).toContain('settings.billing.freePeriod.body')
})

test('a billing manager gets the portal button, which emits openPortal', async () => {
  const w = mountBanner(true)
  const cta = w.get('[data-test="cta"]')
  expect(cta.text()).toContain('settings.billing.freePeriod.cta')
  await cta.trigger('click')
  expect(w.emitted('openPortal')).toHaveLength(1)
})

test('someone without subscription.manage reads who can add a card instead', () => {
  const w = mountBanner(false)
  expect(w.find('[data-test="cta"]').exists()).toBe(false)
  expect(w.text()).toContain('settings.billing.freePeriod.adminOnly')
})
