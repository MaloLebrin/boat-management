import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '../constants/time_zone.js'
import {
  REPORT_COST_CATEGORIES,
  REPORT_MAX_RANGE_DAYS,
  type ReportCostBreakdown,
  type ReportCostCategory,
  type ReportMetrics,
  type ReportPeriod,
  type ReportPeriodPreset,
} from '../types/reporting.js'
import { roundMoney } from './money.js'

const DAY_MS = 86_400_000

export function emptyCostBreakdown(): ReportCostBreakdown {
  return { maintenance: 0, fuel: 0, documents: 0, port: 0, equipment: 0, entries: 0, total: 0 }
}

export function addCost(
  breakdown: ReportCostBreakdown,
  category: ReportCostCategory,
  amount: number
): void {
  breakdown[category] = roundMoney(breakdown[category] + amount)
  breakdown.total = roundMoney(breakdown.total + amount)
}

export function sumCostBreakdowns(items: ReportCostBreakdown[]): ReportCostBreakdown {
  const sum = emptyCostBreakdown()
  for (const item of items) {
    for (const category of REPORT_COST_CATEGORIES) addCost(sum, category, item[category])
  }
  return sum
}

function periodOf(preset: ReportPeriodPreset, from: DateTime, to: DateTime): ReportPeriod {
  return {
    preset,
    from: from.toISODate()!,
    to: to.toISODate()!,
    days: Math.round(to.startOf('day').diff(from.startOf('day'), 'days').days) + 1,
  }
}

/**
 * Bornes d'une période, en jours civils inclus. `today` est la date du jour
 * de l'organisation (`YYYY-MM-DD`). Une plage personnalisée incomplète,
 * inversée ou trop longue retombe sur le mois courant plutôt que d'échouer :
 * c'est un filtre d'affichage, pas une saisie à rejeter.
 */
export function resolveReportPeriod(
  preset: ReportPeriodPreset,
  today: string,
  custom: { from?: string | null; to?: string | null } = {}
): ReportPeriod {
  const now = DateTime.fromISO(today, { zone: 'utc' })
  switch (preset) {
    case 'quarter':
      return periodOf(preset, now.startOf('quarter'), now.endOf('quarter'))
    case 'year':
      return periodOf(preset, now.startOf('year'), now.endOf('year'))
    case 'rolling12':
      return periodOf(preset, now.minus({ months: 11 }).startOf('month'), now.endOf('month'))
    case 'custom': {
      const from = custom.from ? DateTime.fromISO(custom.from, { zone: 'utc' }) : null
      const to = custom.to ? DateTime.fromISO(custom.to, { zone: 'utc' }) : null
      if (from?.isValid && to?.isValid && to >= from) {
        const period = periodOf(preset, from, to)
        if (period.days <= REPORT_MAX_RANGE_DAYS) return period
      }
      return periodOf('month', now.startOf('month'), now.endOf('month'))
    }
    case 'month':
    default:
      return periodOf('month', now.startOf('month'), now.endOf('month'))
  }
}

/**
 * Période de comparaison : même préréglage décalé d'un cran (mois, trimestre
 * ou année précédents) ; pour `rolling12` et `custom`, la plage de même durée
 * qui précède immédiatement.
 */
export function previousReportPeriod(period: ReportPeriod): ReportPeriod {
  const from = DateTime.fromISO(period.from, { zone: 'utc' })
  switch (period.preset) {
    case 'month': {
      const start = from.minus({ months: 1 })
      return periodOf('month', start, start.endOf('month'))
    }
    case 'quarter': {
      const start = from.minus({ months: 3 })
      return periodOf('quarter', start, start.endOf('quarter'))
    }
    case 'year': {
      const start = from.minus({ years: 1 })
      return periodOf('year', start, start.endOf('year'))
    }
    default: {
      const end = from.minus({ days: 1 })
      return periodOf(period.preset, end.minus({ days: period.days - 1 }), end)
    }
  }
}

/** Mois `YYYY-MM` couverts par la période, dans l'ordre. */
export function reportMonths(period: ReportPeriod): string[] {
  const months: string[] = []
  let cursor = DateTime.fromISO(period.from, { zone: 'utc' }).startOf('month')
  const last = DateTime.fromISO(period.to, { zone: 'utc' }).startOf('month')
  while (cursor <= last) {
    months.push(cursor.toFormat('yyyy-MM'))
    cursor = cursor.plus({ months: 1 })
  }
  return months
}

/** Borne de début : minuit du premier jour, à Paris. */
export function periodStart(period: ReportPeriod): DateTime {
  return DateTime.fromISO(period.from, { zone: APP_TIME_ZONE })
}

/** Borne exclusive de fin : minuit du lendemain du dernier jour, à Paris. */
export function periodEndExclusive(period: ReportPeriod): DateTime {
  return DateTime.fromISO(period.to, { zone: APP_TIME_ZONE }).plus({ days: 1 })
}

/**
 * Jours civils entre deux instants à Paris, heures comprises en fraction. On
 * compare les heures de l'horloge, pas la durée écoulée : au changement d'heure,
 * de 10 h à 10 h le lendemain fait un jour, même si 23 h ou 25 h ont passé.
 */
function civilDays(start: DateTime, end: DateTime): number {
  const clock = (instant: DateTime) =>
    instant.setZone(APP_TIME_ZONE).setZone('utc', { keepLocalTime: true }).toMillis()
  // L'heure répétée d'octobre peut faire reculer l'horloge (2 h 30 → 2 h 15).
  return Math.max(0, (clock(end) - clock(start)) / DAY_MS)
}

export interface RentalSlice {
  /** `YYYY-MM` */
  month: string
  days: number
  revenue: number
}

/**
 * Découpe une réservation confirmée en tranches mensuelles bornées à la
 * période, à l'heure de Paris : jours loués et part du prix au prorata de ces
 * jours. Une location
 * du 28 au 3 compte pour moitié environ dans chacun des deux mois — c'est ce
 * qui évite de gonfler le mois de départ d'une croisière de deux semaines.
 */
export function splitRental(
  startsAt: DateTime,
  endsAt: DateTime,
  totalPrice: number | null,
  period: ReportPeriod
): RentalSlice[] {
  if (endsAt <= startsAt) return []

  const from = periodStart(period)
  const until = periodEndExclusive(period)
  const start = startsAt < from ? from : startsAt.setZone(APP_TIME_ZONE)
  const end = endsAt > until ? until : endsAt.setZone(APP_TIME_ZONE)
  if (end <= start) return []

  const totalDays = civilDays(startsAt, endsAt)
  const slices: RentalSlice[] = []
  let cursor = start
  while (cursor < end) {
    const monthEnd = cursor.startOf('month').plus({ months: 1 })
    const sliceEnd = monthEnd < end ? monthEnd : end
    const days = civilDays(cursor, sliceEnd)
    slices.push({
      month: cursor.toFormat('yyyy-MM'),
      days,
      // Sans jour mesurable (heure répétée), la location tient dans cette seule tranche.
      revenue: (totalPrice ?? 0) * (totalDays > 0 ? days / totalDays : 1),
    })
    cursor = sliceEnd
  }
  return slices
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? roundMoney(numerator / denominator) : null
}

export interface RawMetrics {
  costs: ReportCostBreakdown
  rentalRevenue: number
  invoicedPaid: number
  rentalDays: number
  engineHours: number
  distanceNm: number
}

export function emptyRawMetrics(): RawMetrics {
  return {
    costs: emptyCostBreakdown(),
    rentalRevenue: 0,
    invoicedPaid: 0,
    rentalDays: 0,
    engineHours: 0,
    distanceNm: 0,
  }
}

/** Ratios et arrondis d'un périmètre de `boatCount` bateaux sur `days` jours. */
export function finalizeMetrics(raw: RawMetrics, boatCount: number, days: number): ReportMetrics {
  const rentalRevenue = roundMoney(raw.rentalRevenue)
  const rentalDays = Math.round(raw.rentalDays * 10) / 10
  const capacity = boatCount * days
  return {
    costs: raw.costs,
    rentalRevenue,
    invoicedPaid: roundMoney(raw.invoicedPaid),
    margin: roundMoney(rentalRevenue - raw.costs.total),
    rentalDays,
    occupancyRate: capacity > 0 ? Math.min(100, Math.round((100 * raw.rentalDays) / capacity)) : 0,
    engineHours: Math.round(raw.engineHours * 10) / 10,
    distanceNm: Math.round(raw.distanceNm * 10) / 10,
    costPerEngineHour: ratio(raw.costs.total, raw.engineHours),
    costPerRentalDay: ratio(raw.costs.total, raw.rentalDays),
    costPerNauticalMile: ratio(raw.costs.total, raw.distanceNm),
  }
}
