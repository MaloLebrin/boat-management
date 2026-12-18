<script setup lang="ts">
import { router, useForm } from '@inertiajs/vue3'
import { computed, onMounted, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { toDateInputValue, todayDateInputValue } from '~/utils/local_datetime'
import {
  ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS,
  ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS,
  ADMIN_ORGANIZATIONS_PATH,
} from '#shared/constants/admin'
import type { AdminOrganizationDetail } from '#shared/types/admin'

/**
 * Surcharge temporaire du quota IA, fiche `/admin/organizations/:id` (#1140) :
 * un plafond mensuel qui remplace celui du plan jusqu'à une date obligatoire.
 * Pas d'« illimité ». Les règles (au-dessus du plan, fenêtre de
 * `ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS` jours) sont rejouées côté serveur.
 */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatNumber } = useNumberFormat()

const quota = computed(() => props.organization.aiQuota)
const url = computed(() => `${ADMIN_ORGANIZATIONS_PATH}/${props.organization.id}/ai-quota-override`)
const locked = computed(() => props.organization.deletionRequestedAt !== null)

const form = useForm({ tokensPerMonth: '', expiresOn: '' })

// Bornes du sélecteur de date : lues dans le navigateur après hydratation,
// pour que le premier rendu client égale le HTML du serveur.
const minDate = ref<string | undefined>(undefined)
const maxDate = ref<string | undefined>(undefined)
onMounted(() => {
  minDate.value = todayDateInputValue()
  const latest = new Date()
  latest.setDate(latest.getDate() + ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS)
  maxDate.value = toDateInputValue(latest)
})

type PendingAction = 'set' | 'remove'
const pending = ref<PendingAction | null>(null)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (open: boolean) => {
    if (!open) pending.value = null
  },
})

const confirmMessage = computed(() => {
  if (pending.value === 'remove') return t('admin.organizations.aiQuota.removeMessage')
  if (pending.value === 'set') {
    return t('admin.organizations.aiQuota.setMessage', {
      tokens: formatNumber(Number(form.tokensPerMonth)),
      date: form.expiresOn ? formatDate(form.expiresOn) : '',
    })
  }
  return ''
})

function onConfirm() {
  if (pending.value === 'remove') {
    router.delete(url.value, { preserveScroll: true })
    return
  }
  form
    .transform((data) => ({ ...data, tokensPerMonth: Number(data.tokensPerMonth) }))
    .put(url.value, { preserveScroll: true, onSuccess: () => form.reset() })
}
</script>

<template>
  <BaseCard data-testid="admin-organization-ai-quota">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.aiQuota.title') }}</h2>
    </template>
    <dl class="divide-y divide-border text-sm">
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ t('admin.organizations.aiQuota.planLimit') }}</dt>
        <dd class="font-medium text-fg tabular-nums">
          {{
            quota.planLimit === null
              ? t('admin.organizations.aiQuota.noPlanLimit')
              : formatNumber(quota.planLimit)
          }}
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2" data-testid="admin-ai-quota-override">
        <dt class="text-fg-muted">{{ t('admin.organizations.aiQuota.override') }}</dt>
        <dd class="text-right font-medium text-fg">
          <template v-if="quota.override">
            {{
              t('admin.organizations.aiQuota.overrideValue', {
                tokens: formatNumber(quota.override.tokensPerMonth),
                date: formatDate(quota.override.expiresAt),
              })
            }}
          </template>
          <template v-else>{{ t('admin.organizations.show.none') }}</template>
        </dd>
      </div>
    </dl>

    <p v-if="quota.planLimit === null" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.organizations.aiQuota.notApplicable') }}
    </p>
    <p v-else-if="locked" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.organizations.management.pendingDeletion') }}
    </p>
    <template v-else>
      <form class="mt-4 grid gap-3 sm:grid-cols-2" @submit.prevent="pending = 'set'">
        <BaseInput
          v-model="form.tokensPerMonth"
          :label="t('admin.organizations.aiQuota.tokensPerMonth')"
          name="tokensPerMonth"
          type="number"
          :min="quota.planLimit + 1"
          :max="ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS"
          step="1"
          required
          :error="form.errors.tokensPerMonth"
          data-testid="admin-ai-quota-tokens"
        />
        <BaseInput
          v-model="form.expiresOn"
          :label="t('admin.organizations.aiQuota.expiresOn')"
          :hint="
            t('admin.organizations.aiQuota.expiresOnHint', {
              days: String(ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS),
            })
          "
          name="expiresOn"
          type="date"
          :min="minDate"
          :max="maxDate"
          required
          :error="form.errors.expiresOn"
          data-testid="admin-ai-quota-expires"
        />
        <div class="flex flex-wrap gap-2 sm:col-span-2">
          <BaseButton
            type="submit"
            variant="primary"
            size="sm"
            :disabled="form.processing"
            data-testid="admin-ai-quota-submit"
          >
            {{ t('admin.organizations.aiQuota.submit') }}
          </BaseButton>
          <BaseButton
            v-if="quota.override"
            type="button"
            variant="secondary"
            size="sm"
            data-testid="admin-ai-quota-remove"
            @click="pending = 'remove'"
          >
            {{ t('admin.organizations.aiQuota.remove') }}
          </BaseButton>
        </div>
      </form>
    </template>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="pending ? t(`admin.organizations.aiQuota.${pending}Title`) : ''"
      :message="confirmMessage"
      :confirm-label="pending ? t(`admin.organizations.aiQuota.${pending}Confirm`) : ''"
      @confirm="onConfirm"
    />
  </BaseCard>
</template>
