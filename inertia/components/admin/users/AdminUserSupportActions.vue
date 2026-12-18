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
 * Actions de support sur un compte, fiche `/admin/users/:id` (#1135). Chaque
 * action passe par une confirmation ; le serveur refuse de toute façon ce que
 * l'écran ne propose pas (soi-même, admin plateforme, compte anonymisé).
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

const REQUESTS: Record<SupportAction, { method: 'post' | 'delete'; path: string }> = {
  revokeAccess: { method: 'post', path: 'revoke-access' },
  verificationEmail: { method: 'post', path: 'verification-email' },
  passwordReset: { method: 'post', path: 'password-reset' },
  suspend: { method: 'post', path: 'suspension' },
  unsuspend: { method: 'delete', path: 'suspension' },
}

const actions = computed(() => {
  const user = props.user
  const list: Array<{ key: SupportAction; variant: 'secondary' | 'danger' }> = []
  if (!user.isSelf) list.push({ key: 'revokeAccess', variant: 'secondary' })
  if (!user.emailVerifiedAt) list.push({ key: 'verificationEmail', variant: 'secondary' })
  list.push({ key: 'passwordReset', variant: 'secondary' })
  if (user.suspendedAt) list.push({ key: 'unsuspend', variant: 'secondary' })
  else if (!user.isSelf && !user.isPlatformAdmin) list.push({ key: 'suspend', variant: 'danger' })
  return list
})

const pending = ref<SupportAction | null>(null)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (open: boolean) => {
    if (!open) pending.value = null
  },
})

function run() {
  const action = pending.value
  if (action === null) return
  const { method, path } = REQUESTS[action]
  const url = `${ADMIN_USERS_PATH}/${props.user.id}/${path}`
  if (method === 'delete') router.delete(url, { preserveScroll: true })
  else router.post(url, {}, { preserveScroll: true })
}
</script>

<template>
  <BaseCard data-testid="admin-user-support">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.support.title') }}</h2>
    </template>
    <p class="text-sm text-fg-muted">{{ t('admin.users.support.help') }}</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <BaseButton
        v-for="action in actions"
        :key="action.key"
        :variant="action.variant"
        size="sm"
        type="button"
        :data-testid="`admin-user-action-${action.key}`"
        @click="pending = action.key"
      >
        {{ t(`admin.users.support.${action.key}.label`) }}
      </BaseButton>
    </div>
    <p v-if="user.isSelf" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.users.support.selfHint') }}
    </p>
    <p
      v-else-if="user.isPlatformAdmin && !user.suspendedAt"
      class="mt-3 text-sm text-fg-subtle"
      data-testid="admin-user-platform-admin-hint"
    >
      {{ t('admin.users.support.platformAdminHint') }}
    </p>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="pending ? t(`admin.users.support.${pending}.title`) : ''"
      :message="pending ? t(`admin.users.support.${pending}.message`) : undefined"
      :confirm-label="t('admin.users.support.confirm')"
      @confirm="run"
    />
  </BaseCard>
</template>
