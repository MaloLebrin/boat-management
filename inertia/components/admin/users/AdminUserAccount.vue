<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminUserDetail } from '#shared/types/admin'

/** Compte et dernière connexion, fiche `/admin/users/:id` (#1124). */
const props = defineProps<{
  user: AdminUserDetail
}>()

const { t } = useT()
const { formatDate, formatDateTime } = useDateFormat()

const rows = computed(() => {
  const user = props.user
  const none = t('admin.users.show.none')
  return [
    { key: 'email', label: t('admin.users.show.email'), value: user.email },
    {
      key: 'emailVerified',
      label: t('admin.users.show.emailVerified'),
      value: user.emailVerifiedAt
        ? t('admin.users.show.verifiedAt', { date: formatDate(user.emailVerifiedAt) })
        : t('admin.users.show.no'),
    },
    { key: 'locale', label: t('admin.users.show.locale'), value: user.locale ?? none },
    {
      key: 'createdAt',
      label: t('admin.users.show.createdAt'),
      value: formatDate(user.createdAt),
    },
    {
      key: 'lastLoginAt',
      label: t('admin.users.show.lastLoginAt'),
      value: user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t('admin.users.neverLoggedIn'),
    },
  ]
})
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.show.account') }}</h2>
    </template>
    <dl class="divide-y divide-border text-sm" data-testid="admin-user-account">
      <div v-for="row in rows" :key="row.key" class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ row.label }}</dt>
        <dd class="text-right font-medium break-all text-fg">{{ row.value }}</dd>
      </div>
    </dl>
  </BaseCard>
</template>
