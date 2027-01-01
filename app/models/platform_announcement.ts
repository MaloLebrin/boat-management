import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import type { AnnouncementAudience, AnnouncementKind } from '#shared/types/announcement'

/** Annonce plateforme (#1364), affichée en bandeau de `startsAt` inclus à `endsAt` exclu. */
export default class PlatformAnnouncement extends BaseModel {
  static table = 'platform_announcements'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare kind: AnnouncementKind

  @column()
  declare audience: AnnouncementAudience

  @column()
  declare messageFr: string

  @column()
  declare messageEn: string

  @column.dateTime()
  declare startsAt: DateTime

  @column.dateTime()
  declare endsAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
