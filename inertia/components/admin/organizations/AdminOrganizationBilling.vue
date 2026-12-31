<script setup lang="ts">
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationDetail } from '#shared/types/admin'

/** Plan, abonnement Stripe et modules, fiche `/admin/organizations/:id` (#1123). */
defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.show.billing') }}</h2>
    </template>
    <dl class="divide-y divide-border text-sm" data-testid="admin-organization-billing">
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ t('admin.organizations.columns.plan') }}</dt>
        <dd>
          <BaseBadge variant="neutral">
            {{ t(`settings.billing.planName.${organization.plan}`) }}
          </BaseBadge>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ t('admin.organizations.columns.subscription') }}</dt>
        <dd class="text-right font-medium text-fg">
          <template v-if="organization.subscription">
            {{ t(`settings.billing.subscription.status.${organization.subscription.status}`) }}
            ·
            {{
              t(`admin.organizations.show.interval.${organization.subscription.billingInterval}`)
            }}
          </template>
          <template v-else>{{ t('admin.organizations.noSubscription') }}</template>
        </dd>
      </div>
      <div v-if="organization.subscription" class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">
          {{
            organization.subscription.cancelAtPeriodEnd
              ? t('admin.organizations.show.endsAt')
              : t('admin.organizations.show.renewsAt')
          }}
        </dt>
        <dd class="text-right font-medium text-fg">
          {{ formatDate(organization.subscription.currentPeriodEnd) }}
        </dd>
      </div>
      <div
        v-if="organization.subscription?.offered"
        class="flex justify-between gap-4 py-2"
        data-testid="admin-organization-offered"
      >
        <dt class="text-fg-muted">{{ t('admin.organizations.show.offered') }}</dt>
        <dd class="text-right font-medium text-fg">
          {{
            organization.subscription.offered.endsAt
              ? t('admin.organizations.show.offeredUntil', {
                  date: formatDate(organization.subscription.offered.endsAt),
                })
              : t('admin.organizations.subscription.forever')
          }}
          <span
            v-if="
              organization.subscription.offered.endsAt &&
              !organization.subscription.hasPaymentMethod
            "
            class="block text-xs font-normal text-fg-muted"
          >
            {{ t('admin.organizations.show.offeredNoCard') }}
          </span>
        </dd>
      </div>
      <div class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ t('admin.organizations.show.modules') }}</dt>
        <dd class="flex flex-wrap justify-end gap-1">
          <span v-if="organization.modules.length === 0" class="text-fg-muted">
            {{ t('admin.organizations.show.none') }}
          </span>
          <BaseBadge
            v-for="row in organization.modules"
            :key="row.module"
            :variant="row.source === 'granted' ? 'info' : 'success'"
          >
            {{ t(`admin.organizations.modules.${row.module}`) }}
            <template v-if="row.quantity > 1"> × {{ row.quantity }}</template>
            <template v-if="row.source === 'granted'">
              · {{ t('admin.organizations.show.granted') }}
            </template>
          </BaseBadge>
        </dd>
      </div>
    </dl>
  </BaseCard>
</template>
