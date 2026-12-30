import type { AiSuggestionLocale } from '#shared/types/ai'

/**
 * Échéances pré-calculées des prompts de suggestions (#1345).
 *
 * Le modèle recevait des dates et des compteurs bruts et faisait lui-même les
 * soustractions — sans connaître la date du jour. Le code calcule désormais le
 * retard ou la marge, en jours et en heures moteur, et l'écrit à côté de la
 * donnée brute.
 *
 * Fonctions pures : la date du jour est un **paramètre** des prompt builders,
 * jamais un champ de l'input. L'empreinte (`context_fingerprint.ts`, #1346) ne
 * retient d'elle que le palier de chaque échéance.
 */

const MS_PER_DAY = 86_400_000

function toUtcDay(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/**
 * Jours entre aujourd'hui et une date (`YYYY-MM-DD`) : négatif = passée.
 * `null` si l'une des deux dates est illisible.
 */
export function daysUntil(dateIso: string, todayIso: string): number | null {
  const date = toUtcDay(dateIso)
  const today = toUtcDay(todayIso)
  if (date === null || today === null) return null
  return Math.round((date - today) / MS_PER_DAY)
}

/** Arrondi d'affichage des heures moteur (les compteurs sont décimaux). */
function roundHours(hours: number): number {
  return Math.round(hours * 10) / 10
}

interface DeadlineLabels {
  today: string
  overdueDays: (days: number) => string
  inDays: (days: number) => string
  daysAgo: (days: number) => string
  overdueHours: (hours: number) => string
  hoursLeft: (hours: number) => string
  hoursReached: string
}

const LABELS: Record<AiSuggestionLocale, DeadlineLabels> = {
  fr: {
    today: "aujourd'hui",
    overdueDays: (days) => `en retard de ${days} j`,
    inDays: (days) => `dans ${days} j`,
    daysAgo: (days) => `il y a ${days} j`,
    overdueHours: (hours) => `dépassé de ${hours}h`,
    hoursLeft: (hours) => `reste ${hours}h`,
    hoursReached: 'seuil atteint',
  },
  en: {
    today: 'today',
    overdueDays: (days) => `${days} d overdue`,
    inDays: (days) => `in ${days} d`,
    daysAgo: (days) => `${days} d ago`,
    overdueHours: (hours) => `${hours}h overdue`,
    hoursLeft: (hours) => `${hours}h left`,
    hoursReached: 'threshold reached',
  },
}

/**
 * Retard ou marge d'une échéance datée : « en retard de 12 j », « aujourd'hui »,
 * « dans 30 j ». `null` quand la date est illisible — la donnée brute reste
 * seule dans le prompt.
 */
export function describeDueDate(
  dateIso: string,
  todayIso: string,
  locale: AiSuggestionLocale
): string | null {
  const days = daysUntil(dateIso, todayIso)
  if (days === null) return null
  const l = LABELS[locale]
  if (days < 0) return l.overdueDays(-days)
  if (days === 0) return l.today
  return l.inDays(days)
}

/**
 * Ancienneté d'une date passée : « il y a 232 j », « aujourd'hui ». `null` pour
 * une date illisible ou future.
 */
export function describePastDate(
  dateIso: string,
  todayIso: string,
  locale: AiSuggestionLocale
): string | null {
  const days = daysUntil(dateIso, todayIso)
  if (days === null || days > 0) return null
  const l = LABELS[locale]
  return days === 0 ? l.today : l.daysAgo(-days)
}

/**
 * Retard ou marge d'une échéance en heures moteur : « dépassé de 10h »,
 * « seuil atteint », « reste 20h ». `null` sans compteur courant : rien à
 * calculer.
 */
export function describeDueHours(
  dueEngineHours: number,
  currentEngineHours: number | null,
  locale: AiSuggestionLocale
): string | null {
  if (currentEngineHours === null) return null
  const remaining = roundHours(dueEngineHours - currentEngineHours)
  const l = LABELS[locale]
  if (remaining < 0) return l.overdueHours(-remaining)
  if (remaining === 0) return l.hoursReached
  return l.hoursLeft(remaining)
}

/** Suffixe « (…) » d'une précision calculée, vide quand il n'y en a pas. */
export function parenthesized(detail: string | null): string {
  return detail ? ` (${detail})` : ''
}
