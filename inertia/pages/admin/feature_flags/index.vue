<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import AdminShell from '~/components/admin/AdminShell.vue'
import { Head } from '@inertiajs/vue3'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import FeatureFlagStateBadge from '~/components/admin/FeatureFlagStateBadge.vue'
import { Link } from '@adonisjs/inertia/vue'
import { useT } from '~/composables/use_t'
import type { FeatureFlagsIndexProps } from '#shared/types/feature_flag'

defineProps<FeatureFlagsIndexProps>()

const { t } = useT()
</script>

<template>
  <Head :title="t('admin.featureFlags.title')" />
  <AdminShell>
    <div class="max-w-4xl space-y-6">
      <header>
        <BaseHeading level="1">{{ t('admin.featureFlags.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted">{{ t('admin.featureFlags.intro') }}</p>
      </header>

      <BaseCard>
        <ul class="divide-y divide-border" data-testid="feature-flag-list">
          <li v-for="flag in flags" :key="flag.key" class="flex items-start gap-4 py-4">
            <div class="min-w-0 flex-1">
              <Link
                :href="`/admin/feature-flags/${flag.key}`"
                class="font-medium text-brand hover:underline"
              >
                {{ flag.label }}
              </Link>
              <p class="mt-0.5 text-sm text-fg-muted">{{ flag.description }}</p>
              <p v-if="flag.overrideCount > 0" class="mt-1 text-xs text-fg-subtle">
                {{ t('admin.featureFlags.overrideCount', { count: String(flag.overrideCount) }) }}
                <span v-if="flag.forcedOnCount > 0" class="text-warning">
                  ·
                  {{ t('admin.featureFlags.forcedOnCount', { count: String(flag.forcedOnCount) }) }}
                </span>
              </p>
            </div>
            <FeatureFlagStateBadge
              :global-enabled="flag.globalEnabled"
              :default-enabled="flag.defaultEnabled"
            />
          </li>
        </ul>
      </BaseCard>
    </div>
  </AdminShell>
</template>
