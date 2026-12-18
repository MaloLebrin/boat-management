import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, seedActiveSubscription } from '#tests/functional/helpers'
import type Subscription from '#models/subscription'
import type { ApiClient } from '@japa/api-client'

/**
 * Bandeau de période offerte (#1144) : la page Facturation reçoit la fin de la
 * période offerte en cours et l'état « carte ». Le bandeau s'affiche quand la
 * première est posée et la seconde fausse ; `past_due` garde son affichage.
 */
async function billingPageWith(client: ApiClient, overrides: Partial<Subscription>) {
  const admin = await createAdminUser('pro')
  await seedActiveSubscription(admin.organizationId!, {
    discountCouponId: 'coupon_free',
    discountPercentOff: 100,
    discountDuration: 'repeating',
    discountDurationInMonths: 3,
    discountEnd: DateTime.fromISO('2031-04-01T00:00:00.000Z', { zone: 'utc' }),
    hasPaymentMethod: false,
    ...overrides,
  })
  return client.get('/settings/billing').loginAs(admin).withInertia()
}

test.group('Billing page — free period banner props (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('a running free period without card exposes its end date', async ({ client, assert }) => {
    const response = await billingPageWith(client, {})

    response.assertStatus(200)
    const subscription = response.inertiaProps.subscription as {
      freePeriodEndsAt: string | null
      hasPaymentMethod: boolean
    }
    assert.isFalse(subscription.hasPaymentMethod)
    assert.equal(Date.parse(subscription.freePeriodEndsAt!), Date.UTC(2031, 3, 1))
  })

  test('a card on file is exposed, so the banner hides', async ({ client }) => {
    const response = await billingPageWith(client, { hasPaymentMethod: true })

    response.assertInertiaPropsContains({ subscription: { hasPaymentMethod: true } })
  })

  test('past_due keeps its own display: no free period', async ({ client }) => {
    const response = await billingPageWith(client, { status: 'past_due' })

    response.assertInertiaPropsContains({ subscription: { freePeriodEndsAt: null } })
  })

  test('a partial discount is not a free period', async ({ client }) => {
    const response = await billingPageWith(client, { discountPercentOff: 50 })

    response.assertInertiaPropsContains({ subscription: { freePeriodEndsAt: null } })
  })
})
