<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BoatGenericEquipmentCard from '~/components/boats/equipment/BoatGenericEquipmentCard.vue'
import BoatShowEnginesCard from '~/components/engines/boat/BoatShowEnginesCard.vue'
import BoatShowRigCard from '~/components/boats/rig/BoatShowRigCard.vue'
import BoatSafetyCompliancePanel from '~/components/boats/safety/BoatSafetyCompliancePanel.vue'
import BoatSafetyEquipmentCard from '~/components/boats/safety/BoatSafetyEquipmentCard.vue'
import BoatShowSailsCard from '~/components/boats/sail/BoatShowSailsCard.vue'
import BoatEquipmentAddModal from '~/components/boats/show/modals/BoatEquipmentAddModal.vue'
import BoatEquipmentActionModal from '~/components/boats/equipment_actions/BoatEquipmentActionModal.vue'
import BoatIncidentModal from '~/components/boats/incidents/BoatIncidentModal.vue'
import BoatMaintenanceTaskModal from '~/components/boats/maintenance/BoatMaintenanceTaskModal.vue'
import BoatEquipmentFilters from '~/components/boats/show/tabs/equipment/BoatEquipmentFilters.vue'
import BoatShowBatteriesTanks from '~/components/boats/show/tabs/equipment/BoatShowBatteriesTanks.vue'
import { useBoatEquipmentFilter } from '~/composables/use_boat_equipment_filter'
import { shouldReopenEngineForm } from '~/composables/use_engine_form_draft'
import { shouldReopenGenericEquipmentForm } from '~/composables/use_generic_equipment_form_draft'
import { useT } from '~/composables/use_t'
import type { BoatCreateIntent, BoatShowDetail, EquipmentActionPrefill } from '~/types/boat_show'
import type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
import type { SafetyComplianceReport } from '#shared/types/safety'
import type { IncidentTargetRef } from '#shared/types/incident'
import type { TaskEquipmentRef } from '#shared/types/maintenance'

const props = withDefaults(
  defineProps<{
    boat: BoatShowDetail
    batteries?: BoatBatteryRow[]
    tanks?: BoatTankRow[]
    canManageEquipment: boolean
    canManageActions: boolean
    /** Droit `maintenance.create` : raccourci « + Tâche » sur chaque équipement. */
    canManageMaintenance?: boolean
    /** Droit `incidents.create` : raccourci « Incident » sur chaque équipement (#813). */
    canReportIncident?: boolean
    createIntent?: BoatCreateIntent
    /** Rapport de conformité Division 240 (#582), calculé côté serveur. */
    safetyCompliance: SafetyComplianceReport
  }>(),
  { createIntent: null, canManageMaintenance: false, canReportIncident: false }
)

const emit = defineEmits<{ createIntentConsumed: [] }>()

const { t } = useT()

const { type, tagFilter, isTagActive, visible, shows, isEmpty } = useBoatEquipmentFilter(
  () => props.boat,
  () => props.batteries ?? [],
  () => props.tanks ?? []
)
// Rouverte depuis l'URL après la visite partielle du catalogue moteur (#573)
// ou équipement (#577), qui remonte l'arbre et emporterait sinon ce booléen.
const isAddModalOpen = ref(
  shouldReopenEngineForm('equipment-add') || shouldReopenGenericEquipmentForm('equipment-add')
)

// L'onglet est monté après la demande d'ouverture : on consomme l'intention au
// montage (et si elle change alors que l'onglet est déjà affiché) — #365.
function consumeCreateIntent() {
  if (props.createIntent !== 'equipment') return
  if (props.canManageEquipment) isAddModalOpen.value = true
  emit('createIntentConsumed')
}

onMounted(consumeCreateIntent)
watch(() => props.createIntent, consumeCreateIntent)

// Type demandé par le panneau de conformité : transmis à la carte inventaire,
// qui ouvre sa modale de création pré-remplie puis rend la main (#582).
const safetyPrefillType = ref<string | null>(null)

// Equipment-action modal raised from a degraded equipment card (#313)
const isActionModalOpen = ref(false)
const actionPrefill = ref<EquipmentActionPrefill | null>(null)

function openActionModal(payload: EquipmentActionPrefill) {
  actionPrefill.value = payload
  isActionModalOpen.value = true
}

// Tâche rattachée à un équipement, ouverte depuis sa carte : équipement figé.
const isTaskModalOpen = ref(false)
const taskEquipment = ref<TaskEquipmentRef | null>(null)

function openTaskModal(equipment: TaskEquipmentRef) {
  taskEquipment.value = equipment
  isTaskModalOpen.value = true
}

// Incident rattaché à un équipement, ouvert depuis sa carte : cible figée (#813).
const isIncidentModalOpen = ref(false)
const incidentTarget = ref<IncidentTargetRef | null>(null)

function openIncidentModal(target: IncidentTargetRef) {
  incidentTarget.value = target
  isIncidentModalOpen.value = true
}
</script>

<template>
  <BoatEquipmentAddModal
    v-model:open="isAddModalOpen"
    :boat="boat"
    :can-manage-equipment="canManageEquipment"
  />

  <BoatEquipmentActionModal
    v-model:open="isActionModalOpen"
    :boat="boat"
    :editing-action="null"
    :prefill="actionPrefill"
  />

  <BoatMaintenanceTaskModal
    v-if="canManageMaintenance"
    v-model:open="isTaskModalOpen"
    :boat-id="boat.id"
    :equipment="boat"
    :prefill="taskEquipment ? { equipment: taskEquipment } : null"
    :lock-equipment="taskEquipment !== null"
  />

  <BoatIncidentModal
    v-if="canReportIncident && incidentTarget"
    v-model:open="isIncidentModalOpen"
    :boat-id="boat.id"
    :equipment="boat"
    :prefill="{ target: incidentTarget }"
    lock-target
  />

  <div class="space-y-6">
    <!-- Header row with filter pills and add button -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <BoatEquipmentFilters
        v-model:type="type"
        :tag-options="tagFilter.options.value"
        :active-tag-id="tagFilter.activeTagId.value"
        @select-tag="tagFilter.select"
      />
      <button
        v-if="canManageEquipment"
        type="button"
        class="rounded-lg border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-on-brand transition-colors"
        @click="isAddModalOpen = true"
      >
        + {{ t('boats.equipmentAddModal.title') }}
      </button>
    </div>

    <BaseEmptyState
      v-if="isEmpty"
      :title="t('boats.equipmentFilter.noMatchTitle')"
      :description="t('boats.equipmentFilter.noMatchHint')"
      data-testid="equipment-filter-empty"
    />

    <!-- Engine cards -->
    <div v-if="shows('engine', visible.engines.length)">
      <BoatShowEnginesCard
        :boat-id="boat.id"
        :engines="visible.engines"
        :is-filtered="isTagActive"
        :can-manage="canManageEquipment"
        :can-add-task="canManageMaintenance"
        :can-report-incident="canReportIncident"
        @add-task="openTaskModal"
        @report-incident="openIncidentModal"
      />
    </div>

    <!-- Sail cards -->
    <div v-if="shows('sail', visible.sails.length)">
      <BoatShowSailsCard
        :boat-id="boat.id"
        :sails="visible.sails"
        :can-manage="canManageEquipment"
        :can-add-task="canManageMaintenance"
        :can-report-incident="canReportIncident"
        @add-task="openTaskModal"
        @report-incident="openIncidentModal"
      />
    </div>

    <!-- Rig card -->
    <div v-if="shows('rig', visible.rig ? 1 : 0)">
      <BoatShowRigCard
        :boat-id="boat.id"
        :rig="visible.rig"
        :can-manage="canManageEquipment"
        :can-add-task="canManageMaintenance"
        :can-report-incident="canReportIncident"
        @add-task="openTaskModal"
        @report-incident="openIncidentModal"
      />
    </div>

    <!-- Safety compliance + equipment cards -->
    <div v-if="shows('safety', visible.safety.length)" class="space-y-6">
      <!-- Le rapport porte sur tout le bateau : hors sujet sous un filtre par tag. -->
      <BoatSafetyCompliancePanel
        v-if="!isTagActive"
        :boat-id="boat.id"
        :report="safetyCompliance"
        :can-manage="canManageEquipment"
        @add-equipment="(type) => (safetyPrefillType = type)"
      />
      <BoatSafetyEquipmentCard
        :boat-id="boat.id"
        :items="visible.safety"
        :can-manage="canManageEquipment"
        :can-manage-actions="canManageActions"
        :prefill-equipment-type="safetyPrefillType"
        :can-add-task="canManageMaintenance"
        :can-report-incident="canReportIncident"
        @add-task="openTaskModal"
        @report-incident="openIncidentModal"
        @add-to-actions="openActionModal"
        @prefill-consumed="safetyPrefillType = null"
      />
    </div>

    <!-- Generic equipment card -->
    <div v-if="shows('generic', visible.generic.length)">
      <BoatGenericEquipmentCard
        :boat-id="boat.id"
        :items="visible.generic"
        :can-manage="canManageEquipment"
        :can-manage-actions="canManageActions"
        :can-add-task="canManageMaintenance"
        :can-report-incident="canReportIncident"
        @add-to-actions="openActionModal"
        @add-task="openTaskModal"
        @report-incident="openIncidentModal"
      />
    </div>

    <BoatShowBatteriesTanks
      v-if="shows('generic', visible.batteries.length + visible.tanks.length)"
      :boat-id="boat.id"
      :batteries="visible.batteries"
      :tanks="visible.tanks"
      :hide-empty="isTagActive"
      :can-manage="canManageEquipment"
    />
  </div>
</template>
