<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseBreadcrumb from '~/components/base/BaseBreadcrumb.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import EquipmentIncidentAction from '~/components/boats/incidents/EquipmentIncidentAction.vue'
import EnginePartModal from '~/components/engines/show/EnginePartModal.vue'
import EnginePartShowTabDocuments from '~/components/engines/parts/show/tabs/EnginePartShowTabDocuments.vue'
import EnginePartShowTabInfo from '~/components/engines/parts/show/tabs/EnginePartShowTabInfo.vue'
import EnginePartShowTabPhotos from '~/components/engines/parts/show/tabs/EnginePartShowTabPhotos.vue'
import TagList from '~/components/tags/TagList.vue'
import { useTabDeepLink } from '~/composables/use_tab_deep_link'
import { useT } from '~/composables/use_t'
import { engineDisplayTitle } from '~/utils/boat_enum_labels'
import type { BoatShowEnginePart } from '~/types/boat_show'
import { wearStateVariant } from '~/utils/status_variants'

const { t } = useT()

const props = defineProps<{
  boat: { id: number; name: string }
  engine: {
    id: number
    kind: string
    brand: string | null
    model: string | null
    serialNumber: string | null
    strokeType: string | null
    fuel: string | null
    family: string | null
  }
  part: BoatShowEnginePart
  canManage: boolean
  /** Droit `incidents.create` : seul point d'entrée d'un incident sur une pièce (#813). */
  canReportIncident: boolean
  /** `?tab=` vu par le serveur : le rendu SSR part du bon onglet (#463). */
  initialTab?: string | null
}>()

type TabKey = 'info' | 'photos' | 'documents'
const VALID_TABS: readonly TabKey[] = ['info', 'photos', 'documents']
const tab = useTabDeepLink<TabKey>({
  tabs: VALID_TABS,
  defaultTab: 'info',
  initialTabParam: props.initialTab,
})
const isEditOpen = ref(false)

function engineTitle(): string {
  return engineDisplayTitle(t, props.engine)
}
</script>

<template>
  <Head :title="part.designation" />

  <div class="w-full max-w-7xl px-6 py-10 sm:px-8">
    <BaseBreadcrumb
      :items="[
        { label: t('boats.index.title'), href: '/boats' },
        { label: boat.name, href: `/boats/${boat.id}` },
        {
          label: t('boats.engineShow.breadcrumb.equipment'),
          href: `/boats/${boat.id}?tab=equipment`,
        },
        { label: engineTitle(), href: `/boats/${boat.id}/engines/${engine.id}?tab=parts` },
        { label: part.designation },
      ]"
    />

    <header class="space-y-6">
      <div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <BaseHeading level="1">{{ part.designation }}</BaseHeading>
            <BaseBadge v-if="part.wearState" :variant="wearStateVariant(part.wearState)">
              {{ t(`equipment.wearState.${part.wearState}`) }}
            </BaseBadge>
          </div>
          <div class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
            <p v-if="part.reference">{{ part.reference }}</p>
            <p v-if="part.supplier">{{ part.supplier }}</p>
          </div>
          <TagList :tags="part.tags" class="mt-3" />
        </div>

        <div class="flex flex-wrap items-center gap-2 justify-end">
          <BaseButton
            variant="secondary"
            size="sm"
            :href="`/boats/${boat.id}/engines/${engine.id}?tab=parts`"
          >
            ← {{ t('boats.engineShow.parts.title') }}
          </BaseButton>
          <EquipmentIncidentAction
            :boat-id="boat.id"
            :target="{ type: 'engine_part', id: part.id }"
            :target-label="part.designation"
            :can-report="canReportIncident"
          />
          <BaseButton v-if="canManage" size="sm" @click="isEditOpen = true">
            {{ t('boats.engineShow.parts.edit') }}
          </BaseButton>
        </div>
      </div>

      <BaseTabs
        v-model="tab"
        :tabs="[
          { key: 'info', label: t('boats.engineShow.partShow.tabs.info') },
          {
            key: 'photos',
            label: t('boats.engineShow.partShow.tabs.photos'),
            badge: String(part.photos.length || ''),
          },
          {
            key: 'documents',
            label: t('boats.engineShow.partShow.tabs.documents'),
            badge: String(part.documents.length || ''),
          },
        ]"
      />
    </header>

    <Transition name="tab" mode="out-in">
      <div :key="tab" class="mt-8">
        <EnginePartShowTabInfo v-if="tab === 'info'" :part="part" />
        <EnginePartShowTabPhotos
          v-else-if="tab === 'photos'"
          :boat="boat"
          :engine="engine"
          :part="part"
          :can-manage="canManage"
        />
        <EnginePartShowTabDocuments
          v-else-if="tab === 'documents'"
          :boat="boat"
          :engine="engine"
          :part="part"
          :can-manage="canManage"
        />
      </div>
    </Transition>

    <EnginePartModal
      v-if="canManage"
      v-model:open="isEditOpen"
      :boat-id="boat.id"
      :engine-id="engine.id"
      :editing-part="part"
    />
  </div>
</template>
