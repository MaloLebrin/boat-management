<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import AdminStripeLinks from '~/components/admin/subscriptions/AdminStripeLinks.vue'
import AdminSubscriptionStatusBadge from '~/components/admin/subscriptions/AdminSubscriptionStatusBadge.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminSubscriptionDiscount, AdminSubscriptionRow } from '#shared/types/admin'

/** Tableau de la liste `/admin/subscriptions` (#1155). */
defineProps<{
  subscriptions: AdminSubscriptionRow[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatNumber, formatCurrency } = useNumberFormat()

function discountAmount(discount: AdminSubscriptionDiscount): string {
  if (discount.percentOff !== null) {
    return formatNumber(discount.percentOff / 100, { style: 'percent', maximumFractionDigits: 2 })
  }
  return formatCurrency((discount.amountOffCents ?? 0) / 100, {
    currency: (discount.currency ?? 'eur').toUpperCase(),
  })
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-subscriptions-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.organization') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.plan') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.status') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.discount') }}</th>
          <th scope="col" class="px-4 py-3">
            {{ t('admin.subscriptions.columns.paymentMethod') }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.periodEnd') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.subscriptions.columns.createdAt') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-for="subscription in subscriptions" :key="subscription.id">
          <td class="px-4 py-3">
            <Link
              route="admin.organizations.show"
              :params="{ id: subscription.organizationId }"
              class="font-medium text-brand hover:underline"
            >
              {{ subscription.organizationName }}
            </Link>
            <AdminStripeLinks
              class="mt-1"
              :subscription-url="subscription.stripeSubscriptionUrl"
              :customer-url="subscription.stripeCustomerUrl"
            />
          </td>
          <td class="px-4 py-3">
            <p class="font-medium text-fg">
              {{ t(`settings.billing.planName.${subscription.planTier}`) }}
            </p>
            <p class="text-xs text-fg-muted">
              {{ t(`admin.subscriptions.interval.${subscription.billingInterval}`) }}
            </p>
            <BaseBadge
              v-if="subscription.offCatalog"
              variant="warning"
              class="mt-1"
              data-testid="admin-subscription-off-catalog"
            >
              {{ t('admin.subscriptions.offCatalogBadge') }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3">
            <AdminSubscriptionStatusBadge :status="subscription.status" />
            <BaseBadge
              v-if="subscription.freePeriodEndsAt"
              variant="info"
              class="mt-1"
              data-testid="admin-subscription-free-period"
            >
              {{ t('admin.subscriptions.freePeriodBadge') }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            <template v-if="subscription.discount">
              <p class="text-fg">
                {{ subscription.discount.name ?? t('admin.subscriptions.discountUnnamed') }}
                · {{ discountAmount(subscription.discount) }}
              </p>
              <p v-if="subscription.discount.end" class="text-xs">
                {{
                  t('admin.subscriptions.discountUntil', {
                    date: formatDate(subscription.discount.end),
                  })
                }}
              </p>
            </template>
            <template v-else>—</template>
          </td>
          <td class="px-4 py-3">
            <BaseBadge :variant="subscription.hasPaymentMethod ? 'success' : 'warning'">
              {{
                subscription.hasPaymentMethod
                  ? t('admin.subscriptions.paymentMethod.present')
                  : t('admin.subscriptions.paymentMethod.missing')
              }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 whitespace-nowrap">
            <p class="text-fg">{{ formatDate(subscription.currentPeriodEnd) }}</p>
            <BaseBadge
              v-if="subscription.cancelAtPeriodEnd"
              variant="danger"
              class="mt-1"
              data-testid="admin-subscription-cancel-scheduled"
            >
              {{ t('admin.subscriptions.cancelScheduledBadge') }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDate(subscription.createdAt) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
