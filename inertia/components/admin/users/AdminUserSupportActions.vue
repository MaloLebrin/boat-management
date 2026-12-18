<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import { useT } from '~/composables/use_t'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import type { AdminUserDetail } from '#shared/types/admin'

/**
 * Actions de support, fiche `/admin/users/:id` (#1135). Chacune passe par une
 * confirmation ; le serveur répond par une redirection et un flash. Les
 * garde-fous (anonymisé, admin plateforme, adresse vérifiée) sont rejoués
 * côté serveur : l'écran ne fait que griser.
 */
const props = defineProps<{
  user: AdminUserDetail
}>()

const { t } = useT()

type SupportAction =
  | 'revokeAccess'
  | 'verificationEmail'
  | 'passwordReset'
  | 'suspend'
  | 'unsuspend'

interface ActionButton {
  key: SupportAction
  variant: 'secondary' | 'danger' | 'primary'
  disabled: boolean
  hint: string | null
}

const PATHS: Record<SupportAction, { method: 'post' | 'delete'; segment: string }> = {
  revokeAccess: { method: 'post', segment: 'revoke-access' },
  verificationEmail: { method: 'post', segment: 'verification-email' },
  passwordReset: { method: 'post', segment: 'password-reset' },
  suspend: { method: 'post', segment: 'suspension' },
  unsuspend: { method: 'delete', segment: 'suspension' },
}

const buttons = computed<ActionButton[]>(() => {
  const user = props.user
  const verified = user.emailVerifiedAt !== null
  return [
    { key: 'revokeAccess', variant: 'secondary', disabled: false, hint: null },
    {
      key: 'verificationEmail',
      variant: 'secondary',
      disabled: verified,
      hint: verified ? t('admin.users.support.emailVerifiedHint') : null,
    },
    { key: 'passwordReset', variant: 'secondary', disabled: false, hint: null },
    user.suspendedAt
      ? { key: 'unsuspend', variant: 'primary', disabled: false, hint: null }
      : {
          key: 'suspend',
          variant: 'danger',
          disabled: user.isPlatformAdmin,
          hint: user.isPlatformAdmin ? t('admin.users.support.platformAdminHint') : null,
        },
  ]
})

const pending = ref<SupportAction | null>(null)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (open: boolean) => {
    if (!open) pending.value = null
  },
})

function apply(action: SupportAction) {
  const { method, segment } = PATHS[action]
  const url = `${ADMIN_USERS_PATH}/${props.user.id}/${segment}`
  if (method === 'delete') router.delete(url, { preserveScroll: true })
  else router.post(url, {}, { preserveScroll: true })
}

function onConfirm() {
  if (pending.value !== null) apply(pending.value)
}
</script>

<template>
  <BaseCard data-testid="admin-user-support">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.support.title') }}</h2>
    </template>
    <p v-if="user.anonymizedAt" class="text-sm text-fg-muted">
      {{ t('admin.users.support.anonymized') }}
    </p>
    <template v-else>
      <p class="text-sm text-fg-muted">{{ t('admin.users.support.intro') }}</p>
      <ul class="mt-4 space-y-3">
        <li v-for="button in buttons" :key="button.key">
          <BaseButton
            :variant="button.variant"
            size="sm"
            type="button"
            :disabled="button.disabled"
            :data-testid="`admin-user-support-${button.key}`"
            @click="pending = button.key"
          >
            {{ t(`admin.users.support.actions.${button.key}.label`) }}
          </BaseButton>
          <p v-if="button.hint" class="mt-1 text-xs text-fg-subtle">{{ button.hint }}</p>
        </li>
      </ul>
    </template>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="pending ? t(`admin.users.support.actions.${pending}.title`) : ''"
      :message="pending ? t(`admin.users.support.actions.${pending}.message`) : ''"
      :confirm-label="pending ? t(`admin.users.support.actions.${pending}.confirm`) : ''"
      @confirm="onConfirm"
    />
  </BaseCard>
</template>
