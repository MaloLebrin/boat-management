<script setup lang="ts">
import BaseButton from '~/components/base/BaseButton.vue'
import { useBoatHistoryWindow } from '~/composables/use_boat_history_window'
import { useT } from '~/composables/use_t'
import type { BoatHistoryList } from '#shared/types/boat_history'

/**
 * Pied de liste d'un historique borné de la fiche bateau (#1069) : rappelle
 * combien de lignes sont affichées sur le total et propose de remonter dans
 * le temps. Rien n'est rendu tant que tout l'historique tient dans la page.
 */
const props = defineProps<{
  list: BoatHistoryList
  /** Nombre de lignes affichées. */
  shown: number
}>()

const { t } = useT()
const { historyWindow, loading, loadOlder } = useBoatHistoryWindow(props.list)
</script>

<template>
  <div
    v-if="historyWindow && historyWindow.total > shown"
    class="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-control) bg-surface-muted px-4 py-2 text-sm text-fg-muted ring-1 ring-border"
    :data-testid="`history-window-${list}`"
  >
    <span>
      {{
        t('boats.show.historyWindow.shown', {
          shown: String(shown),
          total: String(historyWindow.total),
        })
      }}
    </span>
    <BaseButton
      v-if="historyWindow.hasMore"
      variant="secondary"
      size="sm"
      type="button"
      :disabled="loading"
      :data-testid="`history-load-older-${list}`"
      @click="loadOlder"
    >
      {{ t('boats.show.historyWindow.loadOlder') }}
    </BaseButton>
  </div>
</template>
