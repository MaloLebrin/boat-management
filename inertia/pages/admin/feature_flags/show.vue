<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { ref } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import { Head, router } from '@inertiajs/vue3'
import BaseBreadcrumb from '~/components/base/BaseBreadcrumb.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import FeatureFlagOverrides from '~/components/admin/FeatureFlagOverrides.vue'
import FeatureFlagStateBadge from '~/components/admin/FeatureFlagStateBadge.vue'
import { useT } from '~/composables/use_t'
import type { FeatureFlagShowProps } from '#shared/types/feature_flag'

const props = defineProps<FeatureFlagShowProps>()

const { t } = useT()

const baseUrl = () => `/admin/feature-flags/${props.flag.key}`
const confirmOpen = ref(false)

/** Le changement global touche toutes les organisations : il passe par une confirmation. */
function applyGlobal() {
  router.put(baseUrl(), { enabled: !props.flag.effectiveEnabled }, { preserveScroll: true })
}
</script>

<template>
  <Head :title="flag.label" />
  <AdminShell>
    <div class="max-w-4xl space-y-6">
      <BaseBreadcrumb
        :items="[
          { label: t('admin.featureFlags.title'), href: '/admin/feature-flags' },
          { label: flag.label },
        ]"
      />
      <header>
        <BaseHeading level="1">{{ flag.label }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted">{{ flag.description }}</p>
      </header>

      <BaseCard>
        <div class="flex items-center justify-between gap-4">
          <div>
            <BaseHeading level="3">{{ t('admin.featureFlags.global.title') }}</BaseHeading>
            <p class="mt-1 text-sm text-fg-muted">{{ t('admin.featureFlags.global.help') }}</p>
          </div>
          <div class="flex items-center gap-3">
            <FeatureFlagStateBadge
              :global-enabled="flag.globalEnabled"
              :default-enabled="flag.defaultEnabled"
            />
            <BaseButton
              :variant="flag.effectiveEnabled ? 'danger' : 'primary'"
              size="sm"
              type="button"
              data-testid="feature-flag-toggle-global"
              @click="confirmOpen = true"
            >
              {{
                t(
                  flag.effectiveEnabled
                    ? 'admin.featureFlags.global.disable'
                    : 'admin.featureFlags.global.enable'
                )
              }}
            </BaseButton>
          </div>
        </div>
        <p
          v-if="!flag.effectiveEnabled && flag.forcedOnCount > 0"
          class="mt-3 text-sm text-warning"
          data-testid="feature-flag-forced-on-warning"
        >
          {{
            t('admin.featureFlags.global.forcedOnWarning', { count: String(flag.forcedOnCount) })
          }}
        </p>
      </BaseCard>

      <FeatureFlagOverrides
        :flag="flag.key"
        :overrides="flag.overrides"
        :organization-results="organizationResults"
        :query="query"
      />

      <BaseConfirmModal
        v-model:open="confirmOpen"
        :title="
          t(
            flag.effectiveEnabled
              ? 'admin.featureFlags.confirm.disableTitle'
              : 'admin.featureFlags.confirm.enableTitle'
          )
        "
        :message="
          t(
            flag.effectiveEnabled
              ? 'admin.featureFlags.confirm.disableMessage'
              : 'admin.featureFlags.confirm.enableMessage'
          )
        "
        :confirm-label="t('admin.featureFlags.confirm.confirm')"
        @confirm="applyGlobal"
      />
    </div>
  </AdminShell>
</template>
