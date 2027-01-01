<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { ADMIN_DATA_TRANSFERS_PATH } from '#shared/constants/admin'
import type {
  AdminActionRow,
  PlatformAdminActionValue,
  PlatformAdminTargetType,
} from '#shared/types/admin'
import { isContactMessageStatus } from '#shared/types/contact'
import { isImpersonationEndReason } from '#shared/types/impersonation'
import { isOrgRole } from '#shared/types/organization'
import { isPlanTier } from '#shared/types/plan'
import { useNumberFormat } from '~/composables/use_number_format'

/** Tableau du journal `/admin/actions` (#1127) : chaque cible renvoie vers son écran. */
defineProps<{
  actions: AdminActionRow[]
}>()

const { t } = useT()
const { formatDateTime, formatDate } = useDateFormat()
const { formatNumber } = useNumberFormat()

/** Horodatage ISO 8601 (date de suspension, #1135) : affiché comme une date. */
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function formatValue(value: PlatformAdminActionValue, targetType: PlatformAdminTargetType): string {
  if (value === null) return t('admin.actions.values.none')
  if (typeof value === 'boolean') {
    return t(value ? 'admin.actions.values.enabled' : 'admin.actions.values.disabled')
  }
  // Statut d'un message de contact (#1136).
  if (targetType === 'contactMessage' && isContactMessageStatus(value))
    return t(`admin.contactMessages.statuses.${value}`)
  // État d'un import ou d'un export relancé (#1365).
  if ((targetType === 'dataImport' || targetType === 'dataExport') && typeof value === 'string')
    return t(`admin.dataTransfers.states.${value}`)
  // Raison de la fin d'une impersonation (#1141).
  if (targetType === 'user' && isImpersonationEndReason(value))
    return t(`admin.actions.impersonationEndReasons.${value}`)
  // Rôle avant / après un transfert de propriété, plafond de tokens (#1140).
  if (targetType === 'organization' && isOrgRole(value)) return t(`settings.members.roles.${value}`)
  // Plan avant / après une offre ou un changement de plan.
  if (targetType === 'organization' && isPlanTier(value))
    return t(`settings.billing.planName.${value}`)
  if (typeof value === 'number') return formatNumber(value)
  if (typeof value === 'string' && ISO_DATETIME.test(value)) return formatDateTime(value)
  return String(value)
}

/** Champs changés, nommés par le vocabulaire de la cible. */
function fieldLabels({ targetType, metadata }: AdminActionRow): string {
  const scope = targetType === 'catalogEntry' ? 'catalogs' : 'announcements'
  return (metadata.fields ?? []).map((field) => t(`admin.${scope}.fields.${field}`)).join(', ')
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-actions-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.date') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.admin') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.action') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.target') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.organization') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.change') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.actions.columns.ip') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr
          v-for="action in actions"
          :key="action.id"
          :data-testid="`admin-action-row-${action.id}`"
        >
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDateTime(action.createdAt) }}
          </td>
          <td class="px-4 py-3">
            <Link
              route="admin.users.show"
              :params="{ id: action.adminUserId }"
              class="break-all text-brand hover:underline"
            >
              {{
                action.adminEmail ??
                t('admin.actions.deletedAdmin', { id: String(action.adminUserId) })
              }}
            </Link>
          </td>
          <td class="px-4 py-3">
            <BaseBadge variant="info">{{ t(`admin.actions.types.${action.action}`) }}</BaseBadge>
          </td>
          <td class="px-4 py-3">
            <Link
              v-if="action.targetType === 'featureFlag'"
              route="admin.featureFlags.show"
              :params="{ flag: action.targetId }"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'contactMessage'"
              route="admin.contactMessages.show"
              :params="{ id: action.targetId }"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'organization'"
              route="admin.organizations.show"
              :params="{ id: action.targetId }"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'user'"
              route="admin.users.show"
              :params="{ id: action.targetId }"
              class="font-medium break-all text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'simulatorLeads'"
              route="admin.simulatorLeads.index"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'catalogEntry' && action.metadata.catalog"
              route="admin.catalogs.edit"
              :params="{ kind: action.metadata.catalog, id: action.targetId }"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'dataImport' || action.targetType === 'dataExport'"
              :href="`${ADMIN_DATA_TRANSFERS_PATH}?kind=${
                action.targetType === 'dataImport' ? 'import' : 'export'
              }`"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
            <Link
              v-else-if="action.targetType === 'announcement'"
              route="admin.announcements.index"
              class="font-medium text-brand hover:underline"
            >
              {{ action.targetLabel }}
            </Link>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            <template v-if="action.organizationId === null">
              {{ t('admin.actions.values.none') }}
            </template>
            <Link
              v-else-if="action.organizationName !== null"
              route="admin.organizations.show"
              :params="{ id: action.organizationId }"
              class="text-brand hover:underline"
            >
              {{ action.organizationName }}
            </Link>
            <template v-else>
              {{ t('admin.actions.deletedOrganization', { id: String(action.organizationId) }) }}
            </template>
          </td>
          <td class="px-4 py-3 whitespace-nowrap" data-testid="admin-action-change">
            <!-- Un export n'a ni avant ni après : son nombre de lignes (#1335). -->
            <template v-if="action.metadata.count !== undefined">
              {{
                t('admin.actions.rows', {
                  count: String(action.metadata.count),
                  formatted: formatNumber(action.metadata.count),
                })
              }}
            </template>
            <!-- Entrée de référentiel (#1362) : ses champs corrigés, et son nom s'il a changé. -->
            <template v-else-if="action.targetType === 'catalogEntry' && action.metadata.fields">
              {{ t('admin.actions.changedFields', { fields: fieldLabels(action) }) }}
              <span
                v-if="action.metadata.before !== action.metadata.after"
                class="block text-xs text-fg-muted"
              >
                {{ action.metadata.before }} → {{ action.metadata.after }}
              </span>
            </template>
            <template v-else>
              {{ formatValue(action.metadata.before, action.targetType) }} →
              {{ formatValue(action.metadata.after, action.targetType) }}
            </template>
            <!-- Annonce modifiée : les champs changés (#1364). -->
            <span
              v-if="action.targetType === 'announcement' && action.metadata.fields"
              class="block text-xs text-fg-muted"
            >
              {{ t('admin.actions.changedFields', { fields: fieldLabels(action) }) }}
            </span>
            <!-- Offre du back-office : module concerné, durée en mois. -->
            <span v-if="action.metadata.module" class="block text-xs text-fg-muted">
              {{ t(`admin.organizations.modules.${action.metadata.module}`) }}
            </span>
            <span
              v-if="action.metadata.offeredMonths !== undefined"
              class="block text-xs text-fg-muted"
            >
              {{
                action.metadata.offeredMonths === null
                  ? t('admin.organizations.subscription.forever')
                  : t('admin.organizations.subscription.months', {
                      count: String(action.metadata.offeredMonths),
                    })
              }}
            </span>
            <span v-if="action.metadata.expiresAt" class="block text-xs text-fg-muted">
              {{ t('admin.actions.until', { date: formatDate(action.metadata.expiresAt) }) }}
            </span>
            <Link
              v-if="action.metadata.userId !== undefined"
              route="admin.users.show"
              :params="{ id: action.metadata.userId }"
              class="block text-xs text-brand hover:underline"
            >
              {{ t('admin.actions.member', { id: String(action.metadata.userId) }) }}
            </Link>
          </td>
          <td class="px-4 py-3 font-mono text-xs text-fg-muted">
            {{ action.ipAddress ?? t('admin.actions.values.none') }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
