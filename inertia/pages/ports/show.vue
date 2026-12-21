<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { ref } from 'vue'
import { MapPinIcon, PencilIcon, TrashIcon } from '@heroicons/vue/24/outline'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import HarbourOfficeTab from '~/components/ports/show/tabs/HarbourOfficeTab.vue'
import MarinaMapTab from '~/components/ports/show/tabs/MarinaMapTab.vue'
import PortListTab from '~/components/ports/show/tabs/PortListTab.vue'
import { useCountries } from '~/composables/use_countries'
import { useT } from '~/composables/use_t'
import { useDeleteConfirmation } from '~/composables/use_delete_confirmation'
import type { PortBoatOption, PortShowDetail } from '~/types/port'
import type { ClientOption } from '../../../shared/types/client'
import type { HarbourOfficeData } from '../../../shared/types/marina'
import { notify } from '~/utils/native_dialog'

const props = defineProps<{
  port: PortShowDetail
  boats: PortBoatOption[]
  harbour: HarbourOfficeData
  clients: ClientOption[]
}>()

const { t } = useT()
const { countryName } = useCountries()

/** `Marseille, France` — le pays seul s'affiche aussi, sans virgule orpheline. */
function locationLabel(port: PortShowDetail): string {
  return [port.city, countryName(port.country)].filter(Boolean).join(', ')
}

const activeTab = ref<'list' | 'plan' | 'harbour'>('list')

const tabs = [
  { key: 'list', label: t('ports.tabs.list') },
  { key: 'plan', label: t('ports.tabs.plan') },
  { key: 'harbour', label: t('ports.tabs.harbour') },
]

const deletion = useDeleteConfirmation({ url: () => `/ports/${props.port.id}` })

function handleDeletePort() {
  // Un bateau est rattaché à une place, pas au ponton : le ponton n'expose pas
  // de `boats`. La garde lisait `p.boats.length` — `undefined.length` levait
  // une TypeError dès qu'un port avait un ponton, et le bouton ne faisait rien.
  const hasBoats =
    props.port.pontoons.some((p) => p.spots.some((s) => s.boat !== null)) ||
    props.port.mouillages.some((m) => m.spots.some((s) => s.boat !== null))
  if (hasBoats) {
    notify(t('ports.hasBoats'))
    return
  }
  // Même garde que `PortService.deleteForUser` (#1181) : une escale attendue
  // ou en cours, un contrat actif disparaîtraient avec le port. L'indicateur
  // vient du serveur, place par place — les listes de la capitainerie sont
  // tronquées et ne suffisent pas.
  const hasActiveBooking =
    props.port.pontoons.some((p) => p.spots.some((s) => s.hasActiveBooking)) ||
    props.port.mouillages.some((m) => m.spots.some((s) => s.hasActiveBooking))
  if (hasActiveBooking) {
    notify(t('ports.hasActiveBooking'))
    return
  }
  deletion.ask()
}
</script>

<template>
  <Head :title="port.name" />
  <div class="w-full max-w-5xl px-6 py-10 sm:px-8">
    <!-- Breadcrumb -->
    <nav class="mb-6 flex items-center gap-1.5 text-sm text-fg-muted">
      <Link href="/ports" class="hover:text-fg transition-colors">{{ t('ports.title') }}</Link>
      <span class="select-none">›</span>
      <span class="text-fg font-medium">{{ port.name }}</span>
    </nav>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div class="flex items-start gap-4">
        <div class="flex h-12 w-12 items-center justify-center rounded-full bg-brand/10">
          <MapPinIcon class="h-6 w-6 text-brand" />
        </div>
        <div>
          <BaseHeading level="1">{{ port.name }}</BaseHeading>
          <p v-if="port.city || port.country" class="mt-1 text-fg-muted">
            {{ locationLabel(port) }}
          </p>
          <p v-if="port.address" class="mt-0.5 text-sm text-fg-muted">{{ port.address }}</p>
          <p v-if="port.notes" class="mt-1 text-xs text-fg-subtle italic">{{ port.notes }}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <Link :href="`/ports/${port.id}/edit`">
          <BaseButton variant="secondary" size="sm">
            <PencilIcon class="h-4 w-4" />
            {{ t('common.edit') }}
          </BaseButton>
        </Link>
        <BaseButton variant="danger" size="sm" @click="handleDeletePort">
          <TrashIcon class="h-4 w-4" />
          {{ t('common.delete') }}
        </BaseButton>
      </div>
    </div>

    <!-- Tabs -->
    <div class="mt-8">
      <BaseTabs v-model="activeTab" :tabs="tabs" />
    </div>

    <!-- Tab content -->
    <div class="mt-6">
      <PortListTab v-if="activeTab === 'list'" :port="port" :boats="boats" />
      <MarinaMapTab v-if="activeTab === 'plan'" :port="port" :boats="boats" />
      <HarbourOfficeTab
        v-if="activeTab === 'harbour'"
        :port="port"
        :boats="boats"
        :clients="clients"
        :harbour="harbour"
      />
    </div>

    <BaseConfirmModal
      :open="deletion.isOpen.value"
      :title="t('ports.delete')"
      :message="t('ports.deleteConfirm')"
      :confirm-label="t('common.delete')"
      :cancel-label="t('common.cancel')"
      @update:open="deletion.release()"
      @confirm="deletion.confirm()"
    />
  </div>
</template>
