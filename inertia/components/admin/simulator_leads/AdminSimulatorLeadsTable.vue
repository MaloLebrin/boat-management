<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import {
  simulatorConsentVariant,
  simulatorConversionVariant,
  simulatorReminderVariant,
} from '~/utils/status_variants'
import { isAppLocale } from '#shared/helpers/locale_path'
import type { AdminSimulatorLeadRow } from '#shared/types/admin'
import type { SimulatorFollowUpStep } from '#shared/types/simulator'

/** Tableau de la liste `/admin/simulator-leads` (#1335). */
defineProps<{
  leads: AdminSimulatorLeadRow[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatCurrencyNoDecimals, formatLength } = useNumberFormat()

const COLUMNS = [
  'email',
  'boat',
  'estimate',
  'locale',
  'firstContactAt',
  'lastContactAt',
  'consent',
  'reminders',
  'conversion',
] as const

const STEPS: SimulatorFollowUpStep[] = ['d3', 'd7']

/** Le simulateur calcule en euros, sans devise d'organisation. */
function euros(value: number): string {
  return formatCurrencyNoDecimals(value, { currency: 'EUR' })
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-simulator-leads-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th v-for="column in COLUMNS" :key="column" scope="col" class="px-4 py-3">
            {{ t(`admin.simulatorLeads.columns.${column}`) }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr
          v-for="lead in leads"
          :key="lead.id"
          :data-testid="`admin-simulator-lead-row-${lead.id}`"
        >
          <td class="px-4 py-3 font-medium break-all text-fg">{{ lead.email }}</td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ t(`boats.options.propulsion.${lead.boatType}`) }}
            <span class="block text-xs">{{ formatLength(lead.lengthM) }}</span>
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted tabular-nums">
            {{ euros(lead.totalMin) }} – {{ euros(lead.totalMax) }}
          </td>
          <td class="px-4 py-3 text-fg-muted">
            {{
              isAppLocale(lead.locale)
                ? t(`admin.simulatorLeads.locales.${lead.locale}`)
                : lead.locale
            }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDate(lead.firstContactAt) }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDate(lead.lastContactAt) }}
          </td>
          <td class="px-4 py-3" data-testid="admin-simulator-lead-consent">
            <BaseBadge class="whitespace-nowrap" :variant="simulatorConsentVariant(lead.consent)">
              {{ t(`admin.simulatorLeads.consents.${lead.consent}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3" data-testid="admin-simulator-lead-reminders">
            <ul class="space-y-1">
              <li v-for="step in STEPS" :key="step" class="flex items-center gap-2">
                <span class="text-xs whitespace-nowrap text-fg-muted">
                  {{ t(`admin.simulatorLeads.reminderSteps.${step}`) }}
                </span>
                <BaseBadge
                  class="whitespace-nowrap"
                  :variant="simulatorReminderVariant(lead.reminders[step])"
                >
                  {{ t(`admin.simulatorLeads.reminders.${lead.reminders[step]}`) }}
                </BaseBadge>
              </li>
            </ul>
          </td>
          <td class="px-4 py-3" data-testid="admin-simulator-lead-conversion">
            <BaseBadge
              class="whitespace-nowrap"
              :variant="simulatorConversionVariant(lead.conversion)"
            >
              {{ t(`admin.simulatorLeads.conversions.${lead.conversion}`) }}
            </BaseBadge>
            <Link
              v-if="lead.userId !== null"
              route="admin.users.show"
              :params="{ id: lead.userId }"
              class="mt-1 block text-xs whitespace-nowrap text-brand hover:underline"
            >
              {{ t('admin.simulatorLeads.viewAccount') }}
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
