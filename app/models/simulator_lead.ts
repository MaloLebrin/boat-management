import { BaseModel, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'
import type { SimulatorBoatInput } from '#shared/types/simulator'

export default class SimulatorLead extends BaseModel {
  static table = 'simulator_leads'

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare email: string

  @column()
  declare boatType: string

  @column()
  declare lengthM: number

  /** Année et catégorie : `null` sur un lead antérieur à #1314. */
  @column()
  declare yearBuilt: number | null

  @column()
  declare navigationCategory: SimulatorBoatInput['navigationCategory'] | null

  @column()
  declare hullWear: string | null

  @column()
  declare engineWear: string | null

  @column()
  declare safetyWear: string | null

  @column()
  declare riggingWear: string | null

  @column()
  declare winteringZone: string | null

  @column()
  declare totalMin: number

  @column()
  declare totalMax: number

  @column()
  declare locale: string

  /** Accord pour les relances J+3 et J+7 (#1314). `null` : refusé, retiré ou jamais demandé. */
  @column.dateTime()
  declare followUpConsentAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  /**
   * Dernière activité du prospect (#775). `create()` fait un `updateOrCreate`
   * clé sur l'e-mail : c'est cette date, et non `createdAt`, qui datte le
   * dernier contact — et c'est elle que regarde la rétention.
   */
  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
