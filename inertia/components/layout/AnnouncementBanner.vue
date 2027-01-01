<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useDismissedAnnouncements } from '~/composables/use_dismissed_announcements'
import { useSharedProps } from '~/composables/use_shared_props'
import { useT } from '~/composables/use_t'
import type { AnnouncementKind } from '#shared/types/announcement'

/**
 * Annonce plateforme en cours (#1364) : maintenance prévue ou nouveauté. Une
 * seule à la fois, dans l'ordre du serveur ; la fermer montre la suivante.
 *
 * En impersonation, l'admin voit le bandeau tel que le client le reçoit : ses
 * propres fermetures ne comptent pas et il ne peut rien fermer.
 */
const shared = useSharedProps()
const { t } = useT()
const { dismissed, dismiss } = useDismissedAnnouncements()

const canDismiss = computed(() => !shared.value.impersonation)
const current = computed(() =>
  (shared.value.platformAnnouncements ?? []).find(
    (announcement) => !canDismiss.value || !dismissed.value.includes(announcement.key)
  )
)

const KIND_CLASSES: Record<AnnouncementKind, string> = {
  maintenance: 'bg-coral-100 text-fg',
  feature: 'bg-sky-100 text-sky-800',
}

async function onDismiss(key: string) {
  dismiss(key)
  await nextTick()
  // Le bouton vient de disparaître : le focus passe au contenu, pas au début de la page.
  if (!current.value) document.getElementById('main')?.focus({ preventScroll: true })
}
</script>

<template>
  <div
    v-if="current"
    role="status"
    class="flex shrink-0 items-start justify-between gap-3 px-4 py-2 text-sm font-medium"
    :class="KIND_CLASSES[current.kind]"
    data-testid="announcement-banner"
  >
    <p class="min-w-0 self-center break-words">
      <strong class="mr-1 font-bold">{{ t(`common.announcement.kinds.${current.kind}`) }}</strong>
      <span aria-hidden="true">·</span>
      {{ current.message }}
    </p>
    <button
      v-if="canDismiss"
      type="button"
      class="-my-1 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-current sm:size-8 sm:my-0"
      :aria-label="t('common.announcement.dismiss')"
      data-testid="announcement-dismiss"
      @click="onDismiss(current.key)"
    >
      <svg class="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <path stroke-linecap="round" stroke-width="2" d="M5 5l10 10M15 5L5 15" />
      </svg>
    </button>
  </div>
</template>
