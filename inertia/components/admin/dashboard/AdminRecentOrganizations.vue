<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminRecentOrganization } from '#shared/types/admin'

/** Dernières organisations inscrites, tableau de bord `/admin` (#1121). */
defineProps<{
  organizations: AdminRecentOrganization[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.dashboard.recent.title') }}</h2>
    </template>
    <p v-if="organizations.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.dashboard.recent.empty') }}
    </p>
    <ul v-else class="divide-y divide-border" data-testid="admin-recent-organizations">
      <li
        v-for="organization in organizations"
        :key="organization.id"
        class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 flex-1">
          <Link
            route="admin.organizations.show"
            :params="{ id: organization.id }"
            class="block truncate font-medium text-brand hover:underline"
          >
            {{ organization.name }}
          </Link>
          <p class="text-xs text-fg-subtle">{{ formatDate(organization.createdAt) }}</p>
        </div>
        <BaseBadge variant="neutral">
          {{ t(`settings.billing.planName.${organization.plan}`) }}
        </BaseBadge>
      </li>
    </ul>
  </BaseCard>
</template>
