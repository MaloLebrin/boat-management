<script setup lang="ts">
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useT } from '~/composables/use_t'
import type { SubscriptionStatus } from '#shared/types/billing'

/** Statut Stripe d'un abonnement, coloré selon ce qu'il demande (#1155). */
const props = defineProps<{
  status: SubscriptionStatus
}>()

const { t } = useT()

const VARIANTS: Record<SubscriptionStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> =
  {
    active: 'success',
    trialing: 'info',
    past_due: 'danger',
    unpaid: 'danger',
    incomplete: 'warning',
    paused: 'warning',
    canceled: 'neutral',
    incomplete_expired: 'neutral',
  }

const variant = computed(() => VARIANTS[props.status])
</script>

<template>
  <BaseBadge :variant="variant" :data-testid="`admin-subscription-status-${status}`">
    {{ t(`settings.billing.subscription.status.${status}`) }}
  </BaseBadge>
</template>
