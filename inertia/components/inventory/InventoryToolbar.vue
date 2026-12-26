<script setup lang="ts">
import { computed, ref } from 'vue'
import { router } from '@inertiajs/vue3'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSegmentedControl from '~/components/base/BaseSegmentedControl.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import type { InventoryFilter, InventoryFilters } from '#shared/types/inventory'
import type { TagSummary } from '#shared/types/tag'

/**
 * Recherche, filtre « stock bas » (#892) et filtre par tag (#1163) de
 * l'inventaire, portés par l'URL. Le catalogue est vide quand le flag `tags`
 * est coupé : le filtre par tag disparaît.
 */
const props = defineProps<{
  filters: InventoryFilters
  lowCount: number
  tagOptions: readonly TagSummary[]
}>()

const { t } = useT()
const q = ref(props.filters.q)

function visit(filter: InventoryFilter, tag: number | null = props.filters.tag) {
  router.get(
    '/inventory',
    {
      q: q.value.trim() || undefined,
      filter: filter === 'all' ? undefined : filter,
      tag: tag ?? undefined,
    },
    { preserveScroll: true, preserveState: true, replace: true }
  )
}

const tagSelectOptions = computed(() =>
  props.tagOptions.map((tag) => ({ value: tag.id, label: tag.name }))
)

function onTag(value: number | string | '') {
  visit(props.filters.filter, value === '' ? null : Number(value))
}

const filterOptions = computed(() => [
  { value: 'all', label: t('inventory.filters.all') },
  { value: 'low', label: t('inventory.filters.low', { count: String(props.lowCount) }) },
])
</script>

<template>
  <form
    class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
    @submit.prevent="visit(filters.filter)"
  >
    <div class="w-full sm:max-w-sm">
      <BaseInput
        v-model="q"
        type="search"
        :label="t('inventory.filters.search')"
        :placeholder="t('inventory.filters.searchPlaceholder')"
      />
    </div>
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div v-if="tagSelectOptions.length > 0" class="w-full sm:w-48">
        <BaseSelect
          id="inventory-tag-filter"
          :model-value="filters.tag ?? ''"
          :label="t('inventory.filters.tag')"
          :options="tagSelectOptions"
          :placeholder="t('inventory.filters.allTags')"
          allow-empty
          data-testid="inventory-tag-filter"
          @update:model-value="onTag"
        />
      </div>
      <BaseSegmentedControl
        :model-value="filters.filter"
        :options="filterOptions"
        @update:model-value="visit($event as InventoryFilter)"
      />
    </div>
  </form>
</template>
