<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import FleetReservationList from '~/components/reservations/FleetReservationList.vue'
import ReservationCreateButton from '~/components/reservations/ReservationCreateButton.vue'
import ReservationsExportDialog from '~/components/reservations/ReservationsExportDialog.vue'
import CalendarFeedPanel from '~/components/reservations/calendar_sync/CalendarFeedPanel.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import ReservationTimeline from '~/components/reservations/ReservationTimeline.vue'
import ReservationsWindowBar from '~/components/reservations/ReservationsWindowBar.vue'
import { useCanExport } from '~/composables/use_can_export'
import { useSingleBoat } from '~/composables/use_single_boat'
import { useT } from '~/composables/use_t'
import { RESERVATION_TYPES } from '#shared/types/reservation'
import type { CalendarFeedRow } from '#shared/types/calendar_sync'
import type {
  BoatReservationRow,
  FleetBoatCalendarEntry,
  FleetBoatOption,
  ReservationType,
} from '~/types/reservation'

const props = defineProps<{
  reservations: BoatReservationRow[]
  calendarEntries: FleetBoatCalendarEntry[]
  boats: FleetBoatOption[]
  selectedBoatId: number | null
  selectedType: ReservationType | null
  /** Fenêtre de dates (#1069) : réservations terminées à partir de ce jour. */
  since: string
  /** Borne du clic « Afficher plus ancien ». */
  olderSince: string
  hasOlderReservations: boolean
  canCreateQuote: boolean
  /** Flux iCal de toute la flotte (#880), pour qui gère les réservations. */
  fleetCalendarFeed: CalendarFeedRow | null
  canManageFleetCalendar: boolean
}>()

const { t } = useT()
const { canExport } = useCanExport()

type ViewMode = 'list' | 'timeline'
const viewMode = ref<ViewMode>('timeline')

onMounted(() => {
  if (window.matchMedia('(max-width: 767px)').matches) viewMode.value = 'list'
})

const boatOptions = computed(() => props.boats.map((b) => ({ value: String(b.id), label: b.name })))

/** Flotte mono-bateau (#823) : la liste est déjà celle du seul bateau, pas de filtre. */
const { hasSingleBoat } = useSingleBoat(() => props.boats)

const typeOptions = computed(() =>
  RESERVATION_TYPES.map((value) => ({ value, label: t(`reservations.types.${value}`) }))
)

// Les filtres cohabitent : changer l'un préserve les autres (#585), fenêtre
// de dates comprise (#1069). `BaseSelect` émet `string | number | ''` — d'où
// la normalisation en chaîne.
function buildQuery(next: { boatId?: string | number; type?: string | number; since?: string }) {
  const boatId = next.boatId ?? props.selectedBoatId ?? ''
  const type = next.type ?? props.selectedType ?? ''
  const query: Record<string, string> = { since: next.since ?? props.since }
  if (boatId) query.boatId = String(boatId)
  if (type) query.type = String(type)
  return query
}

function applyFilters(next: { boatId?: string | number; type?: string | number }) {
  router.get('/reservations', buildQuery(next), { preserveScroll: true })
}

// « Afficher plus ancien » : partial reload, seules les listes et la fenêtre
// repartent du serveur (#1069).
const loadingOlder = ref(false)
function loadOlder() {
  router.get('/reservations', buildQuery({ since: props.olderSince }), {
    only: ['reservations', 'calendarEntries', 'since', 'olderSince', 'hasOlderReservations'],
    preserveScroll: true,
    preserveState: true,
    onStart: () => (loadingOlder.value = true),
    onFinish: () => (loadingOlder.value = false),
  })
}
</script>

<template>
  <Head :title="t('reservations.fleet.title')" />

  <div class="w-full max-w-7xl px-6 py-10 sm:px-8">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-fg">
          {{ t('reservations.fleet.title') }}
        </h1>
        <p class="mt-2 text-base text-fg-muted">{{ t('reservations.fleet.subtitle') }}</p>
      </div>

      <div class="flex shrink-0 items-center gap-3">
        <!-- Segmented view toggle -->
        <div
          class="flex items-center rounded-(--radius-control) bg-surface-muted p-1 ring-1 ring-border"
        >
          <BaseButton
            :variant="viewMode === 'timeline' ? 'secondary' : 'ghost'"
            size="sm"
            @click="viewMode = 'timeline'"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            {{ t('reservations.view.timeline') }}
          </BaseButton>
          <BaseButton
            :variant="viewMode === 'list' ? 'secondary' : 'ghost'"
            size="sm"
            @click="viewMode = 'list'"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 6h16M4 10h16M4 14h16M4 18h16"
              />
            </svg>
            {{ t('reservations.view.list') }}
          </BaseButton>
        </div>

        <ReservationsExportDialog v-if="canExport" :boats="boats" />
        <ReservationCreateButton :boats="boats" :selected-boat-id="selectedBoatId" />
      </div>
    </div>

    <!-- Boat + charter type filters -->
    <div class="mt-6 flex flex-wrap gap-4">
      <div v-if="!hasSingleBoat" class="w-56">
        <BaseSelect
          id="fleet-boat-filter"
          :label="t('reservations.fleet.filterLabel')"
          :model-value="selectedBoatId ? String(selectedBoatId) : ''"
          :options="boatOptions"
          :placeholder="t('reservations.calendar.allBoats')"
          allow-empty
          @update:model-value="applyFilters({ boatId: $event })"
        />
      </div>
      <div class="w-56">
        <BaseSelect
          id="fleet-type-filter"
          :label="t('reservations.fleet.typeFilterLabel')"
          :model-value="selectedType ?? ''"
          :options="typeOptions"
          :placeholder="t('reservations.fleet.allTypes')"
          allow-empty
          @update:model-value="applyFilters({ type: $event })"
        />
      </div>
    </div>

    <ReservationsWindowBar
      class="mt-6"
      :since="since"
      :has-older="hasOlderReservations"
      :loading="loadingOlder"
      @load-older="loadOlder"
    />

    <div class="mt-4">
      <ReservationTimeline
        v-if="viewMode === 'timeline'"
        :calendar-entries="calendarEntries"
        :boats="boats"
        :selected-boat-id="selectedBoatId"
        :since="since"
      />
      <FleetReservationList
        v-else
        :reservations="reservations"
        :boats="boats"
        :selected-boat-id="selectedBoatId"
        :can-create-quote="canCreateQuote"
        :since="since"
        :has-older="hasOlderReservations"
      />
    </div>

    <BaseCard v-if="canManageFleetCalendar" class="mt-6" data-testid="fleet-calendar-feed">
      <p class="text-base font-semibold text-fg">{{ t('reservations.calendarSync.fleetTitle') }}</p>
      <p class="mb-4 mt-1 text-sm text-fg-muted">{{ t('reservations.calendarSync.fleetIntro') }}</p>
      <CalendarFeedPanel
        :feed="fleetCalendarFeed"
        endpoint="/reservations/calendar-feed"
        :can-manage="canManageFleetCalendar"
      />
    </BaseCard>
  </div>
</template>
