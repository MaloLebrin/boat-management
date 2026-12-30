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
 * jamais un champ de l'input. L'input reste donc stable d'un jour à l'autre, et
 * son empreinte (`computeContextHash`) aussi.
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

/** Tâches ouvertes détaillées dans un prompt ; au-delà, un simple décompte. */
export const OPEN_TASKS_PROMPT_LIMIT = 15

/** Échéance imminente, pour l'ordre des tâches — seuils du tableau de bord. */
const IMMINENT_DAYS = 14
const IMMINENT_HOURS = 10

/** Une échéance « approche » à partir de ce délai : elle justifie une nouvelle analyse. */
export const DEADLINE_ALERT_DAYS = 30

interface TaskDeadline {
  dueAt: string | null
  dueEngineHours: number | null
}

/** 0 = en retard, 1 = imminente, 2 = plus tard (ou sans compteur), 3 = sans échéance. */
function deadlineRank(days: number | null, hours: number | null, hasDeadline: boolean): number {
  if ((days !== null && days < 0) || (hours !== null && hours <= 0)) return 0
  if ((days !== null && days <= IMMINENT_DAYS) || (hours !== null && hours <= IMMINENT_HOURS)) {
    return 1
  }
  return hasDeadline ? 2 : 3
}

/**
 * Tâches à détailler dans le prompt, de la plus urgente à la moins urgente, et
 * nombre de tâches laissées de côté par `OPEN_TASKS_PROMPT_LIMIT`.
 *
 * L'ordre de la base (`due_at` croissant) met les tâches en heures moteur en
 * dernier : sans ce tri, une vidange dépassée passerait sous le plafond
 * derrière quinze échéances lointaines. Le tri vit ici et non dans l'input,
 * dont l'empreinte ne doit pas dépendre de la date du jour.
 */
export function selectTasksForPrompt<T extends TaskDeadline>(
  tasks: T[],
  today: string,
  currentHoursOf: (task: T) => number | null
): { listed: T[]; omitted: number } {
  const ranked = tasks.map((task) => {
    const current = currentHoursOf(task)
    const days = task.dueAt === null ? null : daysUntil(task.dueAt, today)
    const hours =
      task.dueEngineHours === null || current === null ? null : task.dueEngineHours - current
    const hasDeadline = task.dueAt !== null || task.dueEngineHours !== null
    return { task, days, hours, rank: deadlineRank(days, hours, hasDeadline) }
  })
  ranked.sort(
    (a, b) =>
      a.rank - b.rank || compareNullsLast(a.days, b.days) || compareNullsLast(a.hours, b.hours)
  )
  const listed = ranked.slice(0, OPEN_TASKS_PROMPT_LIMIT).map((entry) => entry.task)
  return { listed, omitted: tasks.length - listed.length }
}

function compareNullsLast(a: number | null, b: number | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null)
  return a - b
}

/**
 * Vrai si une des dates a franchi un seuil depuis `sinceIso` : entrée dans les
 * `DEADLINE_ALERT_DAYS` jours, ou passage en retard. Chaque date ne franchit
 * que deux seuils : au plus deux analyses de plus par échéance.
 */
export function hasCrossedDeadline(
  dates: Array<string | null>,
  sinceIso: string,
  todayIso: string
): boolean {
  return dates.some((date) => {
    if (date === null) return false
    const before = daysUntil(date, sinceIso)
    const now = daysUntil(date, todayIso)
    if (before === null || now === null) return false
    return (before > DEADLINE_ALERT_DAYS && now <= DEADLINE_ALERT_DAYS) || (before >= 0 && now < 0)
  })
}
