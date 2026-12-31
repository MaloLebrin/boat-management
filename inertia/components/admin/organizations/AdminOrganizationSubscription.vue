<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import {
  ADMIN_OFFER_DURATIONS,
  ADMIN_OFFER_FOREVER,
  ADMIN_ORGANIZATIONS_PATH,
} from '#shared/constants/admin'
import { subscriptionState } from '#shared/helpers/subscription_state'
import type { AdminOrganizationDetail, PaidPlanTier } from '#shared/types/admin'

/**
 * Abonnement d'une organisation depuis sa fiche : l'offrir si elle n'en a pas,
 * sinon changer son plan ou offrir des mois. Tout passe par Stripe ; les
 * garde-fous sont rejoués côté serveur, l'écran ne propose que le possible.
 */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()

const subscription = computed(() => props.organization.subscription)
const state = computed(() => subscriptionState(subscription.value?.status ?? null))
const locked = computed(() => props.organization.deletionRequestedAt !== null)
const url = computed(() => `${ADMIN_ORGANIZATIONS_PATH}/${props.organization.id}/subscription`)

const planOptions = computed(() =>
  (['pro', 'enterprise'] as const).map((value) => ({ value, label: planName(value) }))
)

/** Une remise de quelques mois n'a pas de sens sur une facturation annuelle. */
const annual = computed(() => subscription.value?.billingInterval === 'year')
const durationOptions = computed(() =>
  ADMIN_OFFER_DURATIONS.filter(
    (value) => state.value !== 'live' || !annual.value || value === ADMIN_OFFER_FOREVER
  ).map((value) => ({ value, label: durationLabel(value) }))
)

/** Pourquoi des mois offerts seraient refusés, ou `null`. */
const freePeriodBlocker = computed(() => {
  if (subscription.value?.status === 'past_due') return 'blockedPastDue'
  if (subscription.value?.cancelAtPeriodEnd) return 'blockedCanceling'
  return null
})

const targetPlan = computed<PaidPlanTier>(() =>
  subscription.value?.planTier === 'enterprise' ? 'pro' : 'enterprise'
)

const offerForm = useForm<{ planTier: PaidPlanTier; duration: string }>({
  planTier: 'pro',
  duration: '',
})
const freePeriodForm = useForm({ duration: '' })
const planForm = useForm({})

function planName(plan: string): string {
  return t(`settings.billing.planName.${plan}`)
}

function durationLabel(duration: string): string {
  if (duration === ADMIN_OFFER_FOREVER) return t('admin.organizations.subscription.forever')
  return t('admin.organizations.subscription.months', { count: duration })
}

type PendingAction = 'offer' | 'plan' | 'freePeriod'
const pending = ref<PendingAction | null>(null)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (open: boolean) => {
    if (!open) pending.value = null
  },
})

const confirmMessage = computed(() => {
  if (pending.value === 'offer') {
    return t('admin.organizations.subscription.offerMessage', {
      plan: planName(offerForm.planTier),
      duration: durationLabel(offerForm.duration),
    })
  }
  if (pending.value === 'plan') {
    return t('admin.organizations.subscription.planMessage', { plan: planName(targetPlan.value) })
  }
  if (pending.value === 'freePeriod') {
    return t('admin.organizations.subscription.freePeriodMessage', {
      duration: durationLabel(freePeriodForm.duration),
    })
  }
  return ''
})

function onConfirm() {
  if (pending.value === 'offer') {
    offerForm.post(url.value, { preserveScroll: true, onSuccess: () => offerForm.reset() })
  } else if (pending.value === 'plan') {
    planForm
      .transform(() => ({ planTier: targetPlan.value }))
      .put(`${url.value}/plan`, { preserveScroll: true })
  } else if (pending.value === 'freePeriod') {
    freePeriodForm.post(`${url.value}/free-period`, {
      preserveScroll: true,
      onSuccess: () => freePeriodForm.reset(),
    })
  }
}
</script>

<template>
  <BaseCard data-testid="admin-organization-subscription">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.subscription.title') }}</h2>
    </template>

    <p v-if="locked" class="text-sm text-fg-subtle">
      {{ t('admin.organizations.management.pendingDeletion') }}
    </p>
    <p v-else-if="state === 'unsettled'" class="text-sm text-fg-subtle">
      {{ t('admin.organizations.subscription.unsettled') }}
    </p>

    <form
      v-else-if="state === 'none'"
      class="grid gap-3 sm:grid-cols-2"
      data-testid="admin-subscription-offer"
      @submit.prevent="pending = 'offer'"
    >
      <p class="text-sm text-fg-muted sm:col-span-2">
        {{ t('admin.organizations.subscription.offerHint') }}
      </p>
      <BaseSelect
        v-model="offerForm.planTier"
        :label="t('admin.organizations.columns.plan')"
        name="planTier"
        :options="planOptions"
        required
        :error="offerForm.errors.planTier"
        data-testid="admin-subscription-offer-plan"
      />
      <BaseSelect
        v-model="offerForm.duration"
        :label="t('admin.organizations.subscription.duration')"
        name="duration"
        :options="durationOptions"
        :placeholder="t('admin.organizations.subscription.durationPlaceholder')"
        required
        :error="offerForm.errors.duration"
        data-testid="admin-subscription-offer-duration"
      />
      <div class="sm:col-span-2">
        <BaseButton
          type="submit"
          variant="primary"
          size="sm"
          :disabled="offerForm.processing || offerForm.duration === ''"
          data-testid="admin-subscription-offer-submit"
        >
          {{ t('admin.organizations.subscription.offerSubmit') }}
        </BaseButton>
      </div>
    </form>

    <div v-else class="space-y-5">
      <div class="space-y-2">
        <p class="text-sm text-fg-muted">{{ t('admin.organizations.subscription.planHint') }}</p>
        <BaseButton
          type="button"
          variant="secondary"
          size="sm"
          :disabled="planForm.processing"
          data-testid="admin-subscription-plan-submit"
          @click="pending = 'plan'"
        >
          {{ t('admin.organizations.subscription.planSubmit', { plan: planName(targetPlan) }) }}
        </BaseButton>
      </div>

      <p v-if="freePeriodBlocker" class="text-sm text-fg-subtle">
        {{ t(`admin.organizations.subscription.${freePeriodBlocker}`) }}
      </p>
      <form
        v-else
        class="space-y-3"
        data-testid="admin-subscription-free-period"
        @submit.prevent="pending = 'freePeriod'"
      >
        <BaseSelect
          v-model="freePeriodForm.duration"
          :label="t('admin.organizations.subscription.freePeriod')"
          :hint="
            t(
              `admin.organizations.subscription.${annual ? 'freePeriodAnnualHint' : 'freePeriodHint'}`
            )
          "
          name="freePeriodDuration"
          :options="durationOptions"
          :placeholder="t('admin.organizations.subscription.durationPlaceholder')"
          required
          :error="freePeriodForm.errors.duration"
          data-testid="admin-subscription-free-period-duration"
        />
        <BaseButton
          type="submit"
          variant="primary"
          size="sm"
          :disabled="freePeriodForm.processing || freePeriodForm.duration === ''"
          data-testid="admin-subscription-free-period-submit"
        >
          {{ t('admin.organizations.subscription.freePeriodSubmit') }}
        </BaseButton>
      </form>
    </div>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="pending ? t(`admin.organizations.subscription.${pending}Title`) : ''"
      :message="confirmMessage"
      :confirm-label="pending ? t(`admin.organizations.subscription.${pending}Confirm`) : ''"
      @confirm="onConfirm"
    />
  </BaseCard>
</template>
