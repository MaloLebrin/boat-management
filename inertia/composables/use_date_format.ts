import { useT } from '~/composables/use_t'
import { isServerRender } from '~/utils/client_singleton'
import { isHydrating } from '~/utils/hydration'
import {
  EMPTY_DATE,
  formatDate as renderDate,
  formatDateLong as renderDateLong,
  formatDateTime as renderDateTime,
  formatDayMonth as renderDayMonth,
  formatDayOfMonth as renderDayOfMonth,
  formatMonthYear as renderMonthYear,
  formatTime as renderTime,
  formatWeekdayDay as renderWeekdayDay,
  formatWeekdayShort as renderWeekdayShort,
  formatYear as renderYear,
  isIsoInstant,
} from '../../shared/helpers/date_format'

/** A number is an instant in epoch milliseconds. */
type DateInput = string | number | Date | null | undefined
type Renderer = (value: string | Date, locale?: string | null, timeZone?: string) => string

/** Zone shared by the server HTML and the first client render. */
const SSR_TIME_ZONE = 'UTC'

/**
 * Locale-aware date rendering for every Inertia screen (#461).
 *
 * Never call `toLocaleDateString` / `toLocaleString` directly in a component:
 * without an explicit locale they follow the *browser*, which is how the same
 * EN session ended up showing three different date formats. Pick a style here
 * instead — the styles themselves live in `shared/helpers/date_format`.
 *
 * The server does not know the browser's zone, so an instant (ISO timestamp or
 * epoch) renders in UTC on the server and while hydrating, then in the
 * browser's zone right after (#1193). A calendar date (`YYYY-MM-DD`) has no
 * zone, and a `Date` is taken as built locally (calendars): pass the ISO string
 * or the epoch, not `new Date(iso)`, for an instant present in the server HTML.
 */
export function useDateFormat() {
  const { locale } = useT()

  function bind(render: Renderer): (value: DateInput) => string {
    return (value) => {
      if (!value) return EMPTY_DATE
      const isInstant =
        typeof value === 'number' || (typeof value === 'string' && isIsoInstant(value))
      const timeZone =
        isInstant && (isServerRender() || isHydrating.value) ? SSR_TIME_ZONE : undefined
      return render(typeof value === 'number' ? new Date(value) : value, locale.value, timeZone)
    }
  }

  return {
    /** `15/07/2026` · `07/15/2026` — tables and lists. */
    formatDate: bind(renderDate),
    /** `15 juillet 2026` · `July 15, 2026` — headings and single-value cards. */
    formatDateLong: bind(renderDateLong),
    /** `15 juil.` · `Jul 15` — compact ranges. */
    formatDayMonth: bind(renderDayMonth),
    /** `juillet 2026` · `July 2026` — month navigation, timeline groups. */
    formatMonthYear: bind(renderMonthYear),
    /** `2026` — year alone (build year of an engine). */
    formatYear: bind(renderYear),
    /** `5` — day number of a row grouped by month. */
    formatDayOfMonth: bind(renderDayOfMonth),
    /** `15/07/2026 15:14` · `07/15/2026, 03:14 PM` — timestamps. */
    formatDateTime: bind(renderDateTime),
    /** `15:14` · `03:14 PM` — time of day alone. */
    formatTime: bind(renderTime),
    /** `lun. 15` · `Mon 15` — agenda rows. */
    formatWeekdayDay: bind(renderWeekdayDay),
    /** `Lun` · `Mon` — calendar column headers. */
    formatWeekdayShort: bind(renderWeekdayShort),
  }
}
