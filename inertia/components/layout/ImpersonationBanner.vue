<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import { useSharedProps } from '~/composables/use_shared_props'
import { useT } from '~/composables/use_t'
import { ADMIN_IMPERSONATION_PATH } from '#shared/constants/impersonation'

/**
 * Bandeau permanent de l'impersonation en lecture seule (#1141) : compte
 * consulté, temps restant et sortie. À l'échéance, la page est rechargée : le
 * serveur constate l'expiration, consigne la fin et rend la session admin.
 *
 * Le temps restant n'est calculé qu'au montage : le premier rendu client doit
 * égaler le HTML du serveur.
 */
const shared = useSharedProps()
const { t } = useT()

const impersonation = computed(() => shared.value.impersonation)
const remaining = ref<number | null>(null)
let intervalId: ReturnType<typeof setInterval> | null = null
let reloading = false

function tick() {
  const expiresAt = impersonation.value?.expiresAt
  if (!expiresAt) {
    remaining.value = null
    return
  }
  remaining.value = Math.max(0, new Date(expiresAt).getTime() - Date.now())
  if (remaining.value === 0 && !reloading) {
    reloading = true
    router.reload()
  }
}

onMounted(() => {
  tick()
  intervalId = setInterval(tick, 1000)
})

onBeforeUnmount(() => {
  if (intervalId !== null) clearInterval(intervalId)
})

const formatted = computed(() => {
  if (remaining.value === null) return '–'
  const minutes = Math.floor(remaining.value / 60000)
  const seconds = Math.floor((remaining.value % 60000) / 1000)
  return `${minutes}:${String(seconds).padStart(2, '0')}`
})

const name = computed(() => {
  const current = impersonation.value
  if (!current) return ''
  return current.userFullName ? `${current.userFullName} (${current.userEmail})` : current.userEmail
})

function exit() {
  router.delete(ADMIN_IMPERSONATION_PATH)
}
</script>

<template>
  <div
    v-if="impersonation"
    role="status"
    class="flex flex-wrap items-center justify-between gap-3 bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800"
    data-testid="impersonation-banner"
  >
    <span>{{ t('common.impersonation.text', { name, time: formatted }) }}</span>
    <BaseButton
      type="button"
      size="sm"
      variant="secondary"
      data-testid="impersonation-exit"
      @click="exit"
    >
      {{ t('common.impersonation.exit') }}
    </BaseButton>
  </div>
</template>
