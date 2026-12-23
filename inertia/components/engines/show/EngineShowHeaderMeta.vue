<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import TagList from '~/components/tags/TagList.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { engineFuelLabel } from '~/utils/boat_enum_labels'
import { equipmentStatusVariant } from '~/utils/status_variants'
import type { BoatShowEngine } from '~/types/boat_show'
import type { TagSummary } from '#shared/types/tag'

/** En-tête de la fiche moteur, sous le titre : carburant, puissance, tags (#1255), statut. */
const props = defineProps<{
  boatId: number
  engine: BoatShowEngine
  canManage: boolean
}>()

const { t } = useT()
const { formatYear } = useDateFormat()

const statusOptions = computed(() => [
  { value: 'operational', label: t('equipment.status.operational') },
  { value: 'in_maintenance', label: t('equipment.status.in_maintenance') },
  { value: 'out_of_service', label: t('equipment.status.out_of_service') },
  { value: 'retired', label: t('equipment.status.retired') },
])

const tagHref = (tag: TagSummary) => `/engines?tag=${tag.id}`

// `BaseSelect` émet `string | number` : les statuts sont des chaînes, on
// normalise avant l'envoi.
function changeStatus(newStatus: string | number) {
  router.patch(
    `/boats/${props.boatId}/engines/${props.engine.id}/status`,
    { status: String(newStatus) },
    { preserveScroll: true }
  )
}
</script>

<template>
  <div>
    <div class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
      <p v-if="engine.fuel">{{ engineFuelLabel(t, engine.fuel) }}</p>
      <p v-if="engine.powerHp">{{ engine.powerHp }} {{ t('boats.engines.powerUnit') }}</p>
      <p v-if="engine.manufacturedAt">
        {{ t('boats.engineShow.installedIn', { year: formatYear(engine.manufacturedAt) }) }}
      </p>
    </div>
    <TagList :tags="engine.tags" :href-for="tagHref" class="mt-3" />
    <div class="mt-3">
      <BaseSelect
        v-if="canManage"
        id="engine-status"
        name="status"
        :label="t('equipment.status.label')"
        :options="statusOptions"
        :model-value="engine.status"
        :errors="{}"
        class="w-48"
        @update:model-value="changeStatus"
      />
      <BaseBadge v-else :variant="equipmentStatusVariant(engine.status)">
        {{ t(`equipment.status.${engine.status}`) }}
      </BaseBadge>
    </div>
  </div>
</template>
