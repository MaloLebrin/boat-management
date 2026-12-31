import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'
import Boat from '#models/boat'
import User from '#models/user'
import type {
  CsvImportRows,
  CsvImportType,
  ImportFailureReason,
  PendingImportStatus,
} from '#shared/types/csv'

/**
 * Import CSV en attente de confirmation (#774).
 *
 * Remplace le transit des lignes par la session, qui ne tenait pas dans un
 * cookie dès quelques centaines de lignes. Une ligne au plus par utilisateur.
 */
export default class PendingImport extends BaseModel {
  static table = 'pending_imports'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number

  /**
   * Organisation contre laquelle l'aperçu a vérifié doublons et plafond
   * (#872). `null` seulement pour une attente antérieure à la colonne.
   */
  @column()
  declare organizationId: number | null

  /** `null` pour un import de flotte (`boats`, `clients`, #872). */
  @column()
  declare boatId: number | null

  @column()
  declare type: CsvImportType

  /**
   * Lignes validées, de la forme que `type` annonce (`MaintenanceImportRow[]`,
   * `ExpenseImportRow[]`, `BoatImportRow[]` ou `ClientImportRow[]`) — voir
   * `runImport`.
   */
  @column({
    prepare: (value: CsvImportRows) => JSON.stringify(value),
  })
  declare rows: CsvImportRows

  /**
   * `queued` : confié au job `ProcessCsvImport` (#934), plus confirmable.
   * `failed` : le job a échoué, l'attente est gardée pour le support (#1365).
   */
  @column()
  declare status: PendingImportStatus

  @column.dateTime()
  declare queuedAt: DateTime | null

  @column.dateTime()
  declare failedAt: DateTime | null

  @column()
  declare failureReason: ImportFailureReason | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Boat)
  declare boat: BelongsTo<typeof Boat>
}
