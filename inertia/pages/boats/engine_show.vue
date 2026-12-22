<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseBreadcrumb from '~/components/base/BaseBreadcrumb.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import EquipmentIncidentAction from '~/components/boats/incidents/EquipmentIncidentAction.vue'
import EngineMaintenanceEventModal from '~/components/engines/show/EngineMaintenanceEventModal.vue'
import EngineShowTabDiagnostic from '~/components/engines/show/tabs/EngineShowTabDiagnostic.vue'
import EngineShowTabDocuments from '~/components/engines/show/tabs/EngineShowTabDocuments.vue'
import EngineShowTabMaintenance from '~/components/engines/show/tabs/EngineShowTabMaintenance.vue'
import EngineShowTabNotes from '~/components/engines/show/tabs/EngineShowTabNotes.vue'
import EngineShowTabOverview from '~/components/engines/show/tabs/EngineShowTabOverview.vue'
import EngineShowTabParts from '~/components/engines/show/tabs/EngineShowTabParts.vue'
import EngineShowTabPhotos from '~/components/engines/show/tabs/EngineShowTabPhotos.vue'
import EngineShowTabSpecs from '~/components/engines/show/tabs/EngineShowTabSpecs.vue'
import { globalChecklistForFamily } from '#shared/helpers/diagnostic'
import { resolveEngineFamily } from '#shared/helpers/engine_family'
import { isSparePartsEligibleEngine } from '#shared/helpers/spare_parts'
import type { InventoryItemOption } from '#shared/types/inventory'
import { useDateFormat } from '~/composables/use_date_format'
import { useTabDeepLink } from '~/composables/use_tab_deep_link'
import { useT } from '~/composables/use_t'
import { engineDisplayTitle, engineFuelLabel } from '~/utils/boat_enum_labels'
import type { AiSuggestion } from '#shared/types/ai'
import type { BoatShowEngine, BoatMaintenanceEventRow, MaintenanceTaskRow } from '~/types/boat_show'
import type { MaintenanceTaskPermissions, TaskEquipmentSource } from '#shared/types/maintenance'
import { equipmentStatusVariant } from '~/utils/status_variants'

const { t } = useT()
const { formatYear } = useDateFormat()

const props = defineProps<{
  boat: { id: number; name: string }
  engine: BoatShowEngine
  maintenanceEvents: BoatMaintenanceEventRow[]
  maintenanceTasks: MaintenanceTaskRow[]
  taskEquipment: TaskEquipmentSource
  taskPermissions: MaintenanceTaskPermissions
  diagnosticCheckedStepKeys: string[] | null
  canManage: boolean
  /** Droit `incidents.create` : bouton « Incident » de l'en-tête (#813). */
  canReportIncident: boolean
  /** Prop différée (deferJson) — `undefined` tant qu'Inertia ne l'a pas résolue. */
  aiSuggestions?: AiSuggestion[] | null
  /** `?tab=` vu par le serveur : le rendu SSR part du bon onglet (#463). */
  initialTab?: string | null
  /** Articles du stock central (#892), `null` si le plan ou le rôle ne l'ouvre pas. */
  inventoryOptions?: InventoryItemOption[] | null
}>()

type TabKey =
  | 'overview'
  | 'specs'
  | 'maintenance'
  | 'diagnostic'
  | 'notes'
  | 'parts'
  | 'photos'
  | 'documents'
const addEventOpen = ref(false)

const VALID_TABS: readonly TabKey[] = [
  'overview',
  'specs',
  'maintenance',
  'diagnostic',
  'notes',
  'parts',
  'photos',
  'documents',
]
const tab = useTabDeepLink<TabKey>({
  tabs: VALID_TABS,
  defaultTab: 'overview',
  initialTabParam: props.initialTab,
})

const statusOptions = computed(() => [
  { value: 'operational', label: t('equipment.status.operational') },
  { value: 'in_maintenance', label: t('equipment.status.in_maintenance') },
  { value: 'out_of_service', label: t('equipment.status.out_of_service') },
  { value: 'retired', label: t('equipment.status.retired') },
])

// `BaseSelect` émet `string | number` : les statuts sont des chaînes, on
// normalise avant l'envoi.
function changeStatus(newStatus: string | number) {
  router.patch(
    `/boats/${props.boat.id}/engines/${props.engine.id}/status`,
    { status: String(newStatus) },
    { preserveScroll: true }
  )
}

const openTasks = computed(() => props.maintenanceTasks.filter((t) => t.status === 'open'))

const overdueTask = computed(() =>
  openTasks.value.find(
    (t) =>
      t.dueEngineHours !== null &&
      props.engine.hours !== null &&
      props.engine.hours >= t.dueEngineHours
  )
)

const hasOverdue = computed(() => Boolean(overdueTask.value))

const sortedOpenTasks = computed(() => {
  return [...openTasks.value].sort((a, b) => {
    if (a.dueAt && b.dueAt) return a.dueAt.localeCompare(b.dueAt)
    if (a.dueAt) return -1
    if (b.dueAt) return 1
    if (a.dueEngineHours !== null && b.dueEngineHours !== null)
      return a.dueEngineHours - b.dueEngineHours
    return 0
  })
})

const recentEvents = computed(() => {
  return [...props.maintenanceEvents]
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt))
    .slice(0, 3)
})

const latestEvent = computed(() => recentEvents.value[0])

const hoursSinceLastMaint = computed(() => {
  if (!latestEvent.value || props.engine.hours === null) return null
  return props.engine.hours
})

const nearestThreshold = computed(() => {
  const thresholds = openTasks.value
    .filter((t) => t.dueEngineHours !== null)
    .map((t) => t.dueEngineHours as number)
  if (thresholds.length === 0) return null
  return Math.min(...thresholds)
})

const hoursProgress = computed(() => {
  if (props.engine.hours === null || nearestThreshold.value === null) return 0
  return Math.min((props.engine.hours / nearestThreshold.value) * 100, 100)
})

const isOverThreshold = computed(() => {
  return (
    props.engine.hours !== null &&
    nearestThreshold.value !== null &&
    props.engine.hours >= nearestThreshold.value
  )
})

const eventsByYearMonth = computed(() => {
  const groups: Record<string, BoatMaintenanceEventRow[]> = {}
  const sorted = [...props.maintenanceEvents].sort((a, b) =>
    b.performedAt.localeCompare(a.performedAt)
  )
  for (const event of sorted) {
    const key = event.performedAt.slice(0, 7)
    if (!groups[key]) groups[key] = []
    groups[key].push(event)
  }
  return groups
})

const engineTitle = computed(() => engineDisplayTitle(t, props.engine))

/**
 * Famille de motorisation retenue pour le diagnostic (#576) : celle saisie,
 * sinon celle déduite de `kind`/`fuel`/`strokeType`. C'est elle qui choisit la
 * checklist globale — et donc le compteur affiché sur l'onglet.
 */
const diagnosticFamily = computed(() => resolveEngineFamily(props.engine))
const diagnosticChecklist = computed(() => globalChecklistForFamily(diagnosticFamily.value))

const diagnosticCheckedCount = computed(() => {
  if (props.diagnosticCheckedStepKeys === null) return 0
  const checked = new Set(props.diagnosticCheckedStepKeys)
  return diagnosticChecklist.value?.steps.filter((step) => checked.has(step.key)).length ?? 0
})

const tabs = computed(() => {
  const items: { key: TabKey; label: string; badge?: string }[] = [
    { key: 'overview', label: t('boats.engineShow.tabs.overview') },
    { key: 'specs', label: t('boats.engineShow.tabs.specs') },
    {
      key: 'maintenance',
      label: t('boats.engineShow.tabs.maintenance'),
      badge: String(openTasks.value.length),
    },
  ]
  if (props.diagnosticCheckedStepKeys !== null) {
    items.push({
      key: 'diagnostic',
      label: t('boats.engineShow.tabs.diagnostic'),
      badge: `${diagnosticCheckedCount.value}/${diagnosticChecklist.value?.steps.length ?? 0}`,
    })
  }
  items.push(
    { key: 'notes', label: t('boats.engineShow.tabs.notes') },
    { key: 'parts', label: t('boats.engineShow.tabs.parts') },
    {
      key: 'photos',
      label: t('boats.engineShow.tabs.photos'),
      badge: String(props.engine.photos.length || ''),
    },
    { key: 'documents', label: t('boats.engineShow.tabs.documents') }
  )
  return items
})

const totalParts = computed(() => {
  return props.maintenanceEvents.reduce((sum, e) => sum + e.parts.length, 0)
})
</script>

<template>
  <Head :title="engineTitle" />

  <div class="w-full max-w-7xl px-6 py-10 sm:px-8">
    <BaseBreadcrumb
      :items="[
        { label: t('boats.index.title'), href: '/boats' },
        { label: boat.name, href: `/boats/${boat.id}` },
        {
          label: t('boats.engineShow.breadcrumb.equipment'),
          href: `/boats/${boat.id}?tab=equipment`,
        },
        { label: engineTitle },
      ]"
    />

    <header class="space-y-6">
      <div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <BaseHeading level="1">{{ engineTitle }}</BaseHeading>
            <BaseBadge v-if="hasOverdue" variant="warning">{{
              t('boats.engineShow.maintenanceRequired')
            }}</BaseBadge>
          </div>
          <div class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
            <p v-if="engine.fuel">{{ engineFuelLabel(t, engine.fuel) }}</p>
            <p v-if="engine.powerHp">{{ engine.powerHp }} {{ t('boats.engines.powerUnit') }}</p>
            <p v-if="engine.manufacturedAt">
              {{
                t('boats.engineShow.installedIn', {
                  year: formatYear(engine.manufacturedAt),
                })
              }}
            </p>
          </div>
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

        <div class="flex flex-wrap items-center gap-2 justify-end">
          <EquipmentIncidentAction
            :boat-id="boat.id"
            :target="{ type: 'engine', id: engine.id }"
            :equipment="taskEquipment"
            :can-report="canReportIncident"
          />
          <BaseButton
            v-if="canManage"
            variant="secondary"
            size="sm"
            :href="`/boats/${boat.id}/engines/${engine.id}/edit`"
          >
            {{ t('boats.engineShow.actions.edit') }}
          </BaseButton>
          <BaseButton v-if="canManage" size="sm" @click="addEventOpen = true">
            {{ t('boats.engineShow.actions.addEvent') }}
          </BaseButton>
        </div>
      </div>

      <BaseTabs v-model="tab" :tabs="tabs" />
    </header>

    <Transition name="tab" mode="out-in">
      <div :key="tab" class="mt-8">
        <EngineShowTabOverview
          v-if="tab === 'overview'"
          :boat-id="boat.id"
          :engine="engine"
          :overdue-task="overdueTask"
          :recent-events="recentEvents"
          :hours-since-last-maint="hoursSinceLastMaint"
          :nearest-threshold="nearestThreshold"
          :hours-progress="hoursProgress"
          :is-over-threshold="isOverThreshold"
          :sorted-open-tasks="sortedOpenTasks"
          :can-manage="canManage"
          :ai-suggestions="aiSuggestions ?? null"
        />
        <EngineShowTabSpecs
          v-else-if="tab === 'specs'"
          :boat="boat"
          :engine="engine"
          :open-tasks="openTasks"
          :can-manage="canManage"
        />
        <EngineShowTabMaintenance
          v-else-if="tab === 'maintenance'"
          :boat="boat"
          :engine="engine"
          :maintenance-events="maintenanceEvents"
          :open-tasks="openTasks"
          :sorted-open-tasks="sortedOpenTasks"
          :total-parts="totalParts"
          :task-equipment="taskEquipment"
          :task-permissions="taskPermissions"
          :events-by-year-month="eventsByYearMonth"
        />
        <EngineShowTabDiagnostic
          v-else-if="tab === 'diagnostic' && diagnosticCheckedStepKeys !== null"
          :boat-id="boat.id"
          :engine-id="engine.id"
          :family="diagnosticFamily"
          :checked-step-keys="diagnosticCheckedStepKeys"
          :can-manage="canManage"
        />
        <EngineShowTabNotes
          v-else-if="tab === 'notes'"
          :engine="engine"
          :boat="boat"
          :can-manage="canManage"
        />
        <EngineShowTabParts
          v-else-if="tab === 'parts'"
          :parts="engine.parts"
          :boat-id="boat.id"
          :engine-id="engine.id"
          :can-manage="canManage"
          :spare-parts-eligible="isSparePartsEligibleEngine(engine)"
          :inventory-options="inventoryOptions ?? null"
        />
        <EngineShowTabPhotos
          v-else-if="tab === 'photos'"
          :boat="boat"
          :engine="engine"
          :can-manage="canManage"
        />
        <EngineShowTabDocuments
          v-else-if="tab === 'documents'"
          :boat="boat"
          :engine="engine"
          :can-manage="canManage"
        />
      </div>
    </Transition>

    <EngineMaintenanceEventModal
      v-if="canManage"
      :boat="boat"
      :engine="engine"
      v-model:open="addEventOpen"
    />
  </div>
</template>
