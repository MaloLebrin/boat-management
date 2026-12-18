import User from '#models/user'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'
import type { ContactFleetSize, ContactMessageStatus, ContactSubject } from '#shared/types/contact'

export default class ContactMessage extends BaseModel {
  static table = 'contact_messages'

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare subject: ContactSubject

  @column()
  declare firstName: string

  @column()
  declare lastName: string

  @column()
  declare email: string

  @column()
  declare organization: string | null

  @column()
  declare fleetSize: ContactFleetSize | null

  @column()
  declare message: string

  @column()
  declare locale: string

  @column()
  declare ipAddress: string | null

  /** Traitement au back-office plateforme (#1136). */
  @column()
  declare status: ContactMessageStatus

  @column.dateTime()
  declare handledAt: DateTime | null

  /** Admin qui a clos le message (traité ou archivé). */
  @column()
  declare handledBy: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => User, { foreignKey: 'handledBy' })
  declare handler: BelongsTo<typeof User>
}
