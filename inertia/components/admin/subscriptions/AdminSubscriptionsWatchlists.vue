<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { computed } from 'vue'
import AdminStripeLinks from '~/components/admin/subscriptions/AdminStripeLinks.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminSubscriptionRow, AdminSubscriptionsWatchlists } from '#shared/types/admin'

/**
 * Listes de vigilance de l'écran Abonnements (#1155) : périodes offertes qui
 * finissent, impayés, checkouts jamais payés. Chacune est bornée : la liste
 * complète passe par les filtres.
 */
const props = defineProps<{
  watchlists: AdminSubscriptionsWatchlists
  freePeriodWatchDays: number
}>()

const { t } = useT()
const { formatDate } = useDateFormat()

interface Watchlist {
  key: keyof AdminSubscriptionsWatchlists
  title: string
  empty: string
  rows: AdminSubscriptionRow[]
  /** Date mise en avant sur chaque ligne. */
  date: (row: AdminSubscriptionRow) => string
}

const lists = computed<Watchlist[]>(() => [
  {
    key: 'freePeriodsEnding',
    title: t('admin.subscriptions.watchlists.freePeriods.title', {
      days: String(props.freePeriodWatchDays),
    }),
    empty: t('admin.subscriptions.watchlists.freePeriods.empty'),
    rows: props.watchlists.freePeriodsEnding,
    date: (row) =>
      t('admin.subscriptions.watchlists.freePeriods.endsAt', {
        date: formatDate(row.freePeriodEndsAt ?? row.currentPeriodEnd),
      }),
  },
  {
    key: 'pastDue',
    title: t('admin.subscriptions.watchlists.pastDue.title'),
    empty: t('admin.subscriptions.watchlists.pastDue.empty'),
    rows: props.watchlists.pastDue,
    date: (row) =>
      t('admin.subscriptions.watchlists.pastDue.periodEnd', {
        date: formatDate(row.currentPeriodEnd),
      }),
  },
  {
    key: 'incomplete',
    title: t('admin.subscriptions.watchlists.incomplete.title'),
    empty: t('admin.subscriptions.watchlists.incomplete.empty'),
    rows: props.watchlists.incomplete,
    date: (row) =>
      t('admin.subscriptions.watchlists.incomplete.createdAt', { date: formatDate(row.createdAt) }),
  },
])
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-3">
    <BaseCard v-for="list in lists" :key="list.key" :data-testid="`admin-watchlist-${list.key}`">
      <template #header>
        <h2 class="font-semibold text-fg">{{ list.title }}</h2>
      </template>
      <p v-if="list.rows.length === 0" class="text-sm text-fg-muted">{{ list.empty }}</p>
      <ul v-else class="divide-y divide-border">
        <li v-for="row in list.rows" :key="row.id" class="space-y-1 py-2 first:pt-0 last:pb-0">
          <Link
            route="admin.organizations.show"
            :params="{ id: row.organizationId }"
            class="font-medium text-brand hover:underline"
          >
            {{ row.organizationName }}
          </Link>
          <p class="text-sm text-fg-muted">{{ list.date(row) }}</p>
          <div v-if="list.key === 'freePeriodsEnding'" class="flex flex-wrap gap-1">
            <BaseBadge
              :variant="row.hasPaymentMethod ? 'success' : 'warning'"
              data-testid="admin-watchlist-payment-method"
            >
              {{
                row.hasPaymentMethod
                  ? t('admin.subscriptions.paymentMethod.present')
                  : t('admin.subscriptions.paymentMethod.missing')
              }}
            </BaseBadge>
            <BaseBadge
              :variant="row.freePeriodReminded ? 'neutral' : 'info'"
              data-testid="admin-watchlist-reminder"
            >
              {{
                row.freePeriodReminded
                  ? t('admin.subscriptions.watchlists.freePeriods.reminded')
                  : t('admin.subscriptions.watchlists.freePeriods.notReminded')
              }}
            </BaseBadge>
          </div>
          <AdminStripeLinks
            :subscription-url="row.stripeSubscriptionUrl"
            :customer-url="row.stripeCustomerUrl"
          />
        </li>
      </ul>
    </BaseCard>
  </div>
</template>
