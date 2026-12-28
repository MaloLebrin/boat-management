<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Form } from '@adonisjs/inertia/vue'
import BoatEquipmentEngineFields from './BoatEquipmentEngineFields.vue'
import EngineHoursQuickAddForm from './EngineHoursQuickAddForm.vue'
import type { BoatShowEngineSummary } from '~/types/boat_show'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseModal from '~/components/base/BaseModal.vue'
import EquipmentAddTaskButton from '~/components/boats/maintenance/EquipmentAddTaskButton.vue'
import EquipmentReportIncidentButton from '~/components/boats/incidents/EquipmentReportIncidentButton.vue'
import { computed, ref } from 'vue'
import { shouldReopenEngineForm } from '~/composables/use_engine_form_draft'
import TagList from '~/components/tags/TagList.vue'
import { useT } from '~/composables/use_t'
import { useDateFormat } from '~/composables/use_date_format'
import { engineFuelLabel, engineStrokeShortLabel } from '~/utils/boat_enum_labels'
import type { IncidentTargetRef } from '#shared/types/incident'
import type { TaskEquipmentRef } from '#shared/types/maintenance'
import { equipmentStatusVariant } from '~/utils/status_variants'

const props = withDefaults(
  defineProps<{
    boatId: number
    engines: BoatShowEngineSummary[]
    canManage: boolean
    canAddTask?: boolean
    canReportIncident?: boolean
    /** Liste filtrée (#1329) : le total d'heures ne porterait que sur une partie des moteurs. */
    isFiltered?: boolean
  }>(),
  { canAddTask: false, canReportIncident: false, isFiltered: false }
)

defineEmits<{
  (e: 'addTask', equipment: TaskEquipmentRef): void
  (e: 'reportIncident', target: IncidentTargetRef): void
}>()

/** Identifie cette modale dans l'URL de l'aller-retour catalogue. */
const ENGINE_FORM_SURFACE = 'engines-card'

const { t } = useT()
const { formatDate } = useDateFormat()
// La visite partielle qui charge les modèles du catalogue (#573) remonte
// l'arbre : la modale se rouvre depuis l'URL, seul état qui traverse.
const isCreateOpen = ref(shouldReopenEngineForm(ENGINE_FORM_SURFACE))

const totalEngineHours = computed(() => {
  const enginesWithHours = props.engines.filter((e) => e.hours !== null)
  if (enginesWithHours.length === 0) return null
  return enginesWithHours.reduce((sum, e) => sum + (e.hours ?? 0), 0)
})
</script>

<template>
  <BaseCard padded>
    <template #header>
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <p class="text-sm font-semibold text-fg">{{ t('boats.engines.title') }}</p>
          <p v-if="totalEngineHours !== null && !isFiltered" class="text-xs text-fg-muted">
            {{ t('boats.show.overview.engineHours') }} : {{ totalEngineHours }} h
          </p>
        </div>
        <BaseButton
          v-if="canManage"
          variant="secondary"
          size="sm"
          type="button"
          :aria-label="t('boats.engines.addEngine')"
          @click="isCreateOpen = true"
        >
          {{ t('boats.engines.addEngine') }}
        </BaseButton>
      </div>
    </template>
    <div v-if="engines.length === 0" class="text-sm text-fg-muted">
      {{ t('boats.engines.noEngines') }}
    </div>
    <ul v-else class="space-y-3 text-sm">
      <li
        v-for="e in engines"
        :key="e.id"
        class="rounded-(--radius-control) border border-border bg-surface-muted/40 p-4"
      >
        <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <p class="truncate text-sm font-semibold text-fg">
                {{ t(`boats.engines.kindValues.${e.kind}`) }}
              </p>
              <BaseBadge v-if="engineStrokeShortLabel(t, e)" variant="neutral">
                {{ engineStrokeShortLabel(t, e) }}
              </BaseBadge>
              <BaseBadge v-if="e.fuel" variant="neutral">
                {{ engineFuelLabel(t, e.fuel) }}
              </BaseBadge>
              <BaseBadge :variant="equipmentStatusVariant(e.status)">
                {{ t(`equipment.status.${e.status}`) }}
              </BaseBadge>
            </div>

            <div class="mt-2 flex flex-wrap gap-2 text-xs text-fg-subtle">
              <span class="rounded-full bg-surface-elevated px-2 py-1 ring-1 ring-border">
                {{ e.brand ?? '—' }} {{ e.model ?? '' }}
              </span>
              <span
                v-if="e.powerHp !== null"
                class="rounded-full bg-surface-elevated px-2 py-1 ring-1 ring-border"
              >
                {{ e.powerHp }} {{ t('boats.engines.powerUnit') }}
              </span>
              <span
                v-if="e.hours !== null"
                class="rounded-full bg-surface-elevated px-2 py-1 ring-1 ring-border"
              >
                {{ e.hours }} h
              </span>
            </div>

            <TagList :tags="e.tags" class="mt-2" />

            <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-subtle">
              <span v-if="e.manufacturedAt"
                >{{ t('boats.engines.mfg') }} {{ formatDate(e.manufacturedAt) }}</span
              >
              <span v-if="e.serialNumber">{{ t('boats.engines.sn') }} {{ e.serialNumber }}</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 md:justify-end">
            <EngineHoursQuickAddForm
              v-if="canManage"
              :boat-id="boatId"
              :engine-id="e.id"
              :current-hours="e.hours"
            />
            <EquipmentAddTaskButton
              v-if="canAddTask"
              :equipment="{ type: 'engine', id: e.id }"
              @add-task="$emit('addTask', $event)"
            />
            <EquipmentReportIncidentButton
              v-if="canReportIncident"
              :target="{ type: 'engine', id: e.id }"
              @report-incident="$emit('reportIncident', $event)"
            />
            <Link :href="`/boats/${boatId}/engines/${e.id}`">
              <BaseButton variant="secondary" size="sm" type="button">
                {{ t('boats.engines.viewDetail') }}
              </BaseButton>
            </Link>
            <Link v-if="canManage" :href="`/boats/${boatId}/engines/${e.id}/edit`">
              <BaseButton
                variant="ghost"
                size="sm"
                type="button"
                :aria-label="t('boats.engines.edit')"
              >
                {{ t('boats.engines.edit') }}
              </BaseButton>
            </Link>
            <Form
              v-if="canManage"
              :action="{ url: `/boats/${boatId}/engines/${e.id}`, method: 'delete' }"
              #default="{ processing }"
              class="inline"
            >
              <BaseButton
                type="submit"
                variant="danger"
                size="sm"
                :disabled="processing"
                :aria-label="t('boats.engines.delete')"
              >
                {{ t('boats.engines.delete') }}
              </BaseButton>
            </Form>
          </div>
        </div>
      </li>
    </ul>

    <BaseModal
      v-model:open="isCreateOpen"
      :title="t('boats.engines.modal.title')"
      :close-label="t('common.close')"
    >
      <Form
        :action="{ url: `/boats/${boatId}/engines`, method: 'post' }"
        @success="isCreateOpen = false"
        class="space-y-4"
        #default="{ processing, errors }"
      >
        <BoatEquipmentEngineFields :errors="errors" :surface="ENGINE_FORM_SURFACE" />
        <div class="flex items-center justify-end gap-2 pt-2">
          <BaseButton variant="ghost" type="button" @click="isCreateOpen = false">{{
            t('boats.engines.modal.cancel')
          }}</BaseButton>
          <BaseButton type="submit" :disabled="processing">{{
            t('boats.engines.modal.submit')
          }}</BaseButton>
        </div>
      </Form>
    </BaseModal>
  </BaseCard>
</template>
