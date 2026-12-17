<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_ORGANIZATIONS_PATH } from '#shared/constants/admin'
import type { AdminOrganizationDeletionFilter, AdminOrganizationFilters } from '#shared/types/admin'
import type { PlanTier } from '#shared/types/plan'

/** Recherche et filtres de la liste `/admin/organizations` (#1123). */
const props = defineProps<{
  filters: AdminOrganizationFilters
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminOrganizationFilters>({
  filters: () => props.filters,
  apply: (next) =>
    visitList(ADMIN_ORGANIZATIONS_PATH, {
      q: next.q,
      plan: next.plan,
      deletion: next.deletion,
      page: next.page,
    }),
})

const planOptions = computed(() =>
  (['starter', 'pro', 'enterprise'] as const).map((plan) => ({
    label: t(`settings.billing.planName.${plan}`),
    value: plan,
  }))
)

const deletionOptions = computed(() => [
  { label: t('admin.organizations.filters.deletionPending'), value: 'pending' },
  { label: t('admin.organizations.filters.deletionNone'), value: 'none' },
])

function onPlanChange(value: string | number) {
  update({ plan: String(value) as PlanTier | '', page: 1 })
}

function onDeletionChange(value: string | number) {
  update({ deletion: String(value) as AdminOrganizationDeletionFilter, page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-organizations-toolbar">
    <div class="md:col-span-6">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.organizations.filters.search')"
        :placeholder="t('admin.organizations.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
      />
    </div>
    <div class="md:col-span-3">
      <BaseSelect
        :label="t('admin.organizations.filters.plan')"
        :model-value="filters.plan"
        :options="planOptions"
        allow-empty
        :placeholder="t('admin.organizations.filters.allPlans')"
        @update:model-value="onPlanChange"
      />
    </div>
    <div class="md:col-span-3">
      <BaseSelect
        :label="t('admin.organizations.filters.deletion')"
        :model-value="filters.deletion"
        :options="deletionOptions"
        allow-empty
        :placeholder="t('admin.organizations.filters.deletionAll')"
        @update:model-value="onDeletionChange"
      />
    </div>
  </div>
</template>
