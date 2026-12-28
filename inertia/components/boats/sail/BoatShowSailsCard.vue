<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Form } from '@adonisjs/inertia/vue'
import { PencilSquareIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseModal from '~/components/base/BaseModal.vue'
import EquipmentAddTaskButton from '~/components/boats/maintenance/EquipmentAddTaskButton.vue'
import EquipmentReportIncidentButton from '~/components/boats/incidents/EquipmentReportIncidentButton.vue'
import type { BoatShowSail } from '~/types/boat_show'
import BoatEquipmentSailFields from './BoatEquipmentSailFields.vue'
import TagList from '~/components/tags/TagList.vue'
import { useT } from '~/composables/use_t'
import { useDateFormat } from '~/composables/use_date_format'
import { sailMaterialLabel, sailTypeLabel } from '~/utils/boat_enum_labels'
import type { IncidentTargetRef } from '#shared/types/incident'
import type { TaskEquipmentRef } from '#shared/types/maintenance'
import { equipmentStatusVariant } from '~/utils/status_variants'

withDefaults(
  defineProps<{
    boatId: number
    sails: BoatShowSail[]
    canManage: boolean
    canAddTask?: boolean
    canReportIncident?: boolean
  }>(),
  { canAddTask: false, canReportIncident: false }
)

defineEmits<{
  (e: 'addTask', equipment: TaskEquipmentRef): void
  (e: 'reportIncident', target: IncidentTargetRef): void
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const isCreateOpen = ref(false)
</script>

<template>
  <BaseCard padded>
    <template #header>
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm font-semibold text-fg">{{ t('boats.sails.title') }}</p>
        <BaseButton
          v-if="canManage"
          variant="secondary"
          size="sm"
          type="button"
          :aria-label="t('boats.sails.addSail')"
          @click="isCreateOpen = true"
        >
          {{ t('boats.sails.addSail') }}
        </BaseButton>
      </div>
    </template>
    <div v-if="sails.length === 0" class="text-sm text-fg-muted">
      {{ t('boats.sails.noSails') }}
    </div>
    <ul v-else class="space-y-3 text-sm">
      <li
        v-for="s in sails"
        :key="s.id"
        class="rounded-(--radius-control) border border-border bg-surface-muted/40 p-4"
      >
        <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <p class="truncate text-sm font-semibold text-fg">
                {{ sailTypeLabel(t, s.sailType) }}
              </p>
              <BaseBadge v-if="s.material" variant="neutral">
                {{ sailMaterialLabel(t, s.material) }}
              </BaseBadge>
              <BaseBadge :variant="equipmentStatusVariant(s.status)">
                {{ t(`equipment.status.${s.status}`) }}
              </BaseBadge>
            </div>

            <div class="mt-2 flex flex-wrap gap-2 text-xs text-fg-subtle">
              <span
                v-if="s.areaM2 !== null"
                class="rounded-full bg-surface-elevated px-2 py-1 ring-1 ring-border"
              >
                {{ s.areaM2 }} m²
              </span>
              <span
                v-if="s.reefPoints !== null"
                class="rounded-full bg-surface-elevated px-2 py-1 ring-1 ring-border"
              >
                {{ t('boats.sails.reef') }} {{ s.reefPoints }}
              </span>
            </div>

            <TagList :tags="s.tags" class="mt-2" />

            <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-subtle">
              <span v-if="s.manufacturedAt"
                >{{ t('boats.sails.mfg') }} {{ formatDate(s.manufacturedAt) }}</span
              >
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 md:justify-end">
            <EquipmentAddTaskButton
              v-if="canAddTask"
              :equipment="{ type: 'sail', id: s.id }"
              @add-task="$emit('addTask', $event)"
            />
            <EquipmentReportIncidentButton
              v-if="canReportIncident"
              :target="{ type: 'sail', id: s.id }"
              @report-incident="$emit('reportIncident', $event)"
            />
            <BaseButton
              variant="ghost"
              size="sm"
              route="boats.sails.show"
              :params="{ boatId, sailId: s.id }"
            >
              {{ t('boats.sails.viewDetail') }}
            </BaseButton>
            <template v-if="canManage">
              <Link :href="`/boats/${boatId}/sails/${s.id}/edit`">
                <BaseButton
                  variant="secondary"
                  size="sm"
                  type="button"
                  :aria-label="t('common.edit')"
                >
                  <PencilSquareIcon class="w-4 h-4" />
                </BaseButton>
              </Link>
              <Form
                :action="{ url: `/boats/${boatId}/sails/${s.id}`, method: 'delete' }"
                #default="{ processing }"
                class="inline"
              >
                <BaseButton
                  type="submit"
                  variant="danger"
                  size="sm"
                  :disabled="processing"
                  :aria-label="t('common.delete')"
                >
                  <TrashIcon class="w-4 h-4 text-danger-strong" />
                </BaseButton>
              </Form>
            </template>
          </div>
        </div>
      </li>
    </ul>

    <BaseModal
      v-model:open="isCreateOpen"
      :title="t('boats.sails.modal.title')"
      :close-label="t('common.close')"
    >
      <Form
        :action="{ url: `/boats/${boatId}/sails`, method: 'post' }"
        @success="isCreateOpen = false"
        class="space-y-4"
        #default="{ processing, errors }"
      >
        <BoatEquipmentSailFields :errors="errors" />
        <div class="flex items-center justify-end gap-2 pt-2">
          <BaseButton variant="ghost" type="button" @click="isCreateOpen = false">{{
            t('boats.sails.modal.cancel')
          }}</BaseButton>
          <BaseButton type="submit" :disabled="processing">{{
            t('boats.sails.modal.submit')
          }}</BaseButton>
        </div>
      </Form>
    </BaseModal>
  </BaseCard>
</template>
