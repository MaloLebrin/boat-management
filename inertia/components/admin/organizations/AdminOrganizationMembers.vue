<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationMember } from '#shared/types/admin'

/** Membres et rôles, fiche `/admin/organizations/:id` (#1123). */
defineProps<{
  members: AdminOrganizationMember[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.show.members') }}</h2>
    </template>
    <p v-if="members.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.organizations.show.noMembers') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="admin-organization-members">
      <li
        v-for="member in members"
        :key="member.userId"
        class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 flex-1">
          <Link
            route="admin.users.show"
            :params="{ id: member.userId }"
            class="truncate font-medium text-brand hover:underline"
          >
            {{ member.fullName ?? t('settings.members.noName') }}
          </Link>
          <p class="truncate text-xs text-fg-subtle">
            {{ member.email }} ·
            {{ t('admin.organizations.show.joinedAt', { date: formatDate(member.joinedAt) }) }}
          </p>
        </div>
        <BaseBadge variant="neutral">{{ t(`settings.members.roles.${member.role}`) }}</BaseBadge>
      </li>
    </ul>
  </BaseCard>
</template>
