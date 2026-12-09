<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { ApiTokenRow } from '#shared/types/public_api'

defineProps<{ tokens: ApiTokenRow[] }>()

const { t } = useT()
const { formatDate, formatDateTime } = useDateFormat()

const revoking = ref<ApiTokenRow | null>(null)

function revoke() {
  if (!revoking.value) return
  router.delete(`/settings/api/tokens/${revoking.value.id}`, {
    preserveScroll: true,
    onFinish: () => (revoking.value = null),
  })
}
</script>

<template>
  <BaseEmptyState
    v-if="tokens.length === 0"
    :title="t('settings.api.empty.title')"
    :description="t('settings.api.empty.description')"
  />

  <BaseCard v-else class="overflow-x-auto p-0" data-testid="api-token-list">
    <table class="w-full text-sm">
      <thead>
        <tr class="border-b border-border">
          <th class="px-4 py-3 text-left font-medium text-fg-muted">
            {{ t('settings.api.columns.name') }}
          </th>
          <th class="px-4 py-3 text-left font-medium text-fg-muted">
            {{ t('settings.api.columns.scopes') }}
          </th>
          <th class="px-4 py-3 text-left font-medium text-fg-muted">
            {{ t('settings.api.columns.lastUsed') }}
          </th>
          <th class="px-4 py-3 text-left font-medium text-fg-muted">
            {{ t('settings.api.columns.expires') }}
          </th>
          <th class="px-4 py-3" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="token in tokens" :key="token.id" class="border-b border-border last:border-0">
          <td class="px-4 py-3">
            <p class="font-medium text-fg">{{ token.name }}</p>
            <p v-if="token.createdAt" class="text-xs text-fg-subtle">
              {{
                t('settings.api.createdBy', {
                  date: formatDate(token.createdAt),
                  name: token.createdByName ?? t('settings.api.unknownCreator'),
                })
              }}
            </p>
          </td>
          <td class="px-4 py-3">
            <div class="flex flex-wrap gap-1">
              <BaseBadge v-for="scope in token.scopes" :key="scope" variant="neutral">
                {{ scope }}
              </BaseBadge>
            </div>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            {{ token.lastUsedAt ? formatDateTime(token.lastUsedAt) : t('settings.api.neverUsed') }}
          </td>
          <td class="px-4 py-3">
            <BaseBadge v-if="token.expired" variant="warning">
              {{ t('settings.api.expired') }}
            </BaseBadge>
            <span v-else class="text-fg-muted">
              {{ token.expiresAt ? formatDate(token.expiresAt) : t('settings.api.noExpiry') }}
            </span>
          </td>
          <td class="px-4 py-3 text-right">
            <BaseButton type="button" variant="danger" size="sm" @click="revoking = token">
              {{ t('settings.api.revoke') }}
            </BaseButton>
          </td>
        </tr>
      </tbody>
    </table>
  </BaseCard>

  <BaseConfirmModal
    :open="revoking !== null"
    :title="t('settings.api.revokeTitle')"
    :message="t('settings.api.revokeMessage', { name: revoking?.name ?? '' })"
    :confirm-label="t('settings.api.revoke')"
    @update:open="(value: boolean) => !value && (revoking = null)"
    @confirm="revoke"
  />
</template>
