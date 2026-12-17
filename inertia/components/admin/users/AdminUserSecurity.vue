<script setup lang="ts">
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminUserDetail } from '#shared/types/admin'

/** 2FA, SSO, sessions et accès plateforme, fiche `/admin/users/:id` (#1124). */
const props = defineProps<{
  user: AdminUserDetail
}>()

const { t } = useT()
const { formatDate, formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()

const rows = computed(() => {
  const user = props.user
  return [
    {
      key: 'twoFactor',
      label: t('admin.users.show.twoFactor'),
      value: user.twoFactorEnabled ? t('admin.users.show.enabled') : t('admin.users.show.disabled'),
    },
    {
      key: 'activeSessions',
      label: t('admin.users.show.activeSessions'),
      value: formatNumber(user.sessions.active),
    },
    {
      key: 'lastSeenAt',
      label: t('admin.users.show.lastSeenAt'),
      value: user.sessions.lastSeenAt
        ? formatDateTime(user.sessions.lastSeenAt)
        : t('admin.users.show.none'),
    },
  ]
})
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.show.security') }}</h2>
    </template>
    <dl class="divide-y divide-border text-sm" data-testid="admin-user-security">
      <div v-for="row in rows" :key="row.key" class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ row.label }}</dt>
        <dd class="text-right font-medium text-fg">{{ row.value }}</dd>
      </div>
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ t('admin.users.show.ssoIdentities') }}</dt>
        <dd class="text-right font-medium text-fg" data-testid="admin-user-sso">
          <span v-if="user.ssoIdentities.length === 0">
            {{ t('admin.users.show.noSsoIdentities') }}
          </span>
          <ul v-else class="space-y-0.5">
            <li v-for="identity in user.ssoIdentities" :key="identity.provider">
              {{ t(`admin.users.show.providers.${identity.provider}`) }}
              <span class="text-xs font-normal text-fg-subtle">
                {{ t('admin.users.show.ssoLinkedAt', { date: formatDate(identity.linkedAt) }) }}
              </span>
            </li>
          </ul>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">
          {{ t('admin.users.show.platformAdmin') }}
          <p class="text-xs text-fg-subtle">{{ t('admin.users.show.platformAdminHint') }}</p>
        </dt>
        <dd class="text-right" data-testid="admin-user-platform-admin">
          <BaseBadge :variant="user.isPlatformAdmin ? 'warning' : 'neutral'">
            {{ user.isPlatformAdmin ? t('admin.users.show.yes') : t('admin.users.show.no') }}
          </BaseBadge>
        </dd>
      </div>
    </dl>
  </BaseCard>
</template>
