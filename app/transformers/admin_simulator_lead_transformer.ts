import type { AdminSimulatorLeadRecord, AdminSimulatorLeadRow } from '#shared/types/admin'
import type { SimulatorWearLevel } from '#shared/types/simulator'
import { isAppLocale } from '#shared/helpers/locale_path'
import type { I18n } from '@adonisjs/i18n'

/** Ligne de la liste `/admin/simulator-leads` (#1335). */
export function toAdminSimulatorLeadRow(lead: AdminSimulatorLeadRecord): AdminSimulatorLeadRow {
  return {
    id: lead.id,
    email: lead.email,
    boatType: lead.boatType,
    lengthM: lead.lengthM,
    totalMin: lead.totalMin,
    totalMax: lead.totalMax,
    locale: lead.locale,
    firstContactAt: lead.firstContactAt.toISO() ?? '',
    lastContactAt: lead.lastContactAt.toISO() ?? '',
    consent: lead.consent,
    reminders: lead.reminders,
    conversion: lead.conversion,
    userId: lead.userId,
  }
}

const CSV_COLUMNS = [
  'email',
  'boatType',
  'lengthM',
  'hullWear',
  'engineWear',
  'safetyWear',
  'riggingWear',
  'winteringZone',
  'totalMin',
  'totalMax',
  'locale',
  'firstContactAt',
  'lastContactAt',
  'consent',
  'reminderD3',
  'reminderD7',
  'conversion',
] as const

/** En-têtes et lignes de l'export, à passer à `buildCsv()`, qui neutralise les formules. */
export function toAdminSimulatorLeadsCsv(leads: AdminSimulatorLeadRecord[], i18n: I18n) {
  const label = (group: string, value: string) => i18n.t(`admin.simulatorLeads.${group}.${value}`)
  const wear = (value: SimulatorWearLevel | null) =>
    value === null ? '' : i18n.t(`equipment.wearState.${value}`)

  return {
    headers: CSV_COLUMNS.map((column) => i18n.t(`csv.simulatorLeads.${column}`)),
    rows: leads.map((lead) => [
      lead.email,
      i18n.t(`boats.options.propulsion.${lead.boatType}`),
      lead.lengthM,
      wear(lead.hullWear),
      wear(lead.engineWear),
      wear(lead.safetyWear),
      wear(lead.riggingWear),
      lead.winteringZone === null ? '' : i18n.t(`simulator.wintering_zone_${lead.winteringZone}`),
      lead.totalMin,
      lead.totalMax,
      isAppLocale(lead.locale) ? label('locales', lead.locale) : lead.locale,
      lead.firstContactAt.toISODate() ?? '',
      lead.lastContactAt.toISODate() ?? '',
      label('consents', lead.consent),
      label('reminders', lead.reminders.d3),
      label('reminders', lead.reminders.d7),
      label('conversions', lead.conversion),
    ]),
  }
}
