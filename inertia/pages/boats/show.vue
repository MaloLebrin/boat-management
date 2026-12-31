<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseBreadcrumb from '~/components/base/BaseBreadcrumb.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import BoatShowHeaderActions from '~/components/boats/show/BoatShowHeaderActions.vue'
import BoatShowTabContent from '~/components/boats/show/BoatShowTabContent.vue'
import BoatAvailabilityBanner from '~/components/boats/show/availability/BoatAvailabilityBanner.vue'
import BoatAvailabilityControl from '~/components/boats/show/availability/BoatAvailabilityControl.vue'
import type { BoatAvailabilitySummary, BoatStatusChangeRow } from '#shared/types/boat_status'
import NavigationActiveCard from '~/components/boats/show/tabs/NavigationActiveCard.vue'
import { useBoatShowTabs } from '~/composables/use_boat_show_tabs'
import { useKeptDeferredProps } from '~/composables/use_kept_deferred_props'
import { usePlan } from '~/composables/use_plan'
import { useT } from '~/composables/use_t'
import { useTodayIso } from '~/composables/use_today_iso'
import type { AiSuggestionsPanelData } from '#shared/types/ai'
import type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
import type {
  BoatCreateIntent,
  BoatMaintenanceEventRow,
  BoatShowMappingProposals,
  BoatShowShellProps,
  MaintenanceSheetRow,
  MaintenanceTaskRow,
} from '#shared/types/boat_show'
import type { BoatDocumentRow } from '#shared/types/boat_document'
import type { BoatEquipmentActionRow } from '#shared/types/equipment_action'
import type { BoatIncidentRow } from '#shared/types/incident'
import type { FuelLogRow } from '#shared/types/fuel_log'
import type { NavigationLogPortOption, NavigationLogRow } from '#shared/types/navigation_log'
import type { CrewMemberOption } from '#shared/types/crew'
import type { InstrumentsTabProps } from '#shared/types/instruments'
import { boatCategoryLabel, propulsionLabel } from '~/utils/boat_enum_labels'
import { pickDeferredProps } from '~/utils/boat_show_tab_data'

const { t } = useT()
const { effectiveQuotas } = usePlan()

// Les props des groupes « maintenance » et « navigation » sont différées côté
// serveur (#463) : elles valent `undefined` le temps que leur groupe arrive,
// et l'onglet concerné affiche un skeleton en attendant.
const props = defineProps<{
  boat: BoatShowShellProps['boat']
  /** Batteries du bateau (#1037). */
  batteries: BoatBatteryRow[]
  /** Cuves du bateau (#1037). */
  tanks: BoatTankRow[]
  maintenanceEvents?: BoatMaintenanceEventRow[]
  maintenanceTasks?: MaintenanceTaskRow[]
  maintenanceSheets?: MaintenanceSheetRow[]
  boatDocuments?: BoatDocumentRow[]
  equipmentActions?: BoatEquipmentActionRow[]
  incidents?: BoatIncidentRow[]
  fuelLogs?: FuelLogRow[]
  navigationLogs?: NavigationLogRow[]
  /** Groupe différé « instruments » (#990) : source Signal K, dernières valeurs, droits. */
  instruments?: InstrumentsTabProps
  /** Propositions de rattachement des équipements (#1037) — prop différée groupe `instruments`. */
  mappingProposals?: BoatShowMappingProposals
  portOptions?: NavigationLogPortOption[]
  crewMemberOptions?: CrewMemberOption[]
  aiSuggestions?: AiSuggestionsPanelData | null
  initialTab?: string | null
  positionHistory: BoatShowShellProps['positionHistory']
  latestGpsPosition: BoatShowShellProps['latestGpsPosition']
  canManageMaintenance: boolean
  canManageEquipment: boolean
  canManageDocuments: boolean
  canManageEquipmentActions: boolean
  canDeleteEquipmentActions: boolean
  canCreateIncidents: boolean
  canEditIncidents: boolean
  canDeleteIncidents: boolean
  canCreateFuelLogs: boolean
  canDeleteFuelLogs: boolean
  canCreateNavigationLogs: boolean
  canUpdateNavigationLogs: boolean
  canDeleteNavigationLogs: boolean
  canExport: boolean
  pricing: BoatShowShellProps['pricing']
  pricingEnabled: boolean
  canManagePricing: boolean
  /**
   * Port de l'organisation dont le nom correspond au `homePort` texte libre
   * (#579), s'il y en a un : la fiche propose alors le lien vers ce port.
   */
  homePortId: number | null
  /** Rapport de conformité Division 240 (#582) — calculé côté serveur. */
  safetyCompliance: BoatShowShellProps['safetyCompliance']
  /** Disponibilité (#870) : statut, motif et fenêtres d'indisponibilité. */
  availability: BoatAvailabilitySummary
  statusHistory: BoatStatusChangeRow[]
}>()

// Une réponse à un formulaire ressert la page sans ses props différées : on
// garde les précédentes le temps qu'elles reviennent, sinon l'onglet et sa
// saisie sont démontés (#1287).
const deferred = useKeptDeferredProps(
  () => pickDeferredProps(props),
  () => props.boat.id
)

const {
  tab,
  activeGroupKey,
  groupTabs,
  activeGroupSubTabs,
  isTabLoading,
  openTasks,
  goToTab,
  goToGroup,
} = useBoatShowTabs({
  maintenanceTasks: () => deferred.value.maintenanceTasks,
  boatDocuments: () => deferred.value.boatDocuments,
  incidents: () => deferred.value.incidents,
  pricingEnabled: () => props.pricingEnabled,
  instrumentsEnabled: () => effectiveQuotas.value?.canConnectInstruments === true,
  instrumentAlertCount: () => deferred.value.instruments?.openAlerts.length ?? 0,
  initialTabParam: () => props.initialTab,
})

// L'onglet cible n'est monté qu'après le rendu différé : on expose une intention
// explicite que le panneau consomme à son montage, puis remet à null (#358).
const createIntent = ref<BoatCreateIntent>(null)

const todayIso = useTodayIso()

const overdueTasks = computed(() =>
  openTasks.value.filter((task) => task.dueAt && String(task.dueAt) <= todayIso.value)
)

const statusBadge = computed(() => {
  if (overdueTasks.value.length > 0)
    return { variant: 'warning' as const, label: t('boats.show.status.urgent') }
  if (openTasks.value.length > 0)
    return { variant: 'info' as const, label: t('boats.show.status.upcoming') }
  return { variant: 'success' as const, label: t('boats.show.status.ok') }
})

function openHistoryTab() {
  goToTab('history')
  createIntent.value = 'event'
}

function openTasksTab() {
  goToTab('tasks')
  createIntent.value = 'task'
}

function openNavigationLogTab() {
  goToTab('navigation-logs')
  createIntent.value = 'navigationLog'
}

function openEquipmentTab() {
  goToTab('equipment')
  createIntent.value = 'equipment'
}

function openIncidentsTab() {
  goToTab('incidents')
  createIntent.value = 'incident'
}

function onCreateIntentConsumed() {
  createIntent.value = null
}

const activeNavigationLog = computed(
  () => deferred.value.navigationLogs?.find((l) => l.status === 'in_progress') ?? null
)

// `initialTab` ne concerne que la résolution de l'onglet : inutile de le laisser
// retomber en attribut HTML sur le panneau de contenu.
const tabContentProps = computed(() => {
  const { initialTab: _initialTab, availability: _a, statusHistory: _h, ...rest } = props
  return { ...rest, ...deferred.value }
})
</script>

<template>
  <Head :title="boat.name" />

  <div class="w-full max-w-7xl px-6 py-10 sm:px-8">
    <BaseBreadcrumb
      class="mb-4"
      :items="[{ label: t('boats.index.title'), href: '/boats' }, { label: boat.name }]"
    />

    <!-- Header -->
    <header class="space-y-6">
      <div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <BaseHeading level="1">{{ boat.name }}</BaseHeading>
            <BaseBadge :variant="statusBadge.variant">
              {{ statusBadge.label }}
            </BaseBadge>
            <BoatAvailabilityControl
              :boat-id="boat.id"
              :availability="availability"
              :history="statusHistory"
              :can-change="canManageMaintenance"
            />
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            <span v-if="boat.category">{{ boatCategoryLabel(t, boat.category) }}</span>
            <span v-if="boat.category && boat.registrationNumber" class="text-fg-subtle">·</span>
            <span v-if="boat.registrationNumber">{{ boat.registrationNumber }}</span>
            <span
              v-if="(boat.category || boat.registrationNumber) && boat.propulsionType"
              class="text-fg-subtle"
              >·</span
            >
            <span v-if="boat.propulsionType">{{ propulsionLabel(t, boat.propulsionType) }}</span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 justify-end">
          <BoatShowHeaderActions
            :boat-id="boat.id"
            :can-manage-maintenance="canManageMaintenance"
            :can-manage-equipment="canManageEquipment"
            :can-create-navigation-logs="canCreateNavigationLogs"
            :can-create-incidents="canCreateIncidents"
            :can-export="canExport"
            :engines="boat.engines"
            @add-event="openHistoryTab"
            @add-task="openTasksTab"
            @add-equipment="openEquipmentTab"
            @add-navigation-log="openNavigationLogTab"
            @add-incident="openIncidentsTab"
          />
        </div>
      </div>

      <BoatAvailabilityBanner :availability="availability" />

      <BaseTabs :model-value="activeGroupKey" :tabs="groupTabs" @update:model-value="goToGroup" />

      <BaseTabs
        v-if="activeGroupSubTabs.length > 1"
        :model-value="tab"
        :tabs="activeGroupSubTabs"
        @update:model-value="goToTab"
      />

      <NavigationActiveCard
        v-if="activeGroupKey === 'navigation' && activeNavigationLog && deferred.portOptions"
        :boat="boat"
        :log="activeNavigationLog"
        :port-options="deferred.portOptions"
        :can-update="canUpdateNavigationLogs"
        :can-create-fuel-logs="canCreateFuelLogs"
      />
    </header>

    <BoatShowTabContent
      :tab="tab"
      v-bind="tabContentProps"
      :is-loading="isTabLoading"
      :create-intent="createIntent"
      @go-to-tab="goToTab"
      @create-intent-consumed="onCreateIntentConsumed"
    />
  </div>
</template>
