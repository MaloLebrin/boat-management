import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  ADMIN_DASHBOARD_RECENT_DAYS,
  ADMIN_SIMULATOR_LEADS_PER_PAGE,
} from '#shared/constants/admin'
import { APP_LOCALES } from '#shared/helpers/locale_path'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import {
  ADMIN_SIMULATOR_LEAD_CONSENTS,
  ADMIN_SIMULATOR_LEAD_CONVERSIONS,
  ADMIN_SIMULATOR_LEAD_PERIODS,
  type AdminSimulatorLeadFilters,
  type AdminSimulatorLeadListRow,
  type AdminSimulatorLeadOverview,
  type AdminSimulatorLeadPage,
  type AdminSimulatorLeadRecord,
  type PlatformAdminActor,
} from '#shared/types/admin'
import { SIMULATOR_BOAT_TYPES } from '#shared/types/simulator'
import { mailboxSql } from '#utils/email_mailbox'
import { followUpReminderState, simulatorFollowUpKey } from '#utils/simulator_follow_up_sequence'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/** Dernier accord demandé : c'est lui qui vaut, et sa séquence qu'on affiche. */
const CONSENT_JOIN = `left join lateral (
  select c.id, c.confirmed_at, c.withdrawn_at
  from simulator_follow_up_consents c
  where c.simulator_lead_id = l.id
  order by c.requested_at desc
  limit 1
) consent on true`

/** Compte de la même personne ; le plus ancien s'il y en a plusieurs. */
const ACCOUNT_JOIN = `left join (
  select distinct on (mailbox) mailbox, id, created_at
  from (
    select ${mailboxSql('email')} as mailbox, id, created_at
    from users
    where anonymized_at is null
  ) accounts
  order by mailbox, created_at, id
) account on account.mailbox = ${mailboxSql('l.email')}`

const CONSENT_SQL = `case
  when consent.id is null then 'none'
  when consent.withdrawn_at is not null then 'withdrawn'
  when consent.confirmed_at is null then 'pending'
  else 'confirmed'
end`

const CONVERSION_SQL = `case
  when account.id is null then 'notConverted'
  when account.created_at < l.created_at then 'existingCustomer'
  else 'converted'
end`

/**
 * Leads du simulateur au back-office plateforme (#1335), en lecture seule : où
 * en sont leurs relances et combien ont créé un compte. La conversion est un
 * rapprochement d'adresse : une inscription avec une autre adresse n'est pas
 * comptée, un compte anonymisé n'est plus rapprochable.
 */
@inject()
export default class AdminSimulatorLeadService {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  normalizeFilters(qs: Record<string, unknown>): AdminSimulatorLeadFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      period: normalizeEnum(qs.period, ADMIN_SIMULATOR_LEAD_PERIODS, '' as const),
      boatType: normalizeEnum(qs.boatType, SIMULATOR_BOAT_TYPES, '' as const),
      locale: normalizeEnum(qs.locale, APP_LOCALES, '' as const),
      conversion: normalizeEnum(qs.conversion, ADMIN_SIMULATOR_LEAD_CONVERSIONS, '' as const),
      consent: normalizeEnum(qs.consent, ADMIN_SIMULATOR_LEAD_CONSENTS, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /** Indicateurs de tous les leads conservés, quels que soient les filtres. */
  async overview(now: DateTime = DateTime.now()): Promise<AdminSimulatorLeadOverview> {
    const since = this.#recentSince(now)
    const [leads, shares] = await Promise.all([
      this.#base(db)
        .select(
          db.raw('count(*)::int as total'),
          db.raw('count(*) filter (where l.created_at >= ?)::int as new_recently', [since]),
          db.raw(`count(*) filter (where ${CONVERSION_SQL} = 'converted')::int as converted`),
          db.raw(
            `count(*) filter (where ${CONVERSION_SQL} = 'existingCustomer')::int as existing_customers`
          ),
          db.raw(`count(*) filter (where ${CONSENT_SQL} = 'confirmed')::int as consented`)
        )
        .first(),
      db
        .from('simulator_shares')
        .select(
          db.raw('count(*) filter (where created_at >= ?)::int as created_recently', [since]),
          db.raw('count(*) filter (where expires_at > ?)::int as active', [now.toJSDate()])
        )
        .first(),
    ])

    const prospects = leads.total - leads.existing_customers
    return {
      total: leads.total,
      newRecently: leads.new_recently,
      converted: leads.converted,
      existingCustomers: leads.existing_customers,
      conversionRate: prospects > 0 ? leads.converted / prospects : null,
      consented: leads.consented,
      shares: { createdRecently: shares.created_recently, active: shares.active },
    }
  }

  /**
   * Dernier contact d'abord. Une page au-delà de la dernière rend la dernière :
   * `meta.currentPage` dit la page réellement servie.
   */
  async search(
    filters: AdminSimulatorLeadFilters,
    now: DateTime = DateTime.now()
  ): Promise<AdminSimulatorLeadPage> {
    const perPage = ADMIN_SIMULATOR_LEADS_PER_PAGE
    let paginator = await this.#list(db, filters, now).paginate(filters.page, perPage)
    if (paginator.total > 0 && filters.page > paginator.lastPage) {
      paginator = await this.#list(db, filters, now).paginate(paginator.lastPage, perPage)
    }
    const rows = paginator.all() as AdminSimulatorLeadListRow[]

    return {
      records: rows.map((row) => this.#toRecord(row, now)),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  /**
   * Tous les leads des filtres, sans pagination. L'export sort des données
   * personnelles : il est consigné au journal, avec son nombre de lignes mais
   * ni recherche ni adresse.
   */
  async export(
    filters: AdminSimulatorLeadFilters,
    actor: PlatformAdminActor,
    now: DateTime = DateTime.now()
  ): Promise<AdminSimulatorLeadRecord[]> {
    return db.transaction(async (trx) => {
      const rows: AdminSimulatorLeadListRow[] = await this.#list(trx, filters, now)
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'simulatorLeadsExported',
          targetType: 'simulatorLeads',
          targetId: 'all',
          organizationId: null,
          metadata: { before: null, after: null, count: rows.length },
        },
        trx
      )
      return rows.map((row) => this.#toRecord(row, now))
    })
  }

  #recentSince(now: DateTime): Date {
    return now.minus({ days: ADMIN_DASHBOARD_RECENT_DAYS }).toJSDate()
  }

  /** Une ligne par lead : chaque jointure en rend au plus une. */
  #base(client: Pick<QueryClientContract, 'from'>) {
    return client.from('simulator_leads as l').joinRaw(CONSENT_JOIN).joinRaw(ACCOUNT_JOIN)
  }

  #list(
    client: Pick<QueryClientContract, 'from'>,
    filters: AdminSimulatorLeadFilters,
    now: DateTime
  ) {
    const query = this.#base(client)
      .joinRaw('left join queue_dedup_keys d3 on d3.key = ? || consent.id', [
        simulatorFollowUpKey('d3', ''),
      ])
      .joinRaw('left join queue_dedup_keys d7 on d7.key = ? || consent.id', [
        simulatorFollowUpKey('d7', ''),
      ])
      .select(
        'l.id',
        'l.email',
        'l.boat_type',
        'l.length_m',
        'l.hull_wear',
        'l.engine_wear',
        'l.safety_wear',
        'l.rigging_wear',
        'l.wintering_zone',
        'l.total_min',
        'l.total_max',
        'l.locale',
        'l.created_at',
        'l.updated_at'
      )
      .select(
        'consent.confirmed_at',
        'account.id as user_id',
        'd3.status as d3_status',
        'd7.status as d7_status'
      )
      .select(db.raw(`${CONSENT_SQL} as consent`), db.raw(`${CONVERSION_SQL} as conversion`))

    if (filters.q) query.whereILike('l.email', `%${escapeLike(filters.q)}%`)
    if (filters.period === 'recent') query.where('l.updated_at', '>=', this.#recentSince(now))
    if (filters.boatType) query.where('l.boat_type', filters.boatType)
    if (filters.locale) query.where('l.locale', filters.locale)
    if (filters.conversion) query.whereRaw(`${CONVERSION_SQL} = ?`, [filters.conversion])
    if (filters.consent) query.whereRaw(`${CONSENT_SQL} = ?`, [filters.consent])

    return query.orderBy('l.updated_at', 'desc').orderBy('l.id', 'desc')
  }

  #toRecord(row: AdminSimulatorLeadListRow, now: DateTime): AdminSimulatorLeadRecord {
    const sequence = {
      confirmedAt: row.confirmed_at ? DateTime.fromJSDate(row.confirmed_at) : null,
      withdrawn: row.consent === 'withdrawn',
      hasAccount: row.user_id !== null,
    }
    return {
      id: row.id,
      email: row.email,
      boatType: row.boat_type,
      lengthM: row.length_m,
      hullWear: row.hull_wear,
      engineWear: row.engine_wear,
      safetyWear: row.safety_wear,
      riggingWear: row.rigging_wear,
      winteringZone: row.wintering_zone,
      totalMin: row.total_min,
      totalMax: row.total_max,
      locale: row.locale,
      firstContactAt: DateTime.fromJSDate(row.created_at),
      lastContactAt: DateTime.fromJSDate(row.updated_at),
      consent: row.consent,
      reminders: {
        d3: followUpReminderState({ step: 'd3', keyStatus: row.d3_status, ...sequence }, now),
        d7: followUpReminderState({ step: 'd7', keyStatus: row.d7_status, ...sequence }, now),
      },
      conversion: row.conversion,
      userId: row.user_id,
    }
  }
}
