<script setup lang="ts">
import ImportGuideCard from '~/components/settings/import_guide/ImportGuideCard.vue'
import { useT } from '~/composables/use_t'

/** Erreurs fréquentes d'un import de flotte et leur correction (#872). */
const { t } = useT()

const ERRORS = [
  'missingHeader',
  'year',
  'length',
  'email',
  'consent',
  'quota',
  'conflict',
  'organization',
  'unreadable',
  'tooManyRows',
] as const
</script>

<template>
  <ImportGuideCard :title="t('settings.importGuide.errors.title')">
    <div class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full text-left text-sm" data-testid="import-guide-errors">
        <thead class="bg-surface-muted text-xs text-fg-muted uppercase">
          <tr>
            <th class="px-3 py-2">{{ t('settings.importGuide.errors.problem') }}</th>
            <th class="px-3 py-2">{{ t('settings.importGuide.errors.fix') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="key in ERRORS" :key="key">
            <td class="px-3 py-2 font-medium text-fg">
              {{ t(`settings.importGuide.errors.${key}.problem`) }}
            </td>
            <td class="px-3 py-2 text-fg-muted">
              {{ t(`settings.importGuide.errors.${key}.fix`) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </ImportGuideCard>
</template>
