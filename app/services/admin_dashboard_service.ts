import Organization from '#models/organization'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import {
  ADMIN_DASHBOARD_RECENT_DAYS,
  ADMIN_DASHBOARD_RECENT_ORGANIZATIONS,
  type AdminDashboardOverview,
} from '#shared/types/admin'
import type { PlanTier } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/** Une ligne `count(*) as total` : PostgreSQL rend un `bigint`, donc une chaîne. */
interface CountRow {
  total: string | number
}

/**
 * Indicateurs du tableau de bord `/admin` (#1121) : lecture seule, toutes
 * organisations confondues. Aucune donnée d'un client n'y est détaillée, hors
 * le nom des dernières organisations inscrites.
 *
 * Les comptes anonymisés ne sont pas des utilisateurs, et les bateaux en
 * corbeille ne sont pas comptés.
 */
@inject()
export default class AdminDashboardService {
  constructor(private aiTokenQuotaService: AiTokenQuotaService) {}

  async overview(now: DateTime = DateTime.now()): Promise<AdminDashboardOverview> {
    const since = now.minus({ days: ADMIN_DASHBOARD_RECENT_DAYS }).toSQL() ?? ''
    const month = this.aiTokenQuotaService.currentMonthKey()

    const [organizations, users, subscriptions, boats, contactMessages, aiTokens] =
      await Promise.all([
        this.#organizations(since),
        this.#users(since),
        this.#subscriptions(),
        this.#count(db.from('boats').whereNull('deleted_at')),
        this.#count(db.from('contact_messages').where('created_at', '>=', since)),
        this.#aiTokens(month),
      ])

    return {
      organizations,
      users,
      subscriptions,
      boats,
      contactMessagesRecently: contactMessages,
      aiTokens: { month, used: aiTokens },
    }
  }

  /** Dernières organisations inscrites, les plus récentes d'abord. */
  async recentOrganizations(): Promise<Organization[]> {
    return Organization.query()
      .select('id', 'name', 'plan', 'createdAt')
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .limit(ADMIN_DASHBOARD_RECENT_ORGANIZATIONS)
  }

  async #organizations(since: string): Promise<AdminDashboardOverview['organizations']> {
    const byPlan: Record<PlanTier, number> = { starter: 0, pro: 0, enterprise: 0 }
    const rows: (CountRow & { plan: PlanTier })[] = await db
      .from('organizations')
      .select('plan')
      .count('* as total')
      .groupBy('plan')
    for (const row of rows) {
      if (row.plan in byPlan) byPlan[row.plan] = Number(row.total)
    }

    const [newRecently, pendingDeletion] = await Promise.all([
      this.#count(db.from('organizations').where('created_at', '>=', since)),
      this.#count(db.from('organizations').whereNotNull('deletion_requested_at')),
    ])

    return {
      total: byPlan.starter + byPlan.pro + byPlan.enterprise,
      newRecently,
      byPlan,
      pendingDeletion,
    }
  }

  async #users(since: string): Promise<AdminDashboardOverview['users']> {
    const users = () => db.from('users').whereNull('anonymized_at')
    const [total, newRecently, activeRecently] = await Promise.all([
      this.#count(users()),
      this.#count(users().where('created_at', '>=', since)),
      this.#count(users().where('last_login_at', '>=', since)),
    ])
    return { total, newRecently, activeRecently }
  }

  async #subscriptions(): Promise<AdminDashboardOverview['subscriptions']> {
    const [active, pastDue] = await Promise.all([
      this.#count(db.from('subscriptions').whereIn('status', ['active', 'trialing'])),
      this.#count(db.from('subscriptions').where('status', 'past_due')),
    ])
    return { active, pastDue }
  }

  async #aiTokens(month: string): Promise<number> {
    const row: { used: string | number | null } | null = await db
      .from('ai_token_usages')
      .where('month', month)
      .sum('tokens_used as used')
      .first()
    return Number(row?.used ?? 0)
  }

  async #count(query: ReturnType<typeof db.from>): Promise<number> {
    const row: CountRow | null = await query.count('* as total').first()
    return Number(row?.total ?? 0)
  }
}
