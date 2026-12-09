<script setup lang="ts">
import { ref } from 'vue'
import { router } from '@inertiajs/vue3'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type {
  FeatureFlagKey,
  FeatureFlagOrganizationOption,
  FeatureFlagOverrideItem,
} from '#shared/types/feature_flag'

const props = defineProps<{
  flag: FeatureFlagKey
  overrides: FeatureFlagOverrideItem[]
  organizationResults: FeatureFlagOrganizationOption[]
  query: string
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()

const search = ref(props.query)
const baseUrl = () => `/admin/feature-flags/${props.flag}`

function runSearch() {
  router.get(
    baseUrl(),
    { q: search.value },
    {
      only: ['organizationResults', 'query'],
      preserveState: true,
      preserveScroll: true,
      replace: true,
    }
  )
}

function setOverride(organizationId: number, enabled: boolean) {
  router.put(`${baseUrl()}/overrides`, { organizationId, enabled }, { preserveScroll: true })
}

function removeOverride(organizationId: number) {
  router.delete(`${baseUrl()}/overrides/${organizationId}`, { preserveScroll: true })
}
</script>

<template>
  <BaseCard>
    <BaseHeading level="3">{{ t('admin.featureFlags.overrides.title') }}</BaseHeading>
    <p class="mt-1 text-sm text-fg-muted">{{ t('admin.featureFlags.overrides.help') }}</p>

    <p v-if="overrides.length === 0" class="mt-4 text-sm text-fg-muted">
      {{ t('admin.featureFlags.overrides.empty') }}
    </p>
    <ul v-else class="mt-4 divide-y divide-border" data-testid="feature-flag-overrides">
      <li
        v-for="override in overrides"
        :key="override.organizationId"
        class="flex items-center gap-3 py-3"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium text-fg">{{ override.organizationName }}</p>
          <p class="text-xs text-fg-subtle">
            {{ formatDateTime(override.updatedAt) }}
            <span v-if="override.updatedByEmail"> · {{ override.updatedByEmail }}</span>
          </p>
        </div>
        <BaseBadge :variant="override.enabled ? 'success' : 'danger'">
          {{
            t(
              override.enabled
                ? 'admin.featureFlags.overrides.forcedOn'
                : 'admin.featureFlags.overrides.forcedOff'
            )
          }}
        </BaseBadge>
        <BaseButton
          variant="ghost"
          size="sm"
          type="button"
          @click="removeOverride(override.organizationId)"
        >
          {{ t('admin.featureFlags.overrides.remove') }}
        </BaseButton>
      </li>
    </ul>

    <form class="mt-6 flex items-end gap-2" @submit.prevent="runSearch">
      <BaseInput
        v-model="search"
        class="flex-1"
        type="search"
        :label="t('admin.featureFlags.overrides.searchLabel')"
        :placeholder="t('admin.featureFlags.overrides.searchPlaceholder')"
      />
      <BaseButton variant="secondary" size="sm" type="submit">
        {{ t('admin.featureFlags.overrides.search') }}
      </BaseButton>
    </form>

    <p v-if="query && organizationResults.length === 0" class="mt-3 text-sm text-fg-muted">
      {{ t('admin.featureFlags.overrides.noResult') }}
    </p>
    <ul
      v-else-if="organizationResults.length > 0"
      class="mt-3 divide-y divide-border"
      data-testid="feature-flag-search-results"
    >
      <li v-for="org in organizationResults" :key="org.id" class="flex items-center gap-2 py-2">
        <span class="flex-1 truncate text-sm text-fg">{{ org.name }}</span>
        <BaseButton variant="secondary" size="sm" type="button" @click="setOverride(org.id, true)">
          {{ t('admin.featureFlags.overrides.forceOn') }}
        </BaseButton>
        <BaseButton variant="outline" size="sm" type="button" @click="setOverride(org.id, false)">
          {{ t('admin.featureFlags.overrides.forceOff') }}
        </BaseButton>
      </li>
    </ul>
  </BaseCard>
</template>
