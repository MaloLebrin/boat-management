import { AdminAiUsageInvalidMonthError } from '#exceptions/platform_admin_errors'
import { ADMIN_AI_USAGE_HISTORY_MONTHS, ADMIN_AI_USAGE_PER_PAGE } from '#shared/constants/admin'
import { AI_TOKEN_USAGE_RETENTION_MONTHS } from '#shared/constants/ai_token_usage'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import {
  PUBLIC_AI_GLOBAL_CLIENT_KEY,
  PUBLIC_AI_GLOBAL_SURFACE,
  PUBLIC_AI_SURFACES,
  type PublicAiSurface,
} from '#shared/constants/public_ai_budget'
import { clampInt, toIntegerOrUndefined, toTrimmedStringOrUndefined } from '#shared/helpers/query'
import type { AiProvider } from '#shared/types/ai'
import type {
  AdminAiUsageCounters,
  AdminAiUsageFilters,
  AdminAiUsageMonthTotal,
  AdminAiUsageOrganizationRow,
  AdminAiUsageOrganizationsPaginated,
  AdminAiUsagePublic,
  AdminAiUsagePublicDay,
} from '#shared/types/admin'
import { PLAN_LIMITS, type PlanTier } from '#shared/types/plan'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const MONTH_FORMAT = 'yyyy-MM'
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

/** Ligne brute du classement, telle que PostgreSQL la rend. */
interface OrganizationUsageRow {
  id: number
  name: string
  plan: PlanTier
  tokens_used: string | number
}

interface PublicUsageRow {
  day: Date | string
  surface: PublicAiSurface
  conversations: string | number
  tokens_used: string | number
}

interface MonthSumRow {
  month: string
  total: string | number | null
}

/**
 * Écran Consommation IA du back-office plateforme (#1126), en lecture seule :
 * classement des organisations sur un mois, usage des surfaces publiques et
 * évolution sur `ADMIN_AI_USAGE_HISTORY_MONTHS` mois.
 *
 * La démo publique est exclue, comme sur le tableau de bord. L'usage public
 * se lit sur les lignes agrégées (client `global`) de `public_ai_usages` :
 * jamais sur les lignes par visiteur.
 */
export default class AdminAiUsageService {
  /**
   * Mois proposés : le mois courant et les `AI_TOKEN_USAGE_RETENTION_MONTHS`
   * précédents — ceux que la purge mensuelle garde. Du plus récent au plus ancien.
   */
  months(now: DateTime = DateTime.now()): string[] {
    return Array.from({ length: AI_TOKEN_USAGE_RETENTION_MONTHS + 1 }, (_, index) =>
      now.minus({ months: index }).toFormat(MONTH_FORMAT)
    )
  }

  /**
   * Sans `month` : le mois courant. Un mois mal formé, futur ou au-delà de
   * l'historique conservé lève `AdminAiUsageInvalidMonthError`.
   */
  normalizeFilters(
    qs: Record<string, unknown>,
    now: DateTime = DateTime.now()
  ): AdminAiUsageFilters {
    const page = clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000)
    const month = toTrimmedStringOrUndefined(qs.month)
    if (month === undefined) return { month: now.toFormat(MONTH_FORMAT), page }
    if (!MONTH_PATTERN.test(month) || !this.months(now).includes(month)) {
      throw new AdminAiUsageInvalidMonthError()
    }
    return { month, page }
  }

  /** Tokens consommés par les organisations sur le mois, démo exclue. */
  async organizationTokens(month: string): Promise<number> {
    const row: { total: string | number | null } | null = await this.#usages()
      .where('u.month', month)
      .sum('u.tokens_used as total')
      .first()
    return Number(row?.total ?? 0)
  }

  /**
   * Organisations classées par tokens consommés sur le mois. Une page au-delà
   * de la dernière rend la dernière page.
   */
  async organizations(filters: AdminAiUsageFilters): Promise<AdminAiUsageOrganizationsPaginated> {
    let paginator = await this.#ranking(filters.month).paginate(
      filters.page,
      ADMIN_AI_USAGE_PER_PAGE
    )
    if (paginator.total > 0 && filters.page > paginator.lastPage) {
      paginator = await this.#ranking(filters.month).paginate(
        paginator.lastPage,
        ADMIN_AI_USAGE_PER_PAGE
      )
    }
    const rows = paginator.all() as OrganizationUsageRow[]
    const providers = await this.#byokProviders(rows.map((row) => row.id))

    return {
      data: rows.map((row) => this.#toRow(row, providers.get(row.id) ?? [])),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  /** Usage des surfaces publiques sur le mois : totaux et détail par jour. */
  async publicUsage(month: string): Promise<AdminAiUsagePublic> {
    const { start, end } = this.#monthBounds(month)
    const rows: PublicUsageRow[] = await db
      .from('public_ai_usages')
      .select('day', 'surface', 'conversations', 'tokens_used')
      .where('client_key', PUBLIC_AI_GLOBAL_CLIENT_KEY)
      .whereIn('surface', [...PUBLIC_AI_SURFACES])
      .where('day', '>=', start)
      .where('day', '<', end)
      .orderBy('day', 'desc')

    const totals = this.#emptyBySurface()
    const days = new Map<string, AdminAiUsagePublicDay>()
    for (const row of rows) {
      const day = this.#isoDay(row.day)
      const entry = days.get(day) ?? { day, bySurface: this.#emptyBySurface() }
      const conversations = Number(row.conversations)
      const tokensUsed = Number(row.tokens_used)
      entry.bySurface[row.surface] = { conversations, tokensUsed }
      totals[row.surface].conversations += conversations
      totals[row.surface].tokensUsed += tokensUsed
      days.set(day, entry)
    }

    return { totals, days: [...days.values()] }
  }

  /**
   * Total plateforme des `ADMIN_AI_USAGE_HISTORY_MONTHS` mois qui finissent à
   * `month`, du plus ancien au plus récent. Un mois sans ligne vaut zéro.
   */
  async history(month: string): Promise<AdminAiUsageMonthTotal[]> {
    const last = DateTime.fromFormat(month, MONTH_FORMAT)
    const months = Array.from({ length: ADMIN_AI_USAGE_HISTORY_MONTHS }, (_, index) =>
      last.minus({ months: ADMIN_AI_USAGE_HISTORY_MONTHS - 1 - index }).toFormat(MONTH_FORMAT)
    )
    const first = months[0]
    const { end } = this.#monthBounds(month)

    const [organizationRows, publicRows] = await Promise.all([
      this.#usages()
        .select('u.month')
        .sum('u.tokens_used as total')
        .whereIn('u.month', months)
        .groupBy('u.month') as Promise<MonthSumRow[]>,
      db
        .from('public_ai_usages')
        .select(db.raw(`to_char(day, 'YYYY-MM') as month`))
        .sum('tokens_used as total')
        .where('surface', PUBLIC_AI_GLOBAL_SURFACE)
        .where('client_key', PUBLIC_AI_GLOBAL_CLIENT_KEY)
        .where('day', '>=', this.#monthBounds(first).start)
        .where('day', '<', end)
        .groupByRaw(`to_char(day, 'YYYY-MM')`) as Promise<MonthSumRow[]>,
    ])

    const organizationByMonth = this.#byMonth(organizationRows)
    const publicByMonth = this.#byMonth(publicRows)
    return months.map((key) => ({
      month: key,
      organizationTokens: organizationByMonth.get(key) ?? 0,
      publicTokens: publicByMonth.get(key) ?? 0,
    }))
  }

  /** `ai_token_usages` (alias `u`) des organisations, démo exclue. */
  #usages() {
    return db
      .from('ai_token_usages as u')
      .join('organizations as o', 'o.id', 'u.organization_id')
      .whereNot('o.slug', DEMO_ORG_SLUG)
  }

  #ranking(month: string) {
    return (
      this.#usages()
        .select('o.id', 'o.name', 'o.plan', 'u.tokens_used')
        .where('u.month', month)
        // Une ligne à zéro ne porte qu'une réservation relâchée : rien consommé.
        .where('u.tokens_used', '>', 0)
        .orderBy('u.tokens_used', 'desc')
        .orderBy('o.id', 'asc')
    )
  }

  async #byokProviders(organizationIds: number[]): Promise<Map<number, AiProvider[]>> {
    const byOrganization = new Map<number, AiProvider[]>()
    if (organizationIds.length === 0) return byOrganization

    // Le fournisseur seulement : la clé chiffrée ne sort jamais d'ici.
    const rows: { organization_id: number; provider: AiProvider }[] = await db
      .from('organization_ai_keys')
      .select('organization_id', 'provider')
      .whereIn('organization_id', organizationIds)
      .orderBy('provider', 'asc')
    for (const row of rows) {
      const list = byOrganization.get(row.organization_id) ?? []
      list.push(row.provider)
      byOrganization.set(row.organization_id, list)
    }
    return byOrganization
  }

  #toRow(row: OrganizationUsageRow, byokProviders: AiProvider[]): AdminAiUsageOrganizationRow {
    const tokensUsed = Number(row.tokens_used)
    const quota = PLAN_LIMITS[row.plan]?.aiTokensPerMonth ?? null
    return {
      id: row.id,
      name: row.name,
      plan: row.plan,
      tokensUsed,
      quota,
      quotaShare: quota === null || quota <= 0 ? null : tokensUsed / quota,
      byokProviders,
    }
  }

  #emptyBySurface(): Record<PublicAiSurface, AdminAiUsageCounters> {
    return Object.fromEntries(
      PUBLIC_AI_SURFACES.map((surface) => [surface, { conversations: 0, tokensUsed: 0 }])
    ) as Record<PublicAiSurface, AdminAiUsageCounters>
  }

  #byMonth(rows: MonthSumRow[]): Map<string, number> {
    return new Map(rows.map((row) => [row.month, Number(row.total ?? 0)]))
  }

  /** Bornes `[start, end)` du mois, en dates `yyyy-MM-dd`. */
  #monthBounds(month: string): { start: string; end: string } {
    const start = DateTime.fromFormat(month, MONTH_FORMAT).startOf('month')
    return { start: start.toISODate()!, end: start.plus({ months: 1 }).toISODate()! }
  }

  /** Une colonne `date` arrive en `Date` (minuit local) ou en chaîne selon le pilote. */
  #isoDay(value: Date | string): string {
    if (typeof value === 'string') return value.slice(0, 10)
    return DateTime.fromJSDate(value).toISODate() ?? ''
  }
}
