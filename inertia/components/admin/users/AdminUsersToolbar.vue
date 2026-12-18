<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import type {
  AdminUserAnonymizedFilter,
  AdminUserFilters,
  AdminUserFlagFilter,
} from '#shared/types/admin'

/** Recherche et filtres de la liste `/admin/users` (#1124, suspendus #1135). */
const props = defineProps<{
  filters: AdminUserFilters
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminUserFilters>({
  filters: () => props.filters,
  apply: (next) =>
    visitList(ADMIN_USERS_PATH, {
      q: next.q,
      twoFactor: next.twoFactor,
      sso: next.sso,
      platformAdmin: next.platformAdmin,
      suspended: next.suspended,
      anonymized: next.anonymized,
      page: next.page,
    }),
})

type FlagKey = 'twoFactor' | 'sso' | 'platformAdmin' | 'suspended'

const flagOptions = computed(() => [
  { label: t('admin.users.filters.yes'), value: 'yes' },
  { label: t('admin.users.filters.no'), value: 'no' },
])

const flagSelects = computed(() =>
  (['twoFactor', 'sso', 'platformAdmin', 'suspended'] as const).map((key) => ({
    key,
    label: t(`admin.users.filters.${key}`),
  }))
)

const anonymizedOptions = computed(() => [
  { label: t('admin.users.filters.anonymizedInclude'), value: 'include' },
  { label: t('admin.users.filters.anonymizedOnly'), value: 'only' },
])

function onFlagChange(key: FlagKey, value: string | number) {
  update({ [key]: String(value) as AdminUserFlagFilter, page: 1 })
}

function onAnonymizedChange(value: string | number) {
  update({ anonymized: String(value) as AdminUserAnonymizedFilter, page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-users-toolbar">
    <div class="md:col-span-4">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.users.filters.search')"
        :placeholder="t('admin.users.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
      />
    </div>
    <div v-for="select in flagSelects" :key="select.key" class="md:col-span-2">
      <BaseSelect
        :label="select.label"
        :model-value="filters[select.key]"
        :options="flagOptions"
        allow-empty
        :placeholder="t('admin.users.filters.all')"
        @update:model-value="(value: string | number) => onFlagChange(select.key, value)"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.users.filters.anonymized')"
        :model-value="filters.anonymized"
        :options="anonymizedOptions"
        allow-empty
        :placeholder="t('admin.users.filters.anonymizedExcluded')"
        @update:model-value="onAnonymizedChange"
      />
    </div>
  </div>
</template>
