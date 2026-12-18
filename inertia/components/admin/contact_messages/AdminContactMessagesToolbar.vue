<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_CONTACT_MESSAGES_PATH, ADMIN_DASHBOARD_RECENT_DAYS } from '#shared/constants/admin'
import {
  ADMIN_CONTACT_MESSAGE_PERIODS,
  ADMIN_CONTACT_MESSAGE_STATUS_FILTERS,
  type AdminContactMessageFilters,
  type AdminContactMessagePeriod,
  type AdminContactMessageStatusFilter,
} from '#shared/types/admin'
import { CONTACT_SUBJECTS, type ContactSubject } from '#shared/types/contact'

/**
 * Recherche, filtres par statut (#1136), sujet et période de la liste
 * `/admin/contact-messages` (#1125). Sans statut choisi : les non archivés.
 */
const props = defineProps<{
  filters: AdminContactMessageFilters
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminContactMessageFilters>({
  filters: () => props.filters,
  apply: (next) =>
    visitList(ADMIN_CONTACT_MESSAGES_PATH, {
      q: next.q,
      subject: next.subject,
      period: next.period,
      status: next.status,
      page: next.page,
    }),
})

const subjectOptions = computed(() =>
  CONTACT_SUBJECTS.map((subject) => ({
    label: t(`admin.contactMessages.subjects.${subject}`),
    value: subject,
  }))
)

const periodOptions = computed(() =>
  ADMIN_CONTACT_MESSAGE_PERIODS.map((period) => ({
    label: t(`admin.contactMessages.periods.${period}`, {
      days: String(ADMIN_DASHBOARD_RECENT_DAYS),
    }),
    value: period,
  }))
)

const statusOptions = computed(() =>
  ADMIN_CONTACT_MESSAGE_STATUS_FILTERS.map((status) => ({
    label:
      status === 'all'
        ? t('admin.contactMessages.filters.allStatuses')
        : t(`admin.contactMessages.statuses.${status}`),
    value: status,
  }))
)

function onStatusChange(value: string | number) {
  update({ status: String(value) as AdminContactMessageStatusFilter | '', page: 1 })
}

function onSubjectChange(value: string | number) {
  update({ subject: String(value) as ContactSubject | '', page: 1 })
}

function onPeriodChange(value: string | number) {
  update({ period: String(value) as AdminContactMessagePeriod | '', page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-contact-messages-toolbar">
    <div class="md:col-span-4">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.contactMessages.filters.search')"
        :placeholder="t('admin.contactMessages.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.contactMessages.filters.status')"
        :model-value="filters.status"
        :options="statusOptions"
        allow-empty
        :placeholder="t('admin.contactMessages.filters.activeStatuses')"
        data-testid="admin-contact-messages-status-filter"
        @update:model-value="onStatusChange"
      />
    </div>
    <div class="md:col-span-3">
      <BaseSelect
        :label="t('admin.contactMessages.filters.subject')"
        :model-value="filters.subject"
        :options="subjectOptions"
        allow-empty
        :placeholder="t('admin.contactMessages.filters.allSubjects')"
        @update:model-value="onSubjectChange"
      />
    </div>
    <div class="md:col-span-3">
      <BaseSelect
        :label="t('admin.contactMessages.filters.period')"
        :model-value="filters.period"
        :options="periodOptions"
        allow-empty
        :placeholder="t('admin.contactMessages.filters.allPeriods')"
        @update:model-value="onPeriodChange"
      />
    </div>
  </div>
</template>
