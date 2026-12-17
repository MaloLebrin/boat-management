<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationFlagOverride } from '#shared/types/admin'

/** Exceptions de feature flags de l'organisation (#1123), vers l'écran flags (#1104). */
defineProps<{
  overrides: AdminOrganizationFlagOverride[]
}>()

const { t } = useT()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.show.flagOverrides') }}</h2>
    </template>
    <p v-if="overrides.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.organizations.show.noFlagOverrides') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="admin-organization-flags">
      <li
        v-for="override in overrides"
        :key="override.flag"
        class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
      >
        <Link
          route="admin.featureFlags.show"
          :params="{ flag: override.flag }"
          class="min-w-0 flex-1 truncate font-medium text-brand hover:underline"
        >
          {{ override.label }}
        </Link>
        <BaseBadge :variant="override.enabled ? 'success' : 'danger'">
          {{
            override.enabled
              ? t('admin.featureFlags.overrides.forcedOn')
              : t('admin.featureFlags.overrides.forcedOff')
          }}
        </BaseBadge>
      </li>
    </ul>
  </BaseCard>
</template>
