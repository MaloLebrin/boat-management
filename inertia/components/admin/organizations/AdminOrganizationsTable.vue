<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useByteFormat } from '~/composables/use_byte_format'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationRow } from '#shared/types/admin'

/** Tableau de la liste `/admin/organizations` (#1123). */
defineProps<{
  organizations: AdminOrganizationRow[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatNumber } = useNumberFormat()
const { formatStorageSize } = useByteFormat()
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-organizations-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.organizations.columns.name') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.organizations.columns.plan') }}</th>
          <th scope="col" class="px-4 py-3">
            {{ t('admin.organizations.columns.subscription') }}
          </th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.organizations.columns.members') }}
          </th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.organizations.columns.boats') }}
          </th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.organizations.columns.storage') }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t('admin.organizations.columns.createdAt') }}</th>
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
            <p class="text-xs text-fg-subtle">{{ organization.slug }}</p>
            <BaseBadge
              v-if="organization.deletionRequestedAt"
              variant="danger"
              class="mt-1"
              data-testid="admin-organization-pending-deletion"
            >
              {{ t('admin.organizations.pendingDeletion') }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3">
            <BaseBadge variant="neutral">
              {{ t(`settings.billing.planName.${organization.plan}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            {{
              organization.subscriptionStatus
                ? t(`settings.billing.subscription.status.${organization.subscriptionStatus}`)
                : t('admin.organizations.noSubscription')
            }}
          </td>
          <td class="px-4 py-3 text-right tabular-nums">
            {{ formatNumber(organization.memberCount) }}
          </td>
          <td class="px-4 py-3 text-right tabular-nums">
            {{ formatNumber(organization.boatCount) }}
          </td>
          <td class="px-4 py-3 text-right tabular-nums">
            {{ formatStorageSize(organization.storageUsedBytes) }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDate(organization.createdAt) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
