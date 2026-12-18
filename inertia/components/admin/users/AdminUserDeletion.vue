<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseModal from '~/components/base/BaseModal.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { ACCOUNT_DELETION_GRACE_DAYS } from '#shared/constants/account_deletion'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import type { AdminUserDetail } from '#shared/types/admin'

/**
 * Suppression d'un compte depuis la fiche `/admin/users/:id` (#1139) : même
 * parcours que le libre-service (rétractation, puis anonymisation par le job).
 * La demande se confirme en ressaisissant l'e-mail du compte ; l'annulation,
 * par une simple confirmation. Les garde-fous sont rejoués côté serveur :
 * l'écran ne fait que griser et expliquer.
 */
const props = defineProps<{
  user: AdminUserDetail
}>()

const { t } = useT()
const { formatDate } = useDateFormat()

const days = String(ACCOUNT_DELETION_GRACE_DAYS)
const url = computed(() => `${ADMIN_USERS_PATH}/${props.user.id}/deletion`)
const blocked = computed(() => props.user.deletionBlockedBy.length > 0)
const requestDisabled = computed(() => props.user.isPlatformAdmin || blocked.value)

const requestOpen = ref(false)
const cancelOpen = ref(false)
const confirmEmail = ref('')
const processing = ref(false)

const emailMatches = computed(
  () => confirmEmail.value.trim().toLowerCase() === props.user.email.toLowerCase()
)

function openRequest() {
  confirmEmail.value = ''
  requestOpen.value = true
}

function submitRequest() {
  if (!emailMatches.value || processing.value) return
  router.post(
    url.value,
    { confirmEmail: confirmEmail.value },
    {
      preserveScroll: true,
      onStart: () => (processing.value = true),
      onFinish: () => {
        processing.value = false
        requestOpen.value = false
      },
    }
  )
}

function submitCancel() {
  router.delete(url.value, { preserveScroll: true })
}
</script>

<template>
  <BaseCard data-testid="admin-user-deletion">
    <template #header>
      <h2 class="font-semibold text-danger">{{ t('admin.users.deletion.title') }}</h2>
    </template>
    <p class="text-sm text-fg-muted">{{ t('admin.users.deletion.intro', { days }) }}</p>

    <div v-if="user.deletionScheduledFor" class="mt-4 space-y-2">
      <p class="text-sm text-fg" data-testid="admin-user-deletion-pending">
        {{ t('admin.users.deletion.pending', { date: formatDate(user.deletionScheduledFor) }) }}
      </p>
      <BaseButton
        variant="secondary"
        size="sm"
        type="button"
        data-testid="admin-user-deletion-cancel"
        @click="cancelOpen = true"
      >
        {{ t('admin.users.deletion.cancel.label') }}
      </BaseButton>
    </div>

    <div v-else class="mt-4 space-y-2">
      <BaseAlert v-if="blocked" variant="warning" data-testid="admin-user-deletion-blocked">
        {{
          t('admin.users.deletion.blocked', { organizations: user.deletionBlockedBy.join(', ') })
        }}
      </BaseAlert>
      <BaseButton
        variant="danger"
        size="sm"
        type="button"
        :disabled="requestDisabled"
        data-testid="admin-user-deletion-request"
        @click="openRequest"
      >
        {{ t('admin.users.deletion.request.label') }}
      </BaseButton>
      <p v-if="user.isPlatformAdmin" class="text-xs text-fg-subtle">
        {{ t('admin.users.deletion.platformAdminHint') }}
      </p>
    </div>

    <BaseModal
      v-model:open="requestOpen"
      :title="t('admin.users.deletion.request.title')"
      size="md"
    >
      <form
        class="space-y-4"
        data-testid="admin-user-deletion-form"
        @submit.prevent="submitRequest"
      >
        <p class="text-sm text-fg-muted">
          {{ t('admin.users.deletion.request.message', { days, email: user.email }) }}
        </p>
        <BaseInput
          id="admin-user-deletion-email"
          v-model="confirmEmail"
          name="confirmEmail"
          type="email"
          autocomplete="off"
          :label="t('admin.users.deletion.request.emailLabel')"
          data-testid="admin-user-deletion-email"
        />
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <BaseButton variant="secondary" size="sm" type="button" @click="requestOpen = false">
            {{ t('common.cancel') }}
          </BaseButton>
          <BaseButton
            variant="danger"
            size="sm"
            type="button"
            :disabled="!emailMatches || processing"
            data-testid="admin-user-deletion-confirm"
            @click="submitRequest"
          >
            {{ t('admin.users.deletion.request.confirm') }}
          </BaseButton>
        </div>
      </template>
    </BaseModal>

    <BaseConfirmModal
      v-model:open="cancelOpen"
      :title="t('admin.users.deletion.cancel.title')"
      :message="t('admin.users.deletion.cancel.message')"
      :confirm-label="t('admin.users.deletion.cancel.confirm')"
      @confirm="submitCancel"
    />
  </BaseCard>
</template>
