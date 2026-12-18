<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminUserRow } from '#shared/types/admin'

/** Tableau de la liste `/admin/users` (#1124). */
defineProps<{
  users: AdminUserRow[]
}>()

const { t } = useT()
const { formatDate, formatDateTime } = useDateFormat()
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-users-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.users.columns.name') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.users.columns.email') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.users.columns.organizations') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.users.columns.lastLoginAt') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.users.columns.createdAt') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-for="user in users" :key="user.id" :data-testid="`admin-user-row-${user.id}`">
          <td class="px-4 py-3">
            <Link
              route="admin.users.show"
              :params="{ id: user.id }"
              class="font-medium text-brand hover:underline"
            >
              {{ user.fullName ?? t('settings.members.noName') }}
            </Link>
            <div class="mt-1 flex flex-wrap gap-1">
              <BaseBadge v-if="user.twoFactorEnabled" variant="success">
                {{ t('admin.users.badges.twoFactor') }}
              </BaseBadge>
              <BaseBadge v-if="user.hasSso" variant="info">
                {{ t('admin.users.badges.sso') }}
              </BaseBadge>
              <BaseBadge v-if="user.isPlatformAdmin" variant="warning">
                {{ t('admin.users.badges.platformAdmin') }}
              </BaseBadge>
              <BaseBadge v-if="user.anonymizedAt" variant="danger">
                {{ t('admin.users.badges.anonymized') }}
              </BaseBadge>
              <BaseBadge v-if="user.suspendedAt" variant="danger">
                {{ t('admin.users.badges.suspended') }}
              </BaseBadge>
              <BaseBadge
                v-if="user.deletionScheduledFor"
                variant="warning"
                :data-testid="`admin-user-deletion-badge-${user.id}`"
              >
                {{
                  t('admin.users.badges.deletionScheduled', {
                    date: formatDate(user.deletionScheduledFor),
                  })
                }}
              </BaseBadge>
            </div>
          </td>
          <td class="px-4 py-3 break-all text-fg-muted">{{ user.email }}</td>
          <td class="px-4 py-3">
            <span v-if="user.organizations.length === 0" class="text-fg-subtle">
              {{ t('admin.users.noOrganization') }}
            </span>
            <ul v-else class="space-y-0.5">
              <li v-for="organization in user.organizations" :key="organization.id">
                <Link
                  route="admin.organizations.show"
                  :params="{ id: organization.id }"
                  class="text-brand hover:underline"
                >
                  {{ organization.name }}
                </Link>
              </li>
            </ul>
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{
              user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t('admin.users.neverLoggedIn')
            }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDate(user.createdAt) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
