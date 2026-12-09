import { test } from '@japa/runner'
import {
  MODULE_FLAGS,
  MODULE_PRICES,
  PLAN_LIMITS,
  PLAN_MODULES,
  isPlanModule,
} from '#shared/types/plan'

test.group('Plan modules taxonomy', () => {
  test('every module has a price and a flags entry', ({ assert }) => {
    for (const module of PLAN_MODULES) {
      assert.property(MODULE_PRICES, module)
      assert.property(MODULE_FLAGS, module)
      assert.isAbove(MODULE_PRICES[module].monthly, 0)
      assert.isAbove(MODULE_PRICES[module].annualMonthly, 0)
    }
  })

  test('modules only grant capabilities, never revoke or alter quotas', ({ assert }) => {
    for (const module of PLAN_MODULES) {
      for (const [flag, value] of Object.entries(MODULE_FLAGS[module])) {
        assert.isTrue(value, `${module}.${flag} must be a granting boolean flag`)
      }
    }
  })

  test('enterprise already includes every flag granted by a module', ({ assert }) => {
    const enterprise = PLAN_LIMITS.enterprise as unknown as Record<string, unknown>
    for (const module of PLAN_MODULES) {
      for (const flag of Object.keys(MODULE_FLAGS[module])) {
        assert.isTrue(
          enterprise[flag] === true,
          `enterprise must include ${flag} (granted by ${module})`
        )
      }
    }
  })

  test('isPlanModule narrows valid values only', ({ assert }) => {
    assert.isTrue(isPlanModule('charter'))
    assert.isTrue(isPlanModule('crm_invoicing'))
    assert.isFalse(isPlanModule('marina'))
    assert.isFalse(isPlanModule(''))
  })
})

test.group('Plan flag canConnectInstruments (#988)', () => {
  test('starter non, pro et entreprise oui', ({ assert }) => {
    assert.isFalse(PLAN_LIMITS.starter.canConnectInstruments)
    assert.isTrue(PLAN_LIMITS.pro.canConnectInstruments)
    assert.isTrue(PLAN_LIMITS.enterprise.canConnectInstruments)
  })
})

test.group('Plan flag canUseApi (#873)', () => {
  test('API publique : Entreprise seul, aucun module ne l’accorde', ({ assert }) => {
    assert.isFalse(PLAN_LIMITS.starter.canUseApi)
    assert.isFalse(PLAN_LIMITS.pro.canUseApi)
    assert.isTrue(PLAN_LIMITS.enterprise.canUseApi)
    for (const flags of Object.values(MODULE_FLAGS)) {
      assert.notProperty(flags, 'canUseApi')
    }
  })
})

test.group('Plan flag canUseSso (#874)', () => {
  test('Entreprise seulement', ({ assert }) => {
    assert.isFalse(PLAN_LIMITS.starter.canUseSso)
    assert.isFalse(PLAN_LIMITS.pro.canUseSso)
    assert.isTrue(PLAN_LIMITS.enterprise.canUseSso)
  })
})
