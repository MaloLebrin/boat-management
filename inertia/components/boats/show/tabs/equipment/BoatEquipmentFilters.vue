<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import type { BoatEquipmentType } from '~/composables/use_boat_equipment_filter'
import { useT } from '~/composables/use_t'

/** Filtres de l'onglet Équipements : type en pastilles, tag en liste (#1329). */
defineProps<{
  /** Tags portés par un équipement du bateau ; vide, le filtre par tag disparaît. */
  tagOptions: { value: number; label: string }[]
  activeTagId: number | undefined
}>()
defineEmits<{ selectTag: [value: string | number] }>()
const type = defineModel<'all' | BoatEquipmentType>('type', { required: true })

const { t } = useT()

const filters = computed(() => [
  { key: 'all' as const, label: t('common.all') },
  { key: 'engine' as const, label: t('boats.equipmentAddModal.categories.engine') },
  { key: 'sail' as const, label: t('boats.equipmentAddModal.categories.sail') },
  { key: 'rig' as const, label: t('boats.equipmentAddModal.categories.rig') },
  { key: 'safety' as const, label: t('boats.safetyEquipment.title') },
  { key: 'generic' as const, label: t('boats.genericEquipment.filterLabel') },
])
</script>

<template>
  <div class="flex flex-wrap items-end gap-4">
    <div class="flex flex-wrap gap-2">
      <button
        v-for="filter in filters"
        :key="filter.key"
        type="button"
        :class="[
          'rounded-full px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
          type === filter.key
            ? 'bg-brand text-on-brand'
            : 'bg-surface-muted text-fg-muted hover:bg-surface-elevated hover:text-fg',
        ]"
        @click="type = filter.key"
      >
        {{ filter.label }}
      </button>
    </div>
    <BaseSelect
      v-if="tagOptions.length > 0"
      id="boat-equipment-tag-filter"
      class="w-full sm:w-48"
      :model-value="activeTagId ?? ''"
      :label="t('common.tags.filter')"
      :options="tagOptions"
      :placeholder="t('common.tags.all')"
      allow-empty
      @update:model-value="$emit('selectTag', $event)"
    />
  </div>
</template>
