<script setup lang="ts">
import { useT } from '~/composables/use_t'

/**
 * Liens vers l'abonnement et le client dans le dashboard Stripe (#1155). Une
 * ancre brute en nouvel onglet : c'est un site externe, et `<Link>` ignore
 * `target`.
 */
defineProps<{
  subscriptionUrl: string
  customerUrl: string | null
}>()

const { t } = useT()
</script>

<template>
  <span class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
    <!-- eslint-disable vue/no-restricted-v-bind -- dashboard Stripe : site externe, en nouvel onglet -->
    <a
      :href="subscriptionUrl"
      target="_blank"
      rel="noopener"
      class="font-medium text-brand hover:underline"
      data-testid="admin-stripe-subscription-link"
    >
      {{ t('admin.subscriptions.stripe.subscription') }}
    </a>
    <a
      v-if="customerUrl"
      :href="customerUrl"
      target="_blank"
      rel="noopener"
      class="font-medium text-brand hover:underline"
      data-testid="admin-stripe-customer-link"
    >
      {{ t('admin.subscriptions.stripe.customer') }}
    </a>
    <!-- eslint-enable vue/no-restricted-v-bind -->
  </span>
</template>
