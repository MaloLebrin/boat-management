<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseBreadcrumb from '~/components/base/BaseBreadcrumb.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import SailShowTabInfo from '~/components/boats/sail/show/tabs/SailShowTabInfo.vue'
import SailShowTabPhotos from '~/components/boats/sail/show/tabs/SailShowTabPhotos.vue'
import EquipmentIncidentAction from '~/components/boats/incidents/EquipmentIncidentAction.vue'
import EquipmentTasksSection from '~/components/boats/maintenance/EquipmentTasksSection.vue'
import TagList from '~/components/tags/TagList.vue'
import { useTabDeepLink } from '~/composables/use_tab_deep_link'
import { useT } from '~/composables/use_t'
import type { BoatSailDetail, MaintenanceTaskRow } from '~/types/boat_show'
import type {
  MaintenanceTaskPermissions,
  TaskEquipmentRef,
  TaskEquipmentSource,
} from '#shared/types/maintenance'
import { equipmentStatusVariant } from '~/utils/status_variants'

const { t } = useT()

const props = defineProps<{
  boat: { id: number; name: string }
  sail: BoatSailDetail
  canManage: boolean
  /** Droit `incidents.create` : bouton « Incident » de l'en-tête (#813). */
  canReportIncident: boolean
  maintenanceTasks: MaintenanceTaskRow[]
  taskEquipment: TaskEquipmentSource
  taskPermissions: MaintenanceTaskPermissions
  /** `?tab=` vu par le serveur : le rendu SSR part du bon onglet (#463). */
  initialTab?: string | null
}>()

const taskRef = computed<TaskEquipmentRef>(() => ({ type: 'sail', id: props.sail.id }))
const openTaskCount = computed(
  () => props.maintenanceTasks.filter((t) => t.status === 'open').length
)

type TabKey = 'info' | 'tasks' | 'photos'
const TABS: readonly TabKey[] = ['info', 'tasks', 'photos']
const tab = useTabDeepLink<TabKey>({
  tabs: TABS,
  defaultTab: 'info',
  initialTabParam: props.initialTab,
})
</script>

<template>
  <Head :title="t(`boats.options.sailType.${sail.sailType}`)" />

  <div class="w-full max-w-7xl px-6 py-10 sm:px-8">
    <BaseBreadcrumb
      :items="[
        { label: t('boats.index.title'), href: '/boats' },
        { label: boat.name, href: `/boats/${boat.id}` },
        {
          label: t('boats.engineShow.breadcrumb.equipment'),
          href: `/boats/${boat.id}?tab=equipment`,
        },
        { label: t(`boats.options.sailType.${sail.sailType}`) },
      ]"
    />

    <header class="space-y-6">
      <div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <BaseHeading level="1">{{ t(`boats.options.sailType.${sail.sailType}`) }}</BaseHeading>
            <BaseBadge :variant="equipmentStatusVariant(sail.status)">
              {{ t(`equipment.status.${sail.status}`) }}
            </BaseBadge>
          </div>
          <TagList :tags="sail.tags" class="mt-3" />
        </div>

        <div class="flex flex-wrap items-center gap-2 justify-end">
          <BaseButton variant="secondary" size="sm" :href="`/boats/${boat.id}?tab=equipment`">
            ← {{ t('boats.sailShow.back') }}
          </BaseButton>
          <EquipmentIncidentAction
            :boat-id="boat.id"
            :target="taskRef"
            :equipment="taskEquipment"
            :can-report="canReportIncident"
          />
          <BaseButton v-if="canManage" size="sm" :href="`/boats/${boat.id}/sails/${sail.id}/edit`">
            {{ t('boats.sailShow.edit') }}
          </BaseButton>
        </div>
      </div>

      <BaseTabs
        v-model="tab"
        :tabs="[
          { key: 'info', label: t('boats.sailShow.tabs.info') },
          {
            key: 'tasks',
            label: t('boats.maintenance.tasks.sectionTitle'),
            badge: String(openTaskCount || ''),
          },
          {
            key: 'photos',
            label: t('boats.sailShow.tabs.photos'),
            badge: String(sail.photos.length || ''),
          },
        ]"
      />
    </header>

    <Transition name="tab" mode="out-in">
      <div :key="tab" class="mt-8">
        <SailShowTabInfo v-if="tab === 'info'" :sail="sail" />
        <SailShowTabPhotos
          v-else-if="tab === 'photos'"
          :boat="boat"
          :sail="sail"
          :can-manage="canManage"
        />
        <EquipmentTasksSection
          v-else
          :boat-id="boat.id"
          :equipment-ref="taskRef"
          :equipment="taskEquipment"
          :tasks="maintenanceTasks"
          :permissions="taskPermissions"
        />
      </div>
    </Transition>
  </div>
</template>
