<script setup lang="ts">
import BaseButton from '~/components/base/BaseButton.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'

/**
 * Fenêtre de dates de la page flotte (#1069) : rappelle depuis quand les
 * réservations sont chargées et propose de remonter dans le temps.
 */
defineProps<{
  /** Borne basse chargée, `YYYY-MM-DD`. */
  since: string
  hasOlder: boolean
  loading: boolean
}>()

const emit = defineEmits<{ loadOlder: [] }>()

const { t } = useT()
const { formatDateLong } = useDateFormat()
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-control) bg-surface-muted px-4 py-2 text-sm text-fg-muted ring-1 ring-border"
    data-testid="reservations-window"
  >
    <span>{{ t('reservations.fleet.window.since', { date: formatDateLong(since) }) }}</span>
    <BaseButton
      v-if="hasOlder"
      variant="secondary"
      size="sm"
      :disabled="loading"
      data-testid="reservations-load-older"
      @click="emit('loadOlder')"
    >
      {{ t('reservations.fleet.window.loadOlder') }}
    </BaseButton>
    <span v-else class="text-xs text-fg-subtle">{{ t('reservations.fleet.window.noOlder') }}</span>
  </div>
</template>
