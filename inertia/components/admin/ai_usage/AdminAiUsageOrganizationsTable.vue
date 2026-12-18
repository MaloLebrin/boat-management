<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { AI_PROVIDER_LABELS } from '#shared/types/ai'
import type { AdminAiUsageOrganizationRow } from '#shared/types/admin'

/** Classement des organisations par tokens consommés, `/admin/ai-usage` (#1126). */
defineProps<{
  organizations: AdminAiUsageOrganizationRow[]
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()
const { formatDate } = useDateFormat()

/**
 * 80 % : seuil de la notification au client ; 100 % : quota atteint. Seuls
 * les tokens payés par la plateforme comptent : le BYOK est hors quota (#1132).
 */
function shareVariant(share: number): 'neutral' | 'warning' | 'danger' {
  if (share >= 1) return 'danger'
  if (share >= 0.8) return 'warning'
  return 'neutral'
}

/** Arrondi vers le bas : « 100 % » n'apparaît qu'une fois le quota atteint. */
function shareLabel(share: number): string {
  return formatNumber(Math.floor(share * 100) / 100, { style: 'percent' })
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-ai-usage-organizations">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.aiUsage.columns.organization') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.aiUsage.columns.plan') }}</th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.aiUsage.columns.tokens') }}
          </th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.aiUsage.columns.quota') }}
          </th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.aiUsage.columns.share') }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t('admin.aiUsage.columns.provider') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-for="organization in organizations" :key="organization.id">
          <td class="px-4 py-3">
            <Link
              route="admin.organizations.show"
              :params="{ id: organization.id }"
              class="font-medium text-brand hover:underline"
            >
              {{ organization.name }}
            </Link>
          </td>
          <td class="px-4 py-3">
            <BaseBadge variant="neutral">
              {{ t(`settings.billing.planName.${organization.plan}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 text-right tabular-nums">
            {{ formatNumber(organization.tokensUsed) }}
            <span
              v-if="organization.byokTokensUsed > 0"
              class="block text-xs text-fg-muted"
              data-testid="admin-ai-usage-byok-tokens"
            >
              {{
                t('admin.aiUsage.byokTokens', {
                  count: formatNumber(organization.byokTokensUsed),
                })
              }}
            </span>
          </td>
          <td class="px-4 py-3 text-right text-fg-muted tabular-nums">
            {{
              organization.quota === null
                ? t('admin.aiUsage.unlimited')
                : formatNumber(organization.quota)
            }}
            <span
              v-if="organization.quotaOverrideExpiresAt"
              class="block text-xs text-warning"
              data-testid="admin-ai-usage-quota-override"
            >
              {{
                t('admin.aiUsage.quotaOverride', {
                  date: formatDate(organization.quotaOverrideExpiresAt),
                })
              }}
            </span>
          </td>
          <td class="px-4 py-3 text-right" data-testid="admin-ai-usage-share">
            <BaseBadge
              v-if="organization.quotaShare !== null"
              :variant="shareVariant(organization.quotaShare)"
            >
              {{ shareLabel(organization.quotaShare) }}
            </BaseBadge>
            <span v-else class="text-fg-subtle">—</span>
          </td>
          <td class="px-4 py-3 text-fg-muted" data-testid="admin-ai-usage-provider">
            {{
              organization.byokProvider === null
                ? t('admin.aiUsage.platformKey')
                : t('admin.aiUsage.byok', {
                    provider: AI_PROVIDER_LABELS[organization.byokProvider],
                  })
            }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
