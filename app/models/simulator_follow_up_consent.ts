import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { DateTime } from 'luxon'
import SimulatorLead from '#models/simulator_lead'

/**
 * Un accord pour les relances J+3 et J+7 du simulateur (#1314). Une ligne par
 * accord, jamais réécrite : ses dates prouvent ce qui était permis à l'envoi.
 */
export default class SimulatorFollowUpConsent extends BaseModel {
  static table = 'simulator_follow_up_consents'

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare simulatorLeadId: string

  /** Case cochée. Ne suffit pas : l'adresse peut être celle d'un tiers. */
  @column.dateTime()
  declare requestedAt: DateTime

  /** Confirmé depuis l'e-mail du rapport ; les relances partent de cette date. */
  @column.dateTime()
  declare confirmedAt: DateTime | null

  @column.dateTime()
  declare withdrawnAt: DateTime | null

  @belongsTo(() => SimulatorLead)
  declare simulatorLead: BelongsTo<typeof SimulatorLead>
}
