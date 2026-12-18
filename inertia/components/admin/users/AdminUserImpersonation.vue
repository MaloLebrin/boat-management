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
 * « Voir l'app comme cet utilisateur », fiche `/admin/users/:id` (#1141) :
 * impersonation en lecture seule, 30 minutes au plus, après confirmation.
 * Les garde-fous (anonymisé, suspendu, admin plateforme, 2FA de l'admin)
 * sont rejoués côté serveur : l'écran ne fait que griser.
 */
const props = defineProps<{
  user: AdminUserDetail
}>()

const { t } = useT()

const unavailable = computed<string | null>(() => {
  if (props.user.anonymizedAt) return t('admin.users.impersonation.unavailable.anonymized')
  if (props.user.suspendedAt) return t('admin.users.impersonation.unavailable.suspended')
  if (props.user.isPlatformAdmin) return t('admin.users.impersonation.unavailable.platformAdmin')
  return null
})

const confirmOpen = ref(false)

function start() {
  router.post(`${ADMIN_USERS_PATH}/${props.user.id}/impersonation`)
}
</script>

<template>
  <BaseCard data-testid="admin-user-impersonation">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.impersonation.title') }}</h2>
    </template>
    <p class="text-sm text-fg-muted">{{ t('admin.users.impersonation.intro') }}</p>
    <BaseButton
      class="mt-4"
      variant="secondary"
      size="sm"
      type="button"
      :disabled="unavailable !== null"
      data-testid="admin-user-impersonation-start"
      @click="confirmOpen = true"
    >
      {{ t('admin.users.impersonation.action') }}
    </BaseButton>
    <p v-if="unavailable" class="mt-1 text-xs text-fg-subtle">{{ unavailable }}</p>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="t('admin.users.impersonation.confirmTitle')"
      :message="t('admin.users.impersonation.confirmMessage')"
      :confirm-label="t('admin.users.impersonation.confirm')"
      @confirm="start"
    />
  </BaseCard>
</template>
