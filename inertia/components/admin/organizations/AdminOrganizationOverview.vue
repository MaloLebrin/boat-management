<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useByteFormat } from '~/composables/use_byte_format'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationDetail } from '#shared/types/admin'

/** Identité et compteurs d'une organisation, fiche `/admin/organizations/:id` (#1123). */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatNumber } = useNumberFormat()
const { formatStorageSize } = useByteFormat()

const none = computed(() => t('admin.organizations.show.none'))

const rows = computed(() => {
  const org = props.organization
  return [
    { key: 'slug', label: t('admin.organizations.show.slug'), value: org.slug },
    {
      key: 'type',
      label: t('admin.organizations.show.type'),
      value: org.type ? t(`auth.signup.orgTypes.${org.type}`) : none.value,
    },
    {
      key: 'fleetSize',
      label: t('admin.organizations.show.fleetSize'),
      value: org.fleetSize ?? none.value,
    },
    { key: 'currency', label: t('admin.organizations.show.currency'), value: org.currency },
    {
      key: 'twoFactor',
      label: t('admin.organizations.show.requireTwoFactor'),
      value: org.requireTwoFactor
        ? t('admin.organizations.show.yes')
        : t('admin.organizations.show.no'),
    },
    {
      key: 'sso',
      label: t('admin.organizations.show.ssoDomain'),
      value: org.ssoDomain ?? none.value,
    },
    {
      key: 'createdAt',
      label: t('admin.organizations.show.createdAt'),
      value: formatDate(org.createdAt),
    },
  ]
})

const counters = computed(() => {
  const org = props.organization
  return [
    {
      key: 'members',
      label: t('admin.organizations.columns.members'),
      value: formatNumber(org.members.length),
    },
    {
      key: 'boats',
      label: t('admin.organizations.columns.boats'),
      value: formatNumber(org.boatCount),
    },
    {
      key: 'storage',
      label: t('admin.organizations.columns.storage'),
      value: formatStorageSize(org.storageUsedBytes),
    },
    {
      key: 'aiTokens',
      label: t('admin.organizations.show.aiTokens'),
      value: formatNumber(org.aiTokens.used),
      // Payés par la clé BYOK de l'org : hors quota, mesurés à part (#1132).
      hint:
        org.aiTokens.byokUsed > 0
          ? t('admin.organizations.show.aiTokensByok', {
              count: formatNumber(org.aiTokens.byokUsed),
            })
          : null,
    },
  ]
})
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.show.overview') }}</h2>
    </template>
    <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="admin-organization-counters">
      <div v-for="counter in counters" :key="counter.key" class="rounded-lg bg-surface-muted p-3">
        <dt class="text-xs text-fg-muted">{{ counter.label }}</dt>
        <dd class="mt-1 text-lg font-semibold text-fg tabular-nums">{{ counter.value }}</dd>
        <dd
          v-if="'hint' in counter && counter.hint"
          class="text-xs text-fg-muted tabular-nums"
          :data-testid="`admin-organization-counter-${counter.key}-hint`"
        >
          {{ counter.hint }}
        </dd>
      </div>
    </dl>
    <dl class="mt-4 divide-y divide-border text-sm" data-testid="admin-organization-identity">
      <div v-for="row in rows" :key="row.key" class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ row.label }}</dt>
        <dd class="text-right font-medium text-fg">{{ row.value }}</dd>
      </div>
    </dl>
  </BaseCard>
</template>
