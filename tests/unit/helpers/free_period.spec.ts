import { test } from '@japa/runner'
import { freePeriodEnd, type FreePeriodSource } from '#shared/helpers/free_period'

/** Période offerte (#1144) : coupon à 100 % `repeating`, abonnement actif, fin future. */
const NOW = new Date('2030-01-01T00:00:00.000Z')
const free: FreePeriodSource = {
  status: 'active',
  discountPercentOff: 100,
  discountDuration: 'repeating',
  discountEnd: '2030-01-05T00:00:00.000Z',
}

test.group('freePeriodEnd', () => {
  test('a running 100 % repeating discount ends at its discount end', ({ assert }) => {
    assert.equal(freePeriodEnd(free, NOW), '2030-01-05T00:00:00.000Z')
    assert.equal(freePeriodEnd({ ...free, status: 'trialing' }, NOW), free.discountEnd)
  })

  test('not a free period: partial, forever, once, past end, past_due', ({ assert }) => {
    assert.isNull(freePeriodEnd({ ...free, discountPercentOff: 50 }, NOW))
    assert.isNull(freePeriodEnd({ ...free, discountPercentOff: null }, NOW))
    assert.isNull(freePeriodEnd({ ...free, discountDuration: 'forever', discountEnd: null }, NOW))
    assert.isNull(freePeriodEnd({ ...free, discountDuration: 'once' }, NOW))
    assert.isNull(freePeriodEnd({ ...free, discountEnd: '2029-12-31T00:00:00.000Z' }, NOW))
    assert.isNull(freePeriodEnd({ ...free, status: 'past_due' }, NOW))
    assert.isNull(freePeriodEnd({ ...free, status: 'canceled' }, NOW))
  })
})
