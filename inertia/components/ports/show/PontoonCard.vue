<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { PencilIcon, TrashIcon } from '@heroicons/vue/24/outline'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useT } from '~/composables/use_t'
import type { PontoonRow } from '~/types/port'
import { confirmDelete, notify } from '~/utils/native_dialog'

const props = defineProps<{
  pontoon: PontoonRow
  portId: number
}>()

const emit = defineEmits<{
  'edit': [pontoon: PontoonRow]
  'manage-spots': [pontoon: PontoonRow]
}>()

const { t } = useT()

function hasBoats(): boolean {
  return props.pontoon.spots.some((s) => s.boat !== null)
}

function handleDelete() {
  if (hasBoats()) {
    notify(t('ports.pontoons.hasBoats'))
    return
  }
  // Escale attendue ou en cours, contrat actif sur une place : le serveur
  // refuse la suppression (#1181), on le dit avant la confirmation.
  if (props.pontoon.spots.some((s) => s.hasActiveBooking)) {
    notify(t('ports.pontoons.hasActiveBooking'))
    return
  }
  confirmDelete(
    t('ports.pontoons.deleteConfirm'),
    `/ports/${props.portId}/pontoons/${props.pontoon.id}`
  )
}
</script>

<template>
  <BaseCard padded>
    <div class="flex items-start justify-between">
      <div class="flex-1">
        <h4 class="font-semibold text-fg">{{ pontoon.name }}</h4>
        <p v-if="pontoon.description" class="mt-1 text-sm text-fg-muted">
          {{ pontoon.description }}
        </p>
      </div>
      <div class="flex items-center gap-1">
        <BaseButton variant="ghost" size="sm" @click="emit('edit', pontoon)">
          <PencilIcon class="h-4 w-4" />
          <span class="sr-only">{{ t('ports.pontoons.edit') }}</span>
        </BaseButton>
        <BaseButton variant="ghost" size="sm" @click="handleDelete">
          <TrashIcon class="h-4 w-4 text-danger" />
          <span class="sr-only">{{ t('ports.pontoons.delete') }}</span>
        </BaseButton>
      </div>
    </div>

    <!-- Spots list -->
    <div class="mt-4">
      <div class="flex items-center justify-between">
        <p class="text-xs font-semibold uppercase text-fg-muted">{{ t('ports.spots.title') }}</p>
        <BaseButton variant="ghost" size="sm" @click="emit('manage-spots', pontoon)">
          {{ t('ports.spots.manage') }}
        </BaseButton>
      </div>
      <div v-if="pontoon.spots.length === 0" class="mt-2 text-sm text-fg-subtle">
        {{ t('ports.spots.empty') }}
      </div>
      <ul v-else class="mt-2 space-y-2">
        <li v-for="spot in pontoon.spots" :key="spot.id" class="flex items-center justify-between">
          <span class="text-sm font-medium text-fg">{{ spot.name }}</span>
          <template v-if="spot.boat">
            <Link :href="`/boats/${spot.boat.id}`" class="text-sm text-brand hover:underline">
              {{ spot.boat.name }}
            </Link>
          </template>
          <span v-else class="text-xs text-fg-muted">{{ t('ports.spots.free') }}</span>
        </li>
      </ul>
    </div>
  </BaseCard>
</template>
