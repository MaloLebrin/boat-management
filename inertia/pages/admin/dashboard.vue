<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminPlanBreakdown from '~/components/admin/dashboard/AdminPlanBreakdown.vue'
import AdminRecentOrganizations from '~/components/admin/dashboard/AdminRecentOrganizations.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseStatCard from '~/components/base/BaseStatCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import {
  ADMIN_AI_USAGE_PATH,
  ADMIN_CONTACT_MESSAGES_PATH,
  ADMIN_DATA_TRANSFERS_PATH,
  ADMIN_JOBS_PATH,
  ADMIN_JOBS_RECENT_FAILURE_HOURS,
  ADMIN_SIMULATOR_LEADS_PATH,
  ADMIN_SUBSCRIPTIONS_PATH,
} from '#shared/constants/admin'
import type { AdminDashboardProps } from '#shared/types/admin'

/**
 * Accueil du back-office plateforme `/admin` (#1121) : indicateurs en lecture
 * seule, toutes organisations confondues.
 */
const props = defineProps<AdminDashboardProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const days = computed(() => String(props.recentDays))

interface StatCard {
  key: string
  label: string
  value: string
  delta?: string
  tone?: 'neutral' | 'warning'
  /** La tuile ouvre l'écran qui détaille son chiffre, sur la même période. */
  href?: string
}

const cards = computed<StatCard[]>(() => {
  const {
    organizations,
    users,
    subscriptions,
    boats,
    contactMessagesRecently,
    contactMessagesUnhandled,
    simulatorLeads,
    aiTokens,
    jobs,
    dataTransfers,
  } = props.overview
  const failedTransfers = dataTransfers.import.failed + dataTransfers.export.failed
  const stalledTransfers = dataTransfers.import.stalled + dataTransfers.export.stalled
  const recent = (count: number) =>
    t('admin.dashboard.stats.newRecently', { count: formatNumber(count), days: days.value })
  return [
    {
      key: 'organizations',
      label: t('admin.dashboard.stats.organizations'),
      value: formatNumber(organizations.total),
      delta: recent(organizations.newRecently),
    },
    {
      key: 'users',
      label: t('admin.dashboard.stats.users'),
      value: formatNumber(users.total),
      delta: recent(users.newRecently),
    },
    {
      key: 'activeUsers',
      label: t('admin.dashboard.stats.activeUsers', { days: days.value }),
      value: formatNumber(users.activeRecently),
    },
    {
      key: 'subscriptions',
      label: t('admin.dashboard.stats.subscriptions'),
      value: formatNumber(subscriptions.active),
      delta:
        subscriptions.pastDue > 0
          ? t('admin.dashboard.stats.pastDue', { count: formatNumber(subscriptions.pastDue) })
          : undefined,
      tone: subscriptions.pastDue > 0 ? 'warning' : 'neutral',
      // Avec des impayés, la tuile ouvre directement leur liste (#1155).
      href:
        subscriptions.pastDue > 0
          ? `${ADMIN_SUBSCRIPTIONS_PATH}?status=past_due`
          : ADMIN_SUBSCRIPTIONS_PATH,
    },
    { key: 'boats', label: t('admin.dashboard.stats.boats'), value: formatNumber(boats) },
    {
      // Messages à traiter, toutes dates confondues ; reçus récemment en sous-titre (#1136).
      key: 'contactMessages',
      label: t('admin.dashboard.stats.contactMessagesUnhandled'),
      value: formatNumber(contactMessagesUnhandled),
      delta: t('admin.dashboard.stats.contactMessagesReceived', {
        count: formatNumber(contactMessagesRecently),
        days: days.value,
      }),
      tone: contactMessagesUnhandled > 0 ? 'warning' : 'neutral',
      href: `${ADMIN_CONTACT_MESSAGES_PATH}?status=new`,
    },
    {
      // Leads du simulateur public ; nouveaux en sous-titre (#1335).
      key: 'simulatorLeads',
      label: t('admin.dashboard.stats.simulatorLeads'),
      value: formatNumber(simulatorLeads.total),
      delta: recent(simulatorLeads.newRecently),
      href: ADMIN_SIMULATOR_LEADS_PATH,
    },
    {
      key: 'aiTokens',
      label: t('admin.dashboard.stats.aiTokens'),
      value: formatNumber(aiTokens.used),
      // Payés par la clé BYOK des organisations : hors quota, mesurés à part (#1132).
      delta:
        aiTokens.byokUsed > 0
          ? t('admin.dashboard.stats.aiTokensByok', { count: formatNumber(aiTokens.byokUsed) })
          : undefined,
      // Sans `?month=`, l'écran ouvre le mois courant : celui de la tuile.
      href: ADMIN_AI_USAGE_PATH,
    },
    {
      // Santé des jobs (#1159) : échecs récents ; tâches planifiées en retard en sous-titre.
      key: 'jobs',
      label: t('admin.dashboard.stats.jobs', { hours: String(ADMIN_JOBS_RECENT_FAILURE_HOURS) }),
      value: formatNumber(jobs.recentFailures),
      delta:
        jobs.lateSchedules > 0
          ? t('admin.dashboard.stats.jobsLate', { count: String(jobs.lateSchedules) })
          : undefined,
      tone: jobs.recentFailures > 0 || jobs.lateSchedules > 0 ? 'warning' : 'neutral',
      href: ADMIN_JOBS_PATH,
    },
    {
      // Imports et exports en échec ; bloqués en sous-titre (#1365).
      key: 'dataTransfers',
      label: t('admin.dashboard.stats.dataTransfers'),
      value: formatNumber(failedTransfers),
      delta:
        stalledTransfers > 0
          ? t('admin.dashboard.stats.dataTransfersStalled', { count: String(stalledTransfers) })
          : undefined,
      tone: failedTransfers > 0 || stalledTransfers > 0 ? 'warning' : 'neutral',
      // Rien côté imports : la tuile ouvre les exports, où se trouve l'incident.
      href:
        dataTransfers.import.failed + dataTransfers.import.stalled === 0 &&
        failedTransfers + stalledTransfers > 0
          ? `${ADMIN_DATA_TRANSFERS_PATH}?kind=export`
          : ADMIN_DATA_TRANSFERS_PATH,
    },
    {
      key: 'pendingDeletion',
      label: t('admin.dashboard.stats.pendingDeletion'),
      value: formatNumber(organizations.pendingDeletion),
    },
  ]
})
</script>

<template>
  <Head :title="t('admin.dashboard.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.dashboard.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">
        {{ t('admin.dashboard.intro', { days }) }}
      </p>
    </header>

    <section
      :aria-label="t('admin.dashboard.stats.label')"
      class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      data-testid="admin-stats"
    >
      <template v-for="card in cards" :key="card.key">
        <Link
          v-if="card.href"
          :href="card.href"
          class="block rounded-(--radius-card)"
          :data-testid="`admin-stat-${card.key}-link`"
        >
          <BaseStatCard
            :label="card.label"
            :value="card.value"
            :delta="card.delta"
            :tone="card.tone ?? 'neutral'"
            :data-testid="`admin-stat-${card.key}`"
          />
        </Link>
        <BaseStatCard
          v-else
          :label="card.label"
          :value="card.value"
          :delta="card.delta"
          :tone="card.tone ?? 'neutral'"
          :data-testid="`admin-stat-${card.key}`"
        />
      </template>
    </section>

    <div class="grid gap-6 lg:grid-cols-2">
      <AdminPlanBreakdown
        :by-plan="overview.organizations.byPlan"
        :total="overview.organizations.total"
      />
      <AdminRecentOrganizations :organizations="recentOrganizations" />
    </div>
  </AdminShell>
</template>
