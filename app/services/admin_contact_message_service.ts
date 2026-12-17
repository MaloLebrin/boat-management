import { AdminContactMessageNotFoundError } from '#exceptions/platform_admin_errors'
import ContactMessage from '#models/contact_message'
import {
  ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH,
  ADMIN_CONTACT_MESSAGES_PER_PAGE,
  ADMIN_DASHBOARD_RECENT_DAYS,
} from '#shared/constants/admin'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import {
  ADMIN_CONTACT_MESSAGE_PERIODS,
  type AdminContactMessageFilters,
  type AdminContactMessageRow,
  type AdminContactMessagesPaginated,
} from '#shared/types/admin'
import { CONTACT_SUBJECTS, type ContactSubject } from '#shared/types/contact'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/** Ligne brute de la liste, telle que PostgreSQL la rend. */
interface ContactMessageListRow {
  id: string
  subject: ContactSubject
  first_name: string
  last_name: string
  email: string
  organization: string | null
  excerpt: string
  created_at: Date
}

const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

/**
 * Écran Messages de contact du back-office plateforme (#1125) : relire les
 * messages du formulaire public, en lecture seule.
 *
 * Colonnes explicites : l'adresse IP (`ip_address`), gardée pour la lutte
 * contre l'abus, ne sort jamais d'ici.
 */
export default class AdminContactMessageService {
  normalizeFilters(qs: Record<string, unknown>): AdminContactMessageFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      subject: normalizeEnum(qs.subject, CONTACT_SUBJECTS, '' as const),
      period: normalizeEnum(qs.period, ADMIN_CONTACT_MESSAGE_PERIODS, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /**
   * Une page au-delà de la dernière (URL saisie à la main, message purgé entre
   * deux visites) rend la dernière page plutôt qu'une liste vide sous un
   * compteur non nul : `meta.currentPage` dit la page réellement servie.
   */
  async search(
    filters: AdminContactMessageFilters,
    now: DateTime = DateTime.now()
  ): Promise<AdminContactMessagesPaginated> {
    let paginator = await this.#query(filters, now).paginate(
      filters.page,
      ADMIN_CONTACT_MESSAGES_PER_PAGE
    )
    if (paginator.total > 0 && filters.page > paginator.lastPage) {
      paginator = await this.#query(filters, now).paginate(
        paginator.lastPage,
        ADMIN_CONTACT_MESSAGES_PER_PAGE
      )
    }
    const rows = paginator.all() as ContactMessageListRow[]

    return {
      data: rows.map((row) => this.#toRow(row)),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  #query(filters: AdminContactMessageFilters, now: DateTime) {
    const query = db
      .from('contact_messages')
      .select('id', 'subject', 'first_name', 'last_name', 'email', 'organization', 'created_at')
      .select(db.raw('left(message, ?) as excerpt', [ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH]))

    if (filters.q) {
      const needle = `%${escapeLike(filters.q)}%`
      query.where((sub) => {
        sub
          .whereILike('email', needle)
          .orWhereILike('organization', needle)
          // Nom complet dans les deux ordres : « Jean Dupont » comme « Dupont Jean ».
          .orWhereRaw(`concat_ws(' ', first_name, last_name) ilike ?`, [needle])
          .orWhereRaw(`concat_ws(' ', last_name, first_name) ilike ?`, [needle])
      })
    }
    if (filters.subject) query.where('subject', filters.subject)
    if (filters.period === 'recent') {
      query.where('created_at', '>=', now.minus({ days: ADMIN_DASHBOARD_RECENT_DAYS }).toJSDate())
    }

    return query.orderBy('created_at', 'desc').orderBy('id', 'desc')
  }

  async find(id: string): Promise<ContactMessage> {
    // La route filtre déjà le format ; on garde le contrôle ici pour qu'un
    // appel direct ne fasse pas échouer PostgreSQL sur un uuid invalide.
    if (!UUID_PATTERN.test(id)) throw new AdminContactMessageNotFoundError()

    const message = await ContactMessage.query()
      .select(
        'id',
        'subject',
        'firstName',
        'lastName',
        'email',
        'organization',
        'fleetSize',
        'message',
        'locale',
        'createdAt'
      )
      .where('id', id)
      .first()
    if (!message) throw new AdminContactMessageNotFoundError()
    return message
  }

  #toRow(row: ContactMessageListRow): AdminContactMessageRow {
    return {
      id: row.id,
      subject: row.subject,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      organization: row.organization,
      excerpt: row.excerpt,
      createdAt: DateTime.fromJSDate(row.created_at).toISO() ?? '',
    }
  }
}
