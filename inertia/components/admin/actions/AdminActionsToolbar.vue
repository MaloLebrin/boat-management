<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_ACTIONS_PATH } from '#shared/constants/admin'
import {
  PLATFORM_ADMIN_ACTIONS,
  type AdminActionFilterOption,
  type AdminActionFilters,
  type PlatformAdminActionType,
} from '#shared/types/admin'

/** Filtres par admin, par action et par organisation du journal `/admin/actions` (#1127). */
const props = defineProps<{
  filters: AdminActionFilters
  admins: AdminActionFilterOption[]
  organizations: AdminActionFilterOption[]
}>()

const { t } = useT()

const actionOptions = computed(() =>
  PLATFORM_ADMIN_ACTIONS.map((action) => ({
    label: t(`admin.actions.types.${action}`),
    value: action,
  }))
)

function toOptions(options: AdminActionFilterOption[]) {
  return options.map((option) => ({ label: option.label, value: option.id }))
}

function apply(partial: Partial<AdminActionFilters>) {
  visitList(ADMIN_ACTIONS_PATH, { ...props.filters, ...partial, page: 1 })
}

function toId(value: string | number): number | null {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

function onAdminChange(value: string | number) {
  apply({ admin: toId(value) })
}

function onActionChange(value: string | number) {
  apply({ action: String(value) as PlatformAdminActionType | '' })
}

function onOrganizationChange(value: string | number) {
  apply({ organization: toId(value) })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-3 md:items-end" data-testid="admin-actions-toolbar">
    <BaseSelect
      :label="t('admin.actions.filters.admin')"
      :model-value="filters.admin ?? ''"
      :options="toOptions(admins)"
      allow-empty
      :placeholder="t('admin.actions.filters.allAdmins')"
      @update:model-value="onAdminChange"
    />
    <BaseSelect
      :label="t('admin.actions.filters.action')"
      :model-value="filters.action"
      :options="actionOptions"
      allow-empty
      :placeholder="t('admin.actions.filters.allActions')"
      @update:model-value="onActionChange"
    />
    <BaseSelect
      :label="t('admin.actions.filters.organization')"
      :model-value="filters.organization ?? ''"
      :options="toOptions(organizations)"
      allow-empty
      :placeholder="t('admin.actions.filters.allOrganizations')"
      @update:model-value="onOrganizationChange"
    />
  </div>
</template>
