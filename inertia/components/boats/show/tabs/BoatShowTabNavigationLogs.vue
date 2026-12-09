<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BoatHistoryWindowBar from '~/components/boats/show/BoatHistoryWindowBar.vue'
import NavigationLogForm from '~/components/boats/show/tabs/NavigationLogForm.vue'
import NavigationLogCloseForm from '~/components/boats/show/tabs/NavigationLogCloseForm.vue'
import NavigationLogCrewPanel from '~/components/boats/show/tabs/NavigationLogCrewPanel.vue'
import { toNavigationEngineOptions } from '~/utils/navigation_engine_options'
import { useBoatHistoryWindow } from '~/composables/use_boat_history_window'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type {
  BoatCreateIntent,
  BoatShowDetail,
  NavigationLogRow,
  NavigationLogPortOption,
} from '~/types/boat_show'
import type { CrewMemberOption } from '../../../../../shared/types/crew'
import { confirmDelete } from '~/utils/native_dialog'

const props = withDefaults(
  defineProps<{
    boat: BoatShowDetail
    navigationLogs: NavigationLogRow[]
    portOptions: NavigationLogPortOption[]
    crewMemberOptions: CrewMemberOption[]
    canCreate: boolean
    canUpdate: boolean
    canDelete: boolean
    createIntent?: BoatCreateIntent
  }>(),
  { createIntent: null }
)

const emit = defineEmits<{ createIntentConsumed: [] }>()

const { t } = useT()
const { formatDateTime } = useDateFormat()

const engineOptions = computed(() => toNavigationEngineOptions(t, props.boat.engines))

const showCreateForm = ref(false)
const closingLogId = ref<number | null>(null)

// Liste bornée (#1069) : l'en-tête compte toutes les sorties du bateau.
const { historyWindow } = useBoatHistoryWindow('navigationLogs')
const totalCount = computed(() => historyWindow.value?.total ?? props.navigationLogs.length)

const hasActiveLog = computed(() =>
  props.navigationLogs.some((log) => log.status === 'in_progress')
)

// L'onglet est monté après la demande d'ouverture : on consomme l'intention au
// montage (et si elle change alors que l'onglet est déjà affiché) — #365.
function consumeCreateIntent() {
  if (props.createIntent !== 'navigationLog') return
  if (props.canCreate && !hasActiveLog.value) showCreateForm.value = true
  emit('createIntentConsumed')
}

onMounted(consumeCreateIntent)
watch(() => props.createIntent, consumeCreateIntent)

function portLabel(portId: number | null, portName: string | null): string {
  if (portId) {
    const found = props.portOptions.find((p) => p.id === portId)
    if (found) return found.name
  }
  return portName ?? '—'
}

function deleteLog(logId: number) {
  confirmDelete(
    t('navigation_logs.deleteConfirm'),
    `/boats/${props.boat.id}/navigation-logs/${logId}`,
    { preserveScroll: true }
  )
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <p class="text-sm text-fg-muted">
        {{ t('navigation_logs.count', { count: String(totalCount) }) }}
      </p>
      <BaseButton
        v-if="canCreate && !hasActiveLog"
        variant="primary"
        size="sm"
        type="button"
        @click="showCreateForm = true"
      >
        {{ t('navigation_logs.add') }}
      </BaseButton>
      <p v-else-if="canCreate && hasActiveLog" class="text-sm text-fg-muted">
        {{ t('navigation_logs.activeLogBlocksCreate') }}
      </p>
    </div>

    <!-- Create form -->
    <NavigationLogForm
      v-if="showCreateForm"
      :boat-id="boat.id"
      :port-options="portOptions"
      @close="showCreateForm = false"
    />

    <!-- Logs list -->
    <div v-if="navigationLogs.length > 0" class="space-y-4">
      <div
        v-for="log in navigationLogs"
        :key="log.id"
        class="rounded-lg border border-border bg-surface-elevated p-4 space-y-3"
      >
        <!-- Close form for in-progress trips -->
        <NavigationLogCloseForm
          v-if="closingLogId === log.id"
          :boat-id="boat.id"
          :log="log"
          :port-options="portOptions"
          :engine-options="engineOptions"
          @close="closingLogId = null"
        />

        <template v-else>
          <!-- Top row: date + status + actions -->
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-1">
              <!-- Status badge + departure -->
              <div class="flex flex-wrap items-center gap-2">
                <BaseBadge :variant="log.status === 'in_progress' ? 'warning' : 'success'">
                  {{
                    log.status === 'in_progress'
                      ? t('navigation_logs.inProgress')
                      : t('navigation_logs.completed')
                  }}
                </BaseBadge>
                <span class="font-semibold text-fg text-sm">
                  {{ formatDateTime(log.departedAt) }}
                </span>
                <span v-if="log.arrivedAt" class="text-sm text-fg-muted">
                  → {{ formatDateTime(log.arrivedAt) }}
                </span>
              </div>

              <!-- Ports -->
              <div class="text-sm text-fg-muted">
                <span>{{ portLabel(log.departurePortId, log.departurePortName) }}</span>
                <span v-if="log.arrivalPortId || log.arrivalPortName" class="mx-1">→</span>
                <span v-if="log.arrivalPortId || log.arrivalPortName">
                  {{ portLabel(log.arrivalPortId, log.arrivalPortName) }}
                </span>
              </div>

              <!-- Metrics -->
              <div class="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                <span v-if="log.distanceNm !== null" class="font-medium text-brand">
                  {{ log.distanceNm.toFixed(1) }} {{ t('navigation_logs.distanceSuffix') }}
                </span>
                <span v-if="log.engineHoursEnd !== null && log.engineHoursStart !== null">
                  {{ log.engineHoursStart.toFixed(1) }} → {{ log.engineHoursEnd.toFixed(1) }}
                  {{ t('navigation_logs.engineHoursSuffix') }}
                </span>
                <span v-else-if="log.engineHoursStart !== null">
                  {{ t('navigation_logs.engineHoursStartLabel') }}
                  {{ log.engineHoursStart.toFixed(1) }}
                </span>
                <span v-if="log.fuelConsumedLiters !== null">
                  {{ log.fuelConsumedLiters.toFixed(1) }} L
                </span>
                <span v-if="log.windForceBeaufort !== null">
                  {{ log.windForceBeaufort }} {{ t('navigation_logs.beaufortSuffix') }}
                </span>
                <span v-if="log.seaState">
                  {{ t(`navigation_logs.seaState.${log.seaState}`) }}
                </span>
                <span v-if="log.crewCount !== null">
                  {{ t('navigation_logs.crew', { count: String(log.crewCount) }) }}
                </span>
                <Link
                  :href="`/boats/${boat.id}/navigation-logs/${log.id}`"
                  class="font-medium text-brand hover:underline"
                >
                  {{ t('navigation_logs.entries.pointCount', { count: String(log.entriesCount) }) }}
                  · {{ t('navigation_logs.entries.detailLink') }}
                </Link>
              </div>

              <!-- Notes -->
              <p v-if="log.notes" class="text-sm text-fg-muted whitespace-pre-wrap">
                {{ log.notes }}
              </p>

              <!-- Crew -->
              <NavigationLogCrewPanel
                :boat-id="boat.id"
                :log-id="log.id"
                :crew="log.crew"
                :crew-member-options="crewMemberOptions"
                :can-update="canUpdate"
              />
            </div>

            <!-- Actions -->
            <div class="flex shrink-0 items-center gap-2">
              <BaseButton
                v-if="canUpdate && log.status === 'in_progress'"
                type="button"
                variant="secondary"
                size="sm"
                @click="closingLogId = log.id"
              >
                {{ t('navigation_logs.close') }}
              </BaseButton>
              <BaseButton
                v-if="canDelete"
                type="button"
                variant="ghost"
                size="sm"
                @click="deleteLog(log.id)"
              >
                {{ t('navigation_logs.form.delete') }}
              </BaseButton>
            </div>
          </div>
        </template>
      </div>
      <BoatHistoryWindowBar list="navigationLogs" :shown="navigationLogs.length" />
    </div>

    <!-- Empty state -->
    <div
      v-else-if="!showCreateForm"
      class="rounded-lg border border-dashed border-border bg-surface-muted/30 p-8 text-center"
    >
      <p class="text-fg-muted">{{ t('navigation_logs.empty') }}</p>
      <BaseButton
        v-if="canCreate"
        variant="secondary"
        size="sm"
        type="button"
        class="mt-4"
        @click="showCreateForm = true"
      >
        {{ t('navigation_logs.add') }}
      </BaseButton>
    </div>
  </div>
</template>
