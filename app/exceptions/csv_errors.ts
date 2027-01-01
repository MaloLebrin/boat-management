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
 * ou nom pris entre l'aperçu et la confirmation, corbeille comprise, #872). Toute la transaction est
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

/**
 * Le demandeur d'un import en file n'existe plus, ou travaille dans une autre
 * organisation que celle de l'aperçu (#872). Levée et traitée par le job.
 */
export class ImportRequesterUnavailableError extends Error {
  name = 'ImportRequesterUnavailableError'
}

/**
 * Le demandeur d'un import en file est suspendu, ou n'a plus le droit d'importer
 * (`import.run`). Levée par le job, et avant une relance du support (#1365).
 */
export class ImportRequesterNotAllowedError extends Error {
  name = 'ImportRequesterNotAllowedError'
}

/**
 * Le demandeur a changé d'organisation entre l'aperçu et la confirmation
 * (#872) : l'aperçu ne vaut que pour l'organisation contre laquelle doublons
 * et plafond ont été vérifiés. L'attente est supprimée.
 */
export class ImportOrganizationChangedError extends DomainError {
  name = 'ImportOrganizationChangedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.csv.organizationChanged'
  readonly redirectTo = '/settings/import'
}
