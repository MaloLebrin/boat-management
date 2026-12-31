import Organization from '#models/organization'
import AdminDataTransferService from '#services/admin_data_transfer_service'
import AdminJobService from '#services/admin_job_service'
import {
  ADMIN_DASHBOARD_RECENT_DAYS,
  ADMIN_DASHBOARD_RECENT_ORGANIZATIONS,
} from '#shared/constants/admin'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminAiTokens, AdminDashboardOverview, AiTokenSumsRow } from '#shared/types/admin'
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
 * Ne sont pas comptés : les comptes anonymisés, les bateaux en corbeille et
 * **la démo publique** — son organisation, son compte et leurs données sont
 * supprimés puis recréés chaque nuit (`DemoService.reset`) : comptés, ils
 * passeraient pour une inscription quotidienne et un utilisateur actif.
 */
@inject()
export default class AdminDashboardService {
  constructor(
    private adminJobService: AdminJobService,
    private adminDataTransferService: AdminDataTransferService
  ) {}

  async overview(now: DateTime = DateTime.now()): Promise<AdminDashboardOverview> {
    const since = now.minus({ days: ADMIN_DASHBOARD_RECENT_DAYS }).toSQL() ?? ''
    const month = now.toFormat('yyyy-MM')

    const [
      organizations,
      users,
      subscriptions,
      boats,
      contactMessages,
      contactMessagesUnhandled,
      simulatorLeads,
      simulatorLeadsRecently,
      aiTokens,
      jobs,
      dataTransfers,
    ] = await Promise.all([
      this.#organizations(since),
      this.#users(since),
      this.#subscriptions(),
      this.#count(this.#outsideDemo(db.from('boats').whereNull('deleted_at'))),
      this.#count(db.from('contact_messages').where('created_at', '>=', since)),
      // À traiter : statut `new`, quelle que soit la date de réception (#1136).
      this.#count(db.from('contact_messages').where('status', 'new')),
      // Leads du simulateur (#1335).
      this.#count(db.from('simulator_leads')),
      this.#count(db.from('simulator_leads').where('created_at', '>=', since)),
      this.#aiTokens(month),
      // Santé des jobs (#1159) : échecs récents et tâches planifiées en retard.
      this.adminJobService.summary(now),
      this.adminDataTransferService.summary(now),
    ])

    return {
      organizations,
      users,
      subscriptions,
      boats,
      contactMessagesRecently: contactMessages,
      contactMessagesUnhandled,
      simulatorLeads: { total: simulatorLeads, newRecently: simulatorLeadsRecently },
      aiTokens: { month, ...aiTokens },
      jobs,
      dataTransfers,
    }
  }

  /** Dernières organisations inscrites, les plus récentes d'abord, démo exclue. */
  async recentOrganizations(): Promise<Organization[]> {
    return Organization.query()
      .select('id', 'name', 'plan', 'createdAt')
      .whereNot('slug', DEMO_ORG_SLUG)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .limit(ADMIN_DASHBOARD_RECENT_ORGANIZATIONS)
  }

  async #organizations(since: string): Promise<AdminDashboardOverview['organizations']> {
    const organizations = () => db.from('organizations').whereNot('slug', DEMO_ORG_SLUG)
    const byPlan: Record<PlanTier, number> = { starter: 0, pro: 0, enterprise: 0 }
    const rows: (CountRow & { plan: PlanTier })[] = await organizations()
      .select('plan')
      .count('* as total')
      .groupBy('plan')
    for (const row of rows) {
      if (row.plan in byPlan) byPlan[row.plan] = Number(row.total)
    }

    const [newRecently, pendingDeletion] = await Promise.all([
      this.#count(organizations().where('created_at', '>=', since)),
      this.#count(organizations().whereNotNull('deletion_requested_at')),
    ])

    return {
      total: byPlan.starter + byPlan.pro + byPlan.enterprise,
      newRecently,
      byPlan,
      pendingDeletion,
    }
  }

  async #users(since: string): Promise<AdminDashboardOverview['users']> {
    const users = () => db.from('users').whereNull('anonymized_at').whereNot('email', DEMO_EMAIL)
    const [total, newRecently, activeRecently] = await Promise.all([
      this.#count(users()),
      this.#count(users().where('created_at', '>=', since)),
      this.#count(users().where('last_login_at', '>=', since)),
    ])
    return { total, newRecently, activeRecently }
  }

  async #subscriptions(): Promise<AdminDashboardOverview['subscriptions']> {
    const subscriptions = () => this.#outsideDemo(db.from('subscriptions'))
    const [active, pastDue] = await Promise.all([
      this.#count(subscriptions().whereIn('status', ['active', 'trialing'])),
      this.#count(subscriptions().where('status', 'past_due')),
    ])
    return { active, pastDue }
  }

  async #aiTokens(month: string): Promise<Pick<AdminAiTokens, 'used' | 'byokUsed'>> {
    const row: AiTokenSumsRow | null = await this.#outsideDemo(
      db.from('ai_token_usages').where('month', month)
    )
      .sum('tokens_used as used')
      .sum('byok_tokens_used as byok_used')
      .first()
    return { used: Number(row?.used ?? 0), byokUsed: Number(row?.byok_used ?? 0) }
  }

  /** Écarte les lignes rattachées à l'organisation démo (`organization_id`). */
  #outsideDemo<Query extends ReturnType<typeof db.from>>(query: Query): Query {
    return query.whereNotIn(
      'organization_id',
      db.from('organizations').select('id').where('slug', DEMO_ORG_SLUG)
    )
  }

  async #count(query: ReturnType<typeof db.from>): Promise<number> {
    const row: CountRow | null = await query.count('* as total').first()
    return Number(row?.total ?? 0)
  }
}
