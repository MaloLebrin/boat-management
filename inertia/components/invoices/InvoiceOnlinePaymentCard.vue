<script setup lang="ts">
import { computed, ref } from 'vue'
import { router } from '@inertiajs/vue3'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseCopyField from '~/components/base/BaseCopyField.vue'
import { useT } from '~/composables/use_t'
import { isInvoicePayableOnline } from '#shared/helpers/invoice_lifecycle'
import type { InvoiceDetail } from '#shared/types/invoice'

/**
 * Lien de paiement en ligne d'une facture (#876). Posé à l'envoi par e-mail ;
 * une facture envoyée avant la connexion du compte Stripe l'obtient ici. Le
 * lien se copie pour être transmis au client par un autre canal.
 *
 * En lecture seule (module résilié, #1211), un lien existant reste affiché et
 * copiable ; on ne propose plus d'en créer un, la route étant gardée par le
 * module.
 */
const props = defineProps<{
  invoice: InvoiceDetail
  canAcceptOnlinePayments: boolean
  readOnly?: boolean
}>()

const { t } = useT()

const busy = ref(false)

const visible = computed(
  () =>
    isInvoicePayableOnline(props.invoice) &&
    (props.invoice.onlinePaymentUrl !== null || (props.canAcceptOnlinePayments && !props.readOnly))
)

function createLink() {
  router.post(
    `/invoices/${props.invoice.id}/payment-link`,
    {},
    {
      preserveScroll: true,
      onStart: () => (busy.value = true),
      onFinish: () => (busy.value = false),
    }
  )
}
</script>

<template>
  <BaseCard v-if="visible" data-testid="invoice-online-payment">
    <p class="mb-1 text-sm font-semibold text-fg">{{ t('invoices.onlinePayment.title') }}</p>

    <template v-if="invoice.onlinePaymentUrl">
      <p class="mb-3 text-sm text-fg-muted">{{ t('invoices.onlinePayment.linkHint') }}</p>
      <BaseCopyField
        :model-value="invoice.onlinePaymentUrl"
        :aria-label="t('invoices.onlinePayment.linkLabel')"
        data-testid="invoice-online-payment-url"
      />
    </template>
    <template v-else>
      <p class="mb-3 text-sm text-fg-muted">{{ t('invoices.onlinePayment.noLinkHint') }}</p>
      <BaseButton variant="primary" size="sm" :disabled="busy" @click="createLink">
        {{ t('invoices.onlinePayment.createLink') }}
      </BaseButton>
    </template>
  </BaseCard>
</template>
