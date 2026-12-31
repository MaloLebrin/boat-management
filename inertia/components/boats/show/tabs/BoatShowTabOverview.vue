<script setup lang="ts">
import { computed } from 'vue'
import BoatSimulatorCard from '~/components/boats/show/BoatSimulatorCard.vue'
import BoatOverdueAlert from './overview/BoatOverdueAlert.vue'
import BoatOverviewAiPanel from './overview/BoatOverviewAiPanel.vue'
import BoatOverviewKpiRow from './overview/BoatOverviewKpiRow.vue'
import BoatOverviewPhotoStrip from './overview/BoatOverviewPhotoStrip.vue'
import BoatOverviewPositionCard from './overview/BoatOverviewPositionCard.vue'
import BoatOverviewRecentActivity from './overview/BoatOverviewRecentActivity.vue'
import BoatOverviewSpecsCard from './overview/BoatOverviewSpecsCard.vue'
import { useTodayIso } from '~/composables/use_today_iso'
import type { BoatShowDetail, BoatMaintenanceEventRow, MaintenanceTaskRow } from '~/types/boat_show'
import type { AiSuggestionsPanelData } from '#shared/types/ai'

const props = defineProps<{
  boat: BoatShowDetail
  maintenanceTasks: MaintenanceTaskRow[]
  maintenanceEvents: BoatMaintenanceEventRow[]
  canManage: boolean
  aiSuggestions: AiSuggestionsPanelData | null
}>()

const emit = defineEmits<{ 'go-to-tab': [tab: string] }>()

const todayIso = useTodayIso()

const openTasks = computed(() => props.maintenanceTasks.filter((t) => t.status === 'open'))

const overdueTasks = computed(() =>
  openTasks.value.filter((t) => t.dueAt && String(t.dueAt) <= todayIso.value)
)

const totalEngineHours = computed(() => {
  const enginesWithHours = props.boat.engines.filter((e) => e.hours !== null)
  if (enginesWithHours.length === 0) return null
  return enginesWithHours.reduce((sum, e) => sum + (e.hours ?? 0), 0)
})

const lastMaintenanceDate = computed(() => {
  if (props.maintenanceEvents.length === 0) return null
  const sorted = [...props.maintenanceEvents].sort((a, b) =>
    String(b.performedAt).localeCompare(String(a.performedAt))
  )
  return sorted[0]?.performedAt ?? null
})

const nextTaskDueDate = computed(() => {
  const tasksWithDueAt = openTasks.value.filter((t) => t.dueAt)
  if (tasksWithDueAt.length === 0) return null
  tasksWithDueAt.sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)))
  return tasksWithDueAt[0]?.dueAt ?? null
})

const recentEvents = computed(() => {
  const sorted = [...props.maintenanceEvents].sort((a, b) =>
    String(b.performedAt).localeCompare(String(a.performedAt))
  )
  return sorted.slice(0, 5)
})

const currentPositionLabel = computed(() => {
  if (props.boat.spot) {
    const parts: string[] = []
    if (props.boat.spot.portName) parts.push(props.boat.spot.portName)
    if (props.boat.spot.pontoonName) parts.push(props.boat.spot.pontoonName)
    if (props.boat.spot.mouillageNom) parts.push(props.boat.spot.mouillageNom)
    parts.push(props.boat.spot.name)
    return parts.join(' / ')
  }
  return props.boat.homePort ?? null
})

const latestGpsPosition = computed(() => {
  const entry = props.boat.positionHistory.find(
    (h) => h.latitude !== null && h.longitude !== null && h.endedAt === null
  )
  return entry ?? null
})
</script>

<template>
  <div class="flex flex-col gap-6 lg:flex-row">
    <div class="flex-1 space-y-6">
      <BoatOverviewPhotoStrip
        :boat="boat"
        :can-manage="canManage"
        @go-to-tab="emit('go-to-tab', $event)"
      />
      <BoatOverdueAlert :overdue-tasks="overdueTasks" @go-to-tab="emit('go-to-tab', $event)" />
      <BoatOverviewKpiRow
        :total-engine-hours="totalEngineHours"
        :engine-count="boat.engines.length"
        :last-maintenance-date="lastMaintenanceDate"
        :next-task-due-date="nextTaskDueDate"
        :today-iso="todayIso"
      />
      <BoatOverviewSpecsCard :boat="boat" @go-to-tab="emit('go-to-tab', $event)" />
      <BoatOverviewRecentActivity
        :recent-events="recentEvents"
        @go-to-tab="emit('go-to-tab', $event)"
      />
    </div>

    <div class="w-full space-y-6 lg:w-72">
      <BoatOverviewAiPanel :boat-id="boat.id" :ai-suggestions="aiSuggestions" />
      <BoatOverviewPositionCard
        :position-label="currentPositionLabel"
        :boat-id="boat.id"
        :can-manage="canManage"
        :latest-gps-position="latestGpsPosition"
      />
      <BoatSimulatorCard :boat-id="boat.id" />
    </div>
  </div>
</template>
