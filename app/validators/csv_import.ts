import vine from '@vinejs/vine'
import { CSV_IMPORT_EXTNAMES, CSV_IMPORT_MAX_FILE_SIZE_MB } from '#shared/constants/csv_import'
import { BOAT_SCOPED_IMPORT_TYPES, CSV_IMPORT_TYPES } from '#shared/types/csv'

/**
 * Le bateau n'est requis que pour les types qui s'écrivent sur un bateau
 * (maintenance, dépenses) ; la flotte et les clients s'en passent (#872).
 */
const boatIdField = () =>
  vine
    .number()
    .positive()
    .optional()
    .requiredWhen('type', 'in', [...BOAT_SCOPED_IMPORT_TYPES])

export const csvPreviewValidator = vine.create(
  vine.object({
    type: vine.enum(CSV_IMPORT_TYPES),
    boatId: boatIdField(),
    /**
     * Taille calée sur le plafond de lignes (#774). Le `5mb` précédent était
     * un piège : il acceptait plusieurs dizaines de milliers de lignes que le
     * reste de la chaîne ne pouvait pas traiter. Le même plafond vaut pour un
     * classeur `.xlsx`, lu en entier en mémoire.
     */
    file: vine.file({
      size: `${CSV_IMPORT_MAX_FILE_SIZE_MB}mb`,
      extnames: [...CSV_IMPORT_EXTNAMES],
    }),
  })
)

export const csvConfirmValidator = vine.create(
  vine.object({
    type: vine.enum(CSV_IMPORT_TYPES),
    boatId: boatIdField(),
  })
)
