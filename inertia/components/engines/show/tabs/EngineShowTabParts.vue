<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import EnginePartModal from '~/components/engines/show/EnginePartModal.vue'
import TagList from '~/components/tags/TagList.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { InventoryItemOption } from '#shared/types/inventory'
import type { BoatShowEnginePart } from '~/types/boat_show'
import { wearStateVariant } from '~/utils/status_variants'
import { confirmDelete } from '~/utils/native_dialog'

const props = defineProps<{
  parts: BoatShowEnginePart[]
  boatId: number
  engineId: number
  canManage: boolean
  /**
   * Le moteur a une nomenclature de pièces : affiche le parcours
   * d'identification (#517). Depuis #574 l'éligibilité vient de la famille de
   * motorisation, plus du seul `kind === 'outboard'` — la règle vit dans
   * `isSparePartsEligibleEngine()`, jamais dupliquée dans un template.
   */
  sparePartsEligible?: boolean
  /** Articles du stock central (#892) proposés à la liaison, `null` hors plan. */
  inventoryOptions?: InventoryItemOption[] | null
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

// Filtre par tag (#1255), sur les pièces déjà chargées : seuls les tags portés
// par une pièce de ce moteur sont proposés.
const tagFilter = ref<string | number>('')
const tagFilterOptions = computed(() => {
  const tags = new Map(props.parts.flatMap((part) => part.tags).map((tag) => [tag.id, tag.name]))
  return [...tags]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
})
// Un tag retiré de sa dernière pièce n'est plus proposé : la liste redevient complète.
const activeTagId = computed(
  () => tagFilterOptions.value.find((option) => option.value === Number(tagFilter.value))?.value
)
const visibleParts = computed(() =>
  activeTagId.value === undefined
    ? props.parts
    : props.parts.filter((part) => part.tags.some((tag) => tag.id === activeTagId.value))
)

const isModalOpen = ref(false)
const editingPart = ref<BoatShowEnginePart | null>(null)

function openAdd() {
  editingPart.value = null
  isModalOpen.value = true
}

function openEdit(part: BoatShowEnginePart) {
  editingPart.value = part
  isModalOpen.value = true
}

function deletePart(partId: number) {
  confirmDelete(
    t('boats.engineShow.parts.confirmDelete'),
    `/boats/${props.boatId}/engines/${props.engineId}/parts/${partId}`,
    { preserveScroll: true }
  )
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold text-fg">{{ t('boats.engineShow.parts.title') }}</h2>
      <BaseButton v-if="canManage" size="sm" @click="openAdd">
        {{ t('boats.engineShow.parts.add') }}
      </BaseButton>
    </div>

    <BaseSelect
      v-if="tagFilterOptions.length > 0"
      id="engine-parts-tag-filter"
      class="w-full sm:w-48"
      :model-value="activeTagId ?? ''"
      :label="t('common.tags.filter')"
      :options="tagFilterOptions"
      :placeholder="t('common.tags.all')"
      allow-empty
      @update:model-value="tagFilter = $event"
    />

    <div v-if="parts.length === 0" class="rounded-lg border border-dashed border-border p-8">
      <p class="text-center text-fg-muted">{{ t('boats.engineShow.parts.empty') }}</p>
    </div>

    <div v-else class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full text-sm text-left">
        <thead class="bg-surface-muted/50 text-fg-muted">
          <tr>
            <th class="px-4 py-3 font-medium">{{ t('boats.engineShow.parts.designation') }}</th>
            <th class="px-4 py-3 font-medium">{{ t('boats.engineShow.parts.reference') }}</th>
            <th class="px-4 py-3 font-medium">{{ t('boats.engineShow.parts.stock') }}</th>
            <th class="px-4 py-3 font-medium">{{ t('boats.engineShow.parts.supplier') }}</th>
            <th class="px-4 py-3 font-medium">{{ t('boats.engineShow.parts.wearState') }}</th>
            <th class="px-4 py-3 font-medium text-right">
              {{ t('boats.engineShow.parts.actions') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="part in visibleParts" :key="part.id" class="hover:bg-surface-muted/30">
            <td class="px-4 py-3">
              <div>
                <span class="font-medium text-fg">{{ part.designation }}</span>
                <p v-if="part.notes" class="mt-0.5 text-xs text-fg-muted line-clamp-1">
                  {{ part.notes }}
                </p>
                <TagList :tags="part.tags" class="mt-1" />
              </div>
            </td>
            <td class="px-4 py-3 text-fg-muted">{{ part.reference ?? '-' }}</td>
            <td class="px-4 py-3 text-fg-muted">
              <Link
                v-if="part.inventoryItem"
                :href="`/inventory/${part.inventoryItem.id}`"
                class="text-brand hover:underline"
                :title="
                  t('boats.engineShow.parts.inventoryLinked', { item: part.inventoryItem.name })
                "
                data-testid="engine-part-inventory-stock"
              >
                {{ formatNumber(part.inventoryItem.quantity) }}
                {{ t(`inventory.units.${part.inventoryItem.unit}`) }}
              </Link>
              <template v-else>{{ part.stock ?? '-' }}</template>
            </td>
            <td class="px-4 py-3 text-fg-muted">{{ part.supplier ?? '-' }}</td>
            <td class="px-4 py-3">
              <BaseBadge v-if="part.wearState" :variant="wearStateVariant(part.wearState)">
                {{ t(`equipment.wearState.${part.wearState}`) }}
              </BaseBadge>
              <span v-else class="text-fg-subtle">-</span>
            </td>
            <td class="px-4 py-3 text-right">
              <div class="flex items-center justify-end gap-1">
                <BaseButton
                  variant="ghost"
                  size="sm"
                  :href="`/boats/${boatId}/engines/${engineId}/parts/${part.id}`"
                >
                  {{ t('boats.engineShow.parts.view') }}
                </BaseButton>
                <template v-if="canManage">
                  <BaseButton variant="ghost" size="sm" @click="openEdit(part)">
                    {{ t('boats.engineShow.parts.edit') }}
                  </BaseButton>
                  <BaseButton variant="ghost" size="sm" @click="deletePart(part.id)">
                    {{ t('boats.engineShow.parts.delete') }}
                  </BaseButton>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="sparePartsEligible" class="rounded-lg border border-border bg-surface-muted/30 p-4">
      <h3 class="font-semibold text-fg">{{ t('parts.tabCta.title') }}</h3>
      <p class="mt-1 text-sm text-fg-muted">{{ t('parts.tabCta.text') }}</p>
      <BaseButton
        variant="secondary"
        size="sm"
        class="mt-3"
        :href="`/boats/${boatId}/engines/${engineId}/spare-parts`"
      >
        {{ t('parts.tabCta.cta') }}
      </BaseButton>
    </div>

    <EnginePartModal
      v-if="canManage"
      v-model:open="isModalOpen"
      :boat-id="boatId"
      :engine-id="engineId"
      :editing-part="editingPart"
      :inventory-options="inventoryOptions ?? null"
    />
  </div>
</template>
