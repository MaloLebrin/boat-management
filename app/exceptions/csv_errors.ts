import { DomainError } from '#exceptions/domain_error'

export class CsvImportValidationError extends Error {
  name = 'CsvImportValidationError'
  constructor(
    message: string,
    readonly errorCode: string
  ) {
    super(message)
  }
}

/**
 * Le fichier envoyé ne se lit pas : classeur `.xlsx` corrompu, ou un fichier
 * renommé en `.xlsx` qui n'est pas un classeur. Le contrôleur le traduit en
 * flash `flash.csv.fileUnreadable`.
 */
export class TableFileUnreadableError extends Error {
  name = 'TableFileUnreadableError'
  constructor(cause?: unknown) {
    super('Uploaded table file could not be read', cause === undefined ? undefined : { cause })
  }
}

/**
 * Un bateau importé entre en conflit avec la flotte (immatriculation déjà
 * prise entre l'aperçu et la confirmation, #872). Toute la transaction est
 * annulée : un nouvel aperçu marquera la ligne en doublon.
 */
export class BoatImportConflictError extends DomainError {
  name = 'BoatImportConflictError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.csv.boatsConflict'
  readonly redirectTo = '/settings/import'
}

/**
 * Import d'un type rattaché à un bateau sans bateau choisi : le validateur
 * l'empêche déjà, c'est le garde-fou du service (#872).
 */
export class ImportBoatRequiredError extends DomainError {
  name = 'ImportBoatRequiredError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.csv.boatNotFound'
  readonly redirectTo = '/settings/import'
}
