import { test } from '@japa/runner'
import { estimateMonthlyRevenueCents } from '#shared/helpers/subscription_mrr'
import type { MrrSubscriptionInput } from '#shared/types/admin'

/**
 * MRR estimé d'après le barème (#1155). Barème : Pro 20 €/mois ou 192 €/an,
 * Entreprise 99 €/mois, modules 15 €/mois ou 144 €/an, bateau
 * supplémentaire 4 €/mois ou 36 €/an.
 */
const NOW = new Date('2026-12-19T12:00:00Z')

function sub(overrides: Partial<MrrSubscriptionInput> = {}): MrrSubscriptionInput {
  return {
    status: 'active',
    planTier: 'pro',
    billingInterval: 'month',
    discountPercentOff: null,
    discountAmountOffCents: null,
    discountEnd: null,
    items: [],
    ...overrides,
  }
}

test.group('estimateMonthlyRevenueCents (#1155)', () => {
  test('mensuel : le prix du plan', ({ assert }) => {
    assert.equal(estimateMonthlyRevenueCents(sub(), NOW), 2000)
    assert.equal(estimateMonthlyRevenueCents(sub({ planTier: 'enterprise' }), NOW), 9900)
  })

  test('annuel : un douzième du total annuel', ({ assert }) => {
    assert.equal(estimateMonthlyRevenueCents(sub({ billingInterval: 'year' }), NOW), 1600)
    // 950 / 12 = 79,166… → arrondi au centime.
    assert.equal(
      estimateMonthlyRevenueCents(sub({ planTier: 'enterprise', billingInterval: 'year' }), NOW),
      7917
    )
  })

  test('modules et add-on avec leur quantité', ({ assert }) => {
    const items: MrrSubscriptionInput['items'] = [
      { key: 'charter', quantity: 1 },
      { key: 'extra_boats', quantity: 3 },
    ]
    assert.equal(estimateMonthlyRevenueCents(sub({ items }), NOW), 2000 + 1500 + 3 * 400)
    assert.equal(
      estimateMonthlyRevenueCents(sub({ billingInterval: 'year', items }), NOW),
      1600 + 1200 + 3 * 300
    )
  })

  test('remise en pourcentage sur le total', ({ assert }) => {
    const items: MrrSubscriptionInput['items'] = [{ key: 'crm_invoicing', quantity: 1 }]
    assert.equal(estimateMonthlyRevenueCents(sub({ items, discountPercentOff: 20 }), NOW), 2800)
  })

  test('remise en montant : ramenée au mois pour un annuel, jamais sous zéro', ({ assert }) => {
    assert.equal(estimateMonthlyRevenueCents(sub({ discountAmountOffCents: 500 }), NOW), 1500)
    assert.equal(
      estimateMonthlyRevenueCents(
        sub({ billingInterval: 'year', discountAmountOffCents: 1200 }),
        NOW
      ),
      1500
    )
    assert.equal(estimateMonthlyRevenueCents(sub({ discountAmountOffCents: 5000 }), NOW), 0)
  })

  test('période offerte : 100 % vaut zéro', ({ assert }) => {
    assert.equal(
      estimateMonthlyRevenueCents(
        sub({ discountPercentOff: 100, discountEnd: '2027-02-01T00:00:00Z' }),
        NOW
      ),
      0
    )
  })

  test('une remise terminée ne compte plus', ({ assert }) => {
    assert.equal(
      estimateMonthlyRevenueCents(
        sub({ discountPercentOff: 100, discountEnd: '2026-12-01T00:00:00Z' }),
        NOW
      ),
      2000
    )
  })

  test('past_due compte, les autres statuts non', ({ assert }) => {
    assert.equal(estimateMonthlyRevenueCents(sub({ status: 'past_due' }), NOW), 2000)
    for (const status of [
      'trialing',
      'canceled',
      'incomplete',
      'incomplete_expired',
      'unpaid',
      'paused',
    ] as const) {
      assert.equal(estimateMonthlyRevenueCents(sub({ status }), NOW), 0, status)
    }
  })

  test('starter : zéro', ({ assert }) => {
    assert.equal(estimateMonthlyRevenueCents(sub({ planTier: 'starter' }), NOW), 0)
  })
})
