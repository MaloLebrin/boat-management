<script setup lang="ts">
import { ref } from 'vue'
import UpgradePlanModal from '~/components/base/UpgradePlanModal.vue'
import { useT } from '~/composables/use_t'

/**
 * Pied du panneau quand le plan n'a plus l'IA alors qu'un fil est ouvert
 * (#1195) : plus de saisie, mais le fil se clôt sans repasser à un plan
 * supérieur. Couleurs navy et blanches figées : surface navy permanente du
 * panneau, comme `AssistantUpsell`.
 */
defineProps<{
  /** Une proposition attend : le texte mentionne le refus. */
  hasPendingAction: boolean
  /** Archivage en cours : un second clic viserait un fil déjà clos. */
  archiving: boolean
}>()

const emit = defineEmits<{ archive: [] }>()

const { t } = useT()

const showUpgradeModal = ref(false)
</script>

<template>
  <div
    class="shrink-0 border-t border-navy-700 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:pb-3"
  >
    <p class="text-xs text-navy-200">
      {{ t(hasPendingAction ? 'assistant.planEnded.textPending' : 'assistant.planEnded.text') }}
    </p>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="rounded-lg border border-navy-500 px-3 py-1.5 text-xs font-medium text-navy-100 transition-colors hover:bg-navy-700 disabled:opacity-60"
        :disabled="archiving"
        @click="emit('archive')"
      >
        {{ t('assistant.planEnded.archive') }}
      </button>
      <button
        type="button"
        class="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition-colors hover:bg-white/90"
        @click="showUpgradeModal = true"
      >
        {{ t('assistant.upsell.cta') }}
      </button>
    </div>
  </div>

  <UpgradePlanModal v-model:open="showUpgradeModal" feature="ai" />
</template>
