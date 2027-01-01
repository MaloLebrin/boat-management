import {
  AdminAnnouncementNotFoundError,
  AdminAnnouncementUnchangedError,
} from '#exceptions/platform_admin_errors'
import PlatformAnnouncement from '#models/platform_announcement'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  ADMIN_ANNOUNCEMENT_EXCERPT_LENGTH,
  ADMIN_ANNOUNCEMENTS_PER_PAGE,
} from '#shared/constants/admin'
import { clampInt, isPgIntegerId, normalizeEnum, toIntegerOrUndefined } from '#shared/helpers/query'
import {
  ADMIN_ANNOUNCEMENT_FIELDS,
  type AdminAnnouncementField,
  type AdminAnnouncementFilters,
  type AdminAnnouncementInput,
  type PlatformAdminActor,
} from '#shared/types/admin'
import { ANNOUNCEMENT_STATUSES } from '#shared/types/announcement'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

const COLUMNS = [
  'id',
  'kind',
  'audience',
  'message_fr',
  'message_en',
  'starts_at',
  'ends_at',
  'created_at',
  'updated_at',
] as const

/**
 * Annonces plateforme au back-office (#1364). Chaque écriture est consignée au
 * journal des actions admin, dans sa transaction ; ce que lisent les clients
 * vit dans `PlatformAnnouncementService`.
 */
@inject()
export default class AdminAnnouncementService {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  normalizeFilters(qs: Record<string, unknown>): AdminAnnouncementFilters {
    return {
      status: normalizeEnum(qs.status, ANNOUNCEMENT_STATUSES, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /** Une page au-delà de la dernière rend la dernière, comme les autres listes. */
  async search(filters: AdminAnnouncementFilters, now: DateTime = DateTime.now()) {
    const paginator = await this.#query(filters, now).paginate(
      filters.page,
      ADMIN_ANNOUNCEMENTS_PER_PAGE
    )
    if (paginator.total === 0 || filters.page <= paginator.lastPage) return paginator
    return this.#query(filters, now).paginate(paginator.lastPage, ADMIN_ANNOUNCEMENTS_PER_PAGE)
  }

  async find(id: number): Promise<PlatformAnnouncement> {
    const announcement = isPgIntegerId(id)
      ? await PlatformAnnouncement.query()
          .select(...COLUMNS)
          .where('id', id)
          .first()
      : null
    if (!announcement) throw new AdminAnnouncementNotFoundError()
    return announcement
  }

  async create(
    input: AdminAnnouncementInput,
    actor: PlatformAdminActor
  ): Promise<PlatformAnnouncement> {
    return db.transaction(async (trx) => {
      const announcement = await PlatformAnnouncement.create(input, {
        client: trx,
      })
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'announcementCreated',
          targetType: 'announcement',
          targetId: String(announcement.id),
          organizationId: null,
          metadata: {
            before: null,
            after: this.#excerpt(announcement),
            expiresAt: this.#endIso(announcement),
          },
        },
        trx
      )
      return announcement
    })
  }

  async update(
    id: number,
    input: AdminAnnouncementInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    await db.transaction(async (trx) => {
      const announcement = await this.#lock(id, trx)
      const changed = ADMIN_ANNOUNCEMENT_FIELDS.filter(
        (field) => !this.#isSame(announcement, input, field)
      )
      if (changed.length === 0) throw new AdminAnnouncementUnchangedError()

      const before = this.#excerpt(announcement)
      await announcement.merge(input).save()
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'announcementUpdated',
          targetType: 'announcement',
          targetId: String(announcement.id),
          organizationId: null,
          metadata: {
            before,
            after: this.#excerpt(announcement),
            expiresAt: this.#endIso(announcement),
            fields: changed,
          },
        },
        trx
      )
    })
  }

  async delete(id: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const announcement = await this.#lock(id, trx)
      const before = this.#excerpt(announcement)
      await announcement.delete()
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'announcementDeleted',
          targetType: 'announcement',
          targetId: String(id),
          organizationId: null,
          metadata: { before, after: null },
        },
        trx
      )
    })
  }

  #query(filters: AdminAnnouncementFilters, now: DateTime) {
    const instant = now.toJSDate()
    const query = PlatformAnnouncement.query().select(...COLUMNS)
    if (filters.status === 'scheduled') query.where('starts_at', '>', instant)
    if (filters.status === 'ended') query.where('ends_at', '<=', instant)
    if (filters.status === 'active') {
      query.where('starts_at', '<=', instant).where('ends_at', '>', instant)
    }
    return query.orderBy('starts_at', 'desc').orderBy('id', 'desc')
  }

  async #lock(id: number, trx: TransactionClientContract): Promise<PlatformAnnouncement> {
    const announcement = isPgIntegerId(id)
      ? await PlatformAnnouncement.query({ client: trx })
          .select(...COLUMNS)
          .where('id', id)
          .forUpdate()
          .first()
      : null
    if (!announcement) throw new AdminAnnouncementNotFoundError()
    return announcement
  }

  #isSame(
    current: PlatformAnnouncement,
    next: AdminAnnouncementInput,
    field: AdminAnnouncementField
  ): boolean {
    if (field === 'startsAt' || field === 'endsAt') {
      return current[field].toMillis() === next[field].toMillis()
    }
    return current[field] === next[field]
  }

  #excerpt(announcement: PlatformAnnouncement): string {
    const message = announcement.messageFr
    return message.length > ADMIN_ANNOUNCEMENT_EXCERPT_LENGTH
      ? `${message.slice(0, ADMIN_ANNOUNCEMENT_EXCERPT_LENGTH - 1).trimEnd()}…`
      : message
  }

  #endIso(announcement: PlatformAnnouncement): string | undefined {
    return announcement.endsAt.toISO() ?? undefined
  }
}
