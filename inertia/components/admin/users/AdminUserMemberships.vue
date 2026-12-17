<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminUserMembership } from '#shared/types/admin'

/** Organisations et rôles d'un compte, fiche `/admin/users/:id` (#1124). */
defineProps<{
  memberships: AdminUserMembership[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.users.show.memberships') }}</h2>
    </template>
    <p v-if="memberships.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.users.show.noMemberships') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="admin-user-memberships">
      <li
        v-for="membership in memberships"
        :key="membership.organizationId"
        class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 flex-1">
          <Link
            route="admin.organizations.show"
            :params="{ id: membership.organizationId }"
            class="truncate font-medium text-brand hover:underline"
          >
            {{ membership.name }}
          </Link>
          <p class="truncate text-xs text-fg-subtle">
            {{ t(`settings.billing.planName.${membership.plan}`) }} ·
            {{ t('admin.users.show.joinedAt', { date: formatDate(membership.joinedAt) }) }}
          </p>
        </div>
        <BaseBadge variant="neutral">
          {{ t(`settings.members.roles.${membership.role}`) }}
        </BaseBadge>
      </li>
    </ul>
  </BaseCard>
</template>
