import env from '#start/env'
import {
  ADMIN_FREE_PERIOD_WATCH_DAYS,
  ADMIN_STRIPE_WEBHOOK_STALE_HOURS,
  ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS,
  ADMIN_SUBSCRIPTIONS_PER_PAGE,
  ADMIN_SUBSCRIPTIONS_WATCHLIST_LIMIT,
} from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { freePeriodEnd } from '#shared/helpers/free_period'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import { estimateMonthlyRevenueCents, MRR_STATUSES } from '#shared/helpers/subscription_mrr'
import type {
  AdminPaidPlan,
  AdminStripeWebhookHealth,
  AdminSubscriptionFilters,
  AdminSubscriptionFlag,
  AdminSubscriptionRow,
  AdminSubscriptionsOverview,
  AdminSubscriptionsPaginated,
  AdminSubscriptionsWatchlists,
  MrrSubscriptionInput,
} from '#shared/types/admin'
import type { BillingInterval, DiscountDuration, SubscriptionStatus } from '#shared/types/billing'
import type { PlanAddon, PlanModule, PlanTier } from '#shared/types/plan'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const STATUSES: SubscriptionStatus[] = [
  'active',
  'trialing',
  'past_due',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'unpaid',
  'paused',
]
const PAID_PLANS: AdminPaidPlan[] = ['pro', 'enterprise']
const INTERVALS: BillingInterval[] = ['month', 'year']
const FLAGS: Exclude<AdminSubscriptionFlag, ''>[] = [
  'free_period',
  'no_payment_method',
  'cancel_scheduled',
]

/** Statuts d'un abonnement terminé ou jamais commencé : hors répartition plan/périodicité. */
const ENDED_STATUSES: SubscriptionStatus[] = ['canceled', 'incomplete', 'incomplete_expired']

/** Colonnes lues pour une ligne : jamais de `SELECT *`. */
const ROW_COLUMNS = [
  'subscriptions.id',
  'subscriptions.organization_id',
  'subscriptions.plan_tier',
  'subscriptions.billing_interval',
  'subscriptions.status',
  'subscriptions.stripe_price_id',
  'subscriptions.stripe_subscription_id',
  'subscriptions.discount_name',
  'subscriptions.discount_percent_off',
  'subscriptions.discount_amount_off_cents',
  'subscriptions.discount_currency',
  'subscriptions.discount_duration',
  'subscriptions.discount_end',
  'subscriptions.has_payment_method',
  'subscriptions.free_period_reminded_for',
  'subscriptions.current_period_end',
  'subscriptions.cancel_at_period_end',
  'subscriptions.created_at',
  'organizations.name as organization_name',
  'organizations.stripe_customer_id',
] as const

/** Ligne brute : PostgreSQL rend les timestamps en `Date`. */
interface SubscriptionDbRow {
  id: number
  organization_id: number
  plan_tier: PlanTier
  billing_interval: BillingInterval
  status: SubscriptionStatus
  stripe_price_id: string
  stripe_subscription_id: string
  discount_name: string | null
  discount_percent_off: number | null
  discount_amount_off_cents: number | null
  discount_currency: string | null
  discount_duration: DiscountDuration | null
  discount_end: Date | null
  has_payment_method: boolean
  free_period_reminded_for: Date | null
  current_period_end: Date
  cancel_at_period_end: boolean
  created_at: Date
  organization_name: string
  stripe_customer_id: string | null
}

interface ModuleSumRow {
  organization_id: number
  module: PlanModule | PlanAddon
  quantity: string | number
}

function toIso(value: Date | null): string | null {
  return value ? (DateTime.fromJSDate(value).toISO() ?? null) : null
}

function sameInstant(a: Date | null, b: Date | null): boolean {
  return a !== null && b !== null && a.getTime() === b.getTime()
}

/**
 * Écran Abonnements du back-office plateforme (#1155), en lecture seule. Tout
 * vient des tables synchronisées par le webhook Stripe : **aucun appel à
 * l'API Stripe** au rendu. L'organisation démo est exclue.
 */
export default class AdminSubscriptionService {
  normalizeFilters(qs: Record<string, unknown>): AdminSubscriptionFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      status: normalizeEnum(qs.status, STATUSES, '' as const),
      plan: normalizeEnum(qs.plan, PAID_PLANS, '' as const),
      interval: normalizeEnum(qs.interval, INTERVALS, '' as const),
      flag: normalizeEnum(qs.flag, FLAGS, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  async search(
    filters: AdminSubscriptionFilters,
    now: DateTime = DateTime.now()
  ): Promise<AdminSubscriptionsPaginated> {
    const query = this.#rows()
    if (filters.q) query.whereILike('organizations.name', `%${escapeLike(filters.q)}%`)
    if (filters.status) query.where('subscriptions.status', filters.status)
    if (filters.plan) query.where('subscriptions.plan_tier', filters.plan)
    if (filters.interval) query.where('subscriptions.billing_interval', filters.interval)
    if (filters.flag === 'free_period') this.#whereFreePeriod(query, now)
    if (filters.flag === 'no_payment_method') query.where('subscriptions.has_payment_method', false)
    if (filters.flag === 'cancel_scheduled') {
      query.where('subscriptions.cancel_at_period_end', true)
    }
    query.orderBy('subscriptions.current_period_end', 'asc').orderBy('subscriptions.id', 'asc')

    const paginator = await query.paginate(filters.page, ADMIN_SUBSCRIPTIONS_PER_PAGE)
    const rows = paginator.all() as SubscriptionDbRow[]
    return {
      data: rows.map((row) => this.#toRow(row, now)),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  async overview(now: DateTime = DateTime.now()): Promise<AdminSubscriptionsOverview> {
    const [statusRows, billable] = await Promise.all([
      this.#outsideDemo(db.from('subscriptions'))
        .select('status', 'plan_tier', 'billing_interval')
        .count('* as total')
        .groupBy('status', 'plan_tier', 'billing_interval'),
      this.#rows().whereIn('subscriptions.status', [...MRR_STATUSES]),
    ])

    const overview: AdminSubscriptionsOverview = {
      byStatus: Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<
        SubscriptionStatus,
        number
      >,
      byPlan: { pro: 0, enterprise: 0 },
      byInterval: { month: 0, year: 0 },
      mrr: { estimatedCents: 0, countedSubscriptions: 0, offCatalogCount: 0 },
      cancelScheduled: { count: 0, estimatedCents: 0 },
    }

    for (const row of statusRows as Array<{
      status: SubscriptionStatus
      plan_tier: PlanTier
      billing_interval: BillingInterval
      total: string | number
    }>) {
      const total = Number(row.total)
      overview.byStatus[row.status] = (overview.byStatus[row.status] ?? 0) + total
      if (ENDED_STATUSES.includes(row.status)) continue
      if (row.plan_tier !== 'starter') overview.byPlan[row.plan_tier] += total
      overview.byInterval[row.billing_interval] += total
    }

    const subs = billable as SubscriptionDbRow[]
    const items = await this.#billedItems(subs.map((sub) => sub.organization_id))
    for (const sub of subs) {
      if (this.#isOffCatalog(sub)) {
        overview.mrr.offCatalogCount++
        continue
      }
      const cents = estimateMonthlyRevenueCents(
        this.#mrrInput(sub, items.get(sub.organization_id) ?? []),
        now.toJSDate()
      )
      overview.mrr.estimatedCents += cents
      overview.mrr.countedSubscriptions++
      if (sub.cancel_at_period_end) overview.cancelScheduled.estimatedCents += cents
    }

    overview.cancelScheduled.count = await this.#count(
      this.#outsideDemo(db.from('subscriptions'))
        .where('cancel_at_period_end', true)
        .whereNotIn('status', ENDED_STATUSES)
    )
    return overview
  }

  async watchlists(now: DateTime = DateTime.now()): Promise<AdminSubscriptionsWatchlists> {
    const limit = ADMIN_SUBSCRIPTIONS_WATCHLIST_LIMIT
    const freePeriods = this.#whereFreePeriod(this.#rows(), now)
      .where(
        'subscriptions.discount_end',
        '<=',
        now.plus({ days: ADMIN_FREE_PERIOD_WATCH_DAYS }).toSQL()!
      )
      .orderBy('subscriptions.discount_end', 'asc')
      .orderBy('subscriptions.id', 'asc')
      .limit(limit)
    // La date d'entrée en retard n'est pas stockée : la fin de la période en
    // cours est la meilleure approximation de « depuis quand ».
    const pastDue = this.#rows()
      .where('subscriptions.status', 'past_due')
      .orderBy('subscriptions.current_period_end', 'asc')
      .orderBy('subscriptions.id', 'asc')
      .limit(limit)
    const incomplete = this.#rows()
      .where('subscriptions.status', 'incomplete')
      .orderBy('subscriptions.created_at', 'asc')
      .orderBy('subscriptions.id', 'asc')
      .limit(limit)

    const [free, late, pending] = await Promise.all([freePeriods, pastDue, incomplete])
    const map = (rows: unknown[]) => (rows as SubscriptionDbRow[]).map((r) => this.#toRow(r, now))
    return { freePeriodsEnding: map(free), pastDue: map(late), incomplete: map(pending) }
  }

  async webhookHealth(now: DateTime = DateTime.now()): Promise<AdminStripeWebhookHealth> {
    const since = now.minus({ days: ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS }).toSQL()!
    const [last, byType] = await Promise.all([
      db.from('processed_stripe_events').max('processed_at as last').first(),
      db
        .from('processed_stripe_events')
        .select('type')
        .count('* as total')
        .where('processed_at', '>=', since)
        .groupBy('type')
        .orderBy('total', 'desc')
        .orderBy('type', 'asc'),
    ])

    const lastEvent = (last as { last: Date | null } | null)?.last ?? null
    const staleBefore = now.minus({ hours: ADMIN_STRIPE_WEBHOOK_STALE_HOURS }).toMillis()
    return {
      lastEventAt: toIso(lastEvent),
      stale: lastEvent === null || lastEvent.getTime() < staleBefore,
      eventsByType: (byType as Array<{ type: string; total: string | number }>).map((row) => ({
        type: row.type,
        count: Number(row.total),
      })),
    }
  }

  // ── Lecture ──────────────────────────────────────────────────────────────

  #rows() {
    return db
      .from('subscriptions')
      .join('organizations', 'organizations.id', 'subscriptions.organization_id')
      .whereNot('organizations.slug', DEMO_ORG_SLUG)
      .select(...ROW_COLUMNS)
  }

  /** Même définition que `freePeriodEnd` (#1144), en SQL. */
  #whereFreePeriod<Query extends ReturnType<typeof db.from>>(query: Query, now: DateTime): Query {
    return query
      .whereIn('subscriptions.status', ['active', 'trialing'])
      .where('subscriptions.discount_percent_off', '>=', 100)
      .where('subscriptions.discount_duration', 'repeating')
      .where('subscriptions.discount_end', '>', now.toSQL()!)
  }

  /** Écarte les lignes rattachées à l'organisation démo (`organization_id`). */
  #outsideDemo<Query extends ReturnType<typeof db.from>>(query: Query): Query {
    return query.whereNotIn(
      'organization_id',
      db.from('organizations').select('id').where('slug', DEMO_ORG_SLUG)
    )
  }

  async #count(query: ReturnType<typeof db.from>): Promise<number> {
    const row: { total: string | number } | null = await query.count('* as total').first()
    return Number(row?.total ?? 0)
  }

  /** Modules et add-ons **facturés** (`source = 'subscription'`) par organisation. */
  async #billedItems(
    organizationIds: number[]
  ): Promise<Map<number, MrrSubscriptionInput['items']>> {
    const byOrganization = new Map<number, MrrSubscriptionInput['items']>()
    if (organizationIds.length === 0) return byOrganization

    const rows = (await db
      .from('organization_modules')
      .select('organization_id', 'module')
      .sum('quantity as quantity')
      .whereIn('organization_id', organizationIds)
      .where('source', 'subscription')
      .groupBy('organization_id', 'module')) as ModuleSumRow[]

    for (const row of rows) {
      const list = byOrganization.get(row.organization_id) ?? []
      list.push({ key: row.module, quantity: Number(row.quantity) })
      byOrganization.set(row.organization_id, list)
    }
    return byOrganization
  }

  // ── Mise en forme ────────────────────────────────────────────────────────

  #mrrInput(sub: SubscriptionDbRow, items: MrrSubscriptionInput['items']): MrrSubscriptionInput {
    return {
      status: sub.status,
      planTier: sub.plan_tier,
      billingInterval: sub.billing_interval,
      discountPercentOff:
        sub.discount_percent_off === null ? null : Number(sub.discount_percent_off),
      discountAmountOffCents: sub.discount_amount_off_cents,
      discountEnd: toIso(sub.discount_end),
      items,
    }
  }

  /** Prix Stripe du plan configuré pour ce plan et cette périodicité. */
  #catalogPriceId(plan: AdminPaidPlan, interval: BillingInterval): string | undefined {
    const map: Record<`${AdminPaidPlan}_${BillingInterval}`, string | undefined> = {
      pro_month: env.get('STRIPE_PRO_MONTHLY_PRICE_ID'),
      pro_year: env.get('STRIPE_PRO_ANNUAL_PRICE_ID'),
      enterprise_month: env.get('STRIPE_ENTERPRISE_MONTHLY_PRICE_ID'),
      enterprise_year: env.get('STRIPE_ENTERPRISE_ANNUAL_PRICE_ID'),
    }
    return map[`${plan}_${interval}`]
  }

  #isOffCatalog(sub: SubscriptionDbRow): boolean {
    if (sub.plan_tier === 'starter') return true
    const expected = this.#catalogPriceId(sub.plan_tier, sub.billing_interval)
    return !expected || expected !== sub.stripe_price_id
  }

  /**
   * Racine du dashboard Stripe : `/test` tant que la clé n'est pas une clé
   * live, pour que le lien ouvre le bon environnement.
   */
  #stripeDashboardBase(): string {
    const key = env.get('STRIPE_SECRET_KEY')?.release() ?? ''
    const live = key.startsWith('sk_live_') || key.startsWith('rk_live_')
    return live ? 'https://dashboard.stripe.com' : 'https://dashboard.stripe.com/test'
  }

  #toRow(row: SubscriptionDbRow, now: DateTime): AdminSubscriptionRow {
    const discountEnd = toIso(row.discount_end)
    const hasDiscount = row.discount_percent_off !== null || row.discount_amount_off_cents !== null
    const freePeriodEndsAt = freePeriodEnd(
      {
        status: row.status,
        discountPercentOff:
          row.discount_percent_off === null ? null : Number(row.discount_percent_off),
        discountDuration: row.discount_duration,
        discountEnd,
      },
      now.toJSDate()
    )
    const base = this.#stripeDashboardBase()

    return {
      id: row.id,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
      planTier: row.plan_tier,
      billingInterval: row.billing_interval,
      status: row.status,
      discount: hasDiscount
        ? {
            name: row.discount_name,
            percentOff: row.discount_percent_off === null ? null : Number(row.discount_percent_off),
            amountOffCents: row.discount_amount_off_cents,
            currency: row.discount_currency,
            end: discountEnd,
          }
        : null,
      hasPaymentMethod: row.has_payment_method,
      freePeriodEndsAt,
      freePeriodReminded:
        freePeriodEndsAt !== null && sameInstant(row.free_period_reminded_for, row.discount_end),
      currentPeriodEnd: toIso(row.current_period_end)!,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      createdAt: toIso(row.created_at)!,
      offCatalog: row.plan_tier !== 'starter' && this.#isOffCatalog(row),
      stripeSubscriptionUrl: `${base}/subscriptions/${encodeURIComponent(row.stripe_subscription_id)}`,
      stripeCustomerUrl: row.stripe_customer_id
        ? `${base}/customers/${encodeURIComponent(row.stripe_customer_id)}`
        : null,
    }
  }
}
