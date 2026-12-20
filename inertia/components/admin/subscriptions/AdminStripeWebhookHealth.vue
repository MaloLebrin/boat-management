<script setup lang="ts">
import { computed } from 'vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminStripeWebhookHealth } from '#shared/types/admin'

/**
 * Santé du webhook Stripe (#1155) : sans lui, tout l'écran est périmé. Muet
 * depuis trop longtemps, il passe en avertissement.
 */
const props = defineProps<{
  webhook: AdminStripeWebhookHealth
  staleHours: number
  windowDays: number
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()

const lastEvent = computed(() =>
  props.webhook.lastEventAt
    ? t('admin.subscriptions.webhook.lastEvent', {
        date: formatDateTime(props.webhook.lastEventAt),
      })
    : t('admin.subscriptions.webhook.never')
)
</script>

<template>
  <BaseAlert
    :variant="webhook.stale ? 'warning' : 'info'"
    :title="
      webhook.stale
        ? t('admin.subscriptions.webhook.staleTitle', { hours: String(staleHours) })
        : t('admin.subscriptions.webhook.title')
    "
    data-testid="admin-stripe-webhook"
    :data-stale="webhook.stale ? 'true' : 'false'"
  >
    <p>{{ lastEvent }}</p>
    <p v-if="webhook.stale" class="mt-1">{{ t('admin.subscriptions.webhook.staleHint') }}</p>
    <details v-if="webhook.eventsByType.length > 0" class="mt-2">
      <summary class="cursor-pointer text-sm font-medium">
        {{ t('admin.subscriptions.webhook.byType', { days: String(windowDays) }) }}
      </summary>
      <ul class="mt-2 space-y-1 text-sm" data-testid="admin-stripe-webhook-types">
        <li v-for="event in webhook.eventsByType" :key="event.type" class="flex gap-2">
          <code class="font-mono text-xs">{{ event.type }}</code>
          <span class="tabular-nums">{{ formatNumber(event.count) }}</span>
        </li>
      </ul>
    </details>
  </BaseAlert>
</template>
