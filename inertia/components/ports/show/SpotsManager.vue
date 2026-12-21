<script setup lang="ts">
import { ref } from 'vue'
import { router } from '@inertiajs/vue3'
import { LinkIcon, PencilIcon, PlusIcon, TrashIcon } from '@heroicons/vue/24/outline'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BoatAssignModal from '~/components/ports/modals/BoatAssignModal.vue'
import SpotFormModal from '~/components/ports/modals/SpotFormModal.vue'
import { useMarina } from '~/composables/use_marina'
import { usePermissions } from '~/composables/use_permissions'
import { useT } from '~/composables/use_t'
import { notify } from '~/utils/native_dialog'
import { routes } from '~/utils/routes'
import type { PortBoatOption, SpotRow } from '~/types/port'
import { useRowDeleteConfirmation } from '~/composables/use_row_delete_confirmation'

const props = defineProps<{
  portId: number
  pontoonId?: number | null
  mouillageId?: number | null
  spots: SpotRow[]
  boats: PortBoatOption[]
}>()

const { t } = useT()
// Chaque bouton suit la capacité que sa route lit (#719) : un member crée et
// renomme, seul l'admin supprime ; amarrer passe par `BoatPolicy.edit`.
const { can } = usePermissions()
const { spotDimensions, statusBadge } = useMarina()

const showSpotModal = ref(false)
const editingSpot = ref<SpotRow | null>(null)
const spotDeletion = useRowDeleteConfirmation<SpotRow>({
  url: (spot) => routes.spots.destroy(spot.id),
})
const assigningSpot = ref<SpotRow | null>(null)
const showAssignModal = ref(false)

function handleAddSpot() {
  editingSpot.value = null
  showSpotModal.value = true
}

function handleEditSpot(spot: SpotRow) {
  editingSpot.value = spot
  showSpotModal.value = true
}

function handleModalClose(open: boolean) {
  showSpotModal.value = open
  if (!open) editingSpot.value = null
}

// Une place occupée ne se supprime pas (#720) : le serveur refuse, on le dit
// avant d'ouvrir une confirmation qui n'aboutirait pas.
function handleDeleteSpot(spot: SpotRow) {
  if (spot.boat) {
    notify(t('ports.spots.hasBoat', { name: spot.boat.name }))
    return
  }
  // Escale attendue ou en cours, contrat actif : refus serveur (#891, #1181).
  if (spot.hasActiveBooking) {
    notify(t('ports.spots.hasActiveBooking'))
    return
  }
  spotDeletion.ask(spot)
}

function handleAssignSpot(spot: SpotRow) {
  assigningSpot.value = spot
  showAssignModal.value = true
}

function handleAssignConfirm({ spotId, boatId }: { spotId: number; boatId: number | null }) {
  showAssignModal.value = false
  const currentBoat = assigningSpot.value?.boat ?? null
  assigningSpot.value = null

  const patchOpts = { preserveScroll: true, only: ['port'] }

  if (boatId === null) {
    if (currentBoat) {
      router.patch(routes.boats.assignment(currentBoat.id), { spotId: null }, patchOpts)
    }
    return
  }

  if (currentBoat && currentBoat.id !== boatId) {
    router.patch(
      routes.boats.assignment(currentBoat.id),
      { spotId: null },
      {
        ...patchOpts,
        onSuccess: () => {
          router.patch(routes.boats.assignment(boatId), { spotId }, patchOpts)
        },
      }
    )
  } else {
    router.patch(routes.boats.assignment(boatId), { spotId }, patchOpts)
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-semibold text-fg">{{ t('ports.spots.title') }}</h3>
      <BaseButton v-if="can('spots.create')" size="sm" variant="secondary" @click="handleAddSpot">
        <PlusIcon class="h-4 w-4" />
        {{ t('ports.spots.add') }}
      </BaseButton>
    </div>

    <div v-if="spots.length === 0" class="text-sm text-fg-muted py-4 text-center">
      {{ t('ports.spots.empty') }}
    </div>

    <ul v-else class="divide-y divide-border">
      <li v-for="spot in spots" :key="spot.id" class="flex items-center justify-between py-2">
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <p class="font-medium text-fg truncate">{{ spot.name }}</p>
            <BaseBadge :variant="statusBadge(spot.effectiveStatus)">
              {{ t(`ports.spots.statuses.${spot.effectiveStatus}`) }}
            </BaseBadge>
          </div>
          <p v-if="spot.boat" class="text-xs text-fg-muted">
            {{ t('ports.spots.occupiedBy', { name: spot.boat.name }) }}
          </p>
          <p v-else-if="spot.stayGuestName" class="text-xs text-fg-muted">
            {{ t('ports.spots.guest', { name: spot.stayGuestName }) }}
          </p>
          <p v-if="spotDimensions(spot)" class="text-xs text-fg-subtle">
            {{ spotDimensions(spot) }}
          </p>
        </div>
        <div class="flex items-center gap-1 ml-2">
          <BaseButton
            v-if="can('boats.edit')"
            variant="ghost"
            size="sm"
            @click="handleAssignSpot(spot)"
          >
            <LinkIcon class="h-4 w-4" />
            <span class="sr-only">{{ t('ports.spots.assign') }}</span>
          </BaseButton>
          <BaseButton
            v-if="can('spots.edit')"
            variant="ghost"
            size="sm"
            @click="handleEditSpot(spot)"
          >
            <PencilIcon class="h-4 w-4" />
            <span class="sr-only">{{ t('common.edit') }}</span>
          </BaseButton>
          <BaseButton
            v-if="can('spots.delete')"
            variant="ghost"
            size="sm"
            @click="handleDeleteSpot(spot)"
          >
            <TrashIcon class="h-4 w-4 text-danger" />
            <span class="sr-only">{{ t('common.delete') }}</span>
          </BaseButton>
        </div>
      </li>
    </ul>

    <SpotFormModal
      :open="showSpotModal"
      :port-id="portId"
      :pontoon-id="pontoonId"
      :mouillage-id="mouillageId"
      :spot="editingSpot"
      @update:open="handleModalClose"
    />

    <BaseConfirmModal
      :open="spotDeletion.isOpen.value"
      :title="t('ports.spots.deleteConfirm')"
      @update:open="spotDeletion.release()"
      @confirm="spotDeletion.confirm()"
    />

    <BoatAssignModal
      :open="showAssignModal"
      :spot="assigningSpot"
      :boats="boats"
      @update:open="showAssignModal = $event"
      @confirm="handleAssignConfirm"
    />
  </div>
</template>
