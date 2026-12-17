<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_CONTACT_MESSAGES_PATH } from '#shared/constants/admin'
import type { AdminContactMessageFilters } from '#shared/types/admin'
import { CONTACT_SUBJECTS, type ContactSubject } from '#shared/types/contact'

/** Recherche et filtre par sujet de la liste `/admin/contact-messages` (#1125). */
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
      page: next.page,
    }),
})

const subjectOptions = computed(() =>
  CONTACT_SUBJECTS.map((subject) => ({
    label: t(`admin.contactMessages.subjects.${subject}`),
    value: subject,
  }))
)

function onSubjectChange(value: string | number) {
  update({ subject: String(value) as ContactSubject | '', page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-contact-messages-toolbar">
    <div class="md:col-span-6">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.contactMessages.filters.search')"
        :placeholder="t('admin.contactMessages.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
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
  </div>
</template>
