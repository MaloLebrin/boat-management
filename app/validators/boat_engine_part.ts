import vine from '@vinejs/vine'
import { equipmentDate } from '#validators/boat_equipment'
import { tagNames } from '#validators/tag'
import { PART_WEAR_STATES } from '#shared/types/boat'

function positiveIntOrNull() {
  return vine
    .string()
    .trim()
    .optional()
    .transform((s) => {
      if (s === undefined || s === '') return null
      const n = Number.parseInt(s, 10)
      if (!Number.isInteger(n) || n < 0) return null
      return n
    })
}

const partFields = {
  designation: vine.string().trim().minLength(1).maxLength(200),
  reference: vine.string().trim().maxLength(100).nullable().optional(),
  stock: positiveIntOrNull(),
  // Seuil d'alerte (#947) : absent = inchangé, vide = effacé. `nullable()` est
  // indispensable — sans lui, VineJS traite le `null` du body parser (champ
  // vidé) comme un champ absent, et l'effacement serait impossible.
  minStockAlert: vine
    .string()
    .trim()
    .regex(/^\d*$/)
    .nullable()
    .optional()
    .transform((s) => (s === null || s === '' ? null : Number.parseInt(s, 10))),
  supplier: vine.string().trim().maxLength(200).nullable().optional(),
  notes: vine.string().trim().maxLength(2000).nullable().optional(),
  wearState: vine.enum(PART_WEAR_STATES).optional(),
  purchasePrice: vine.number().positive().decimal([0, 2]).nullable().optional(),
  purchasedAt: equipmentDate(),
  // Article du stock central (#892) : absent = inchangé, vide = délier (le
  // body parser convertit déjà `''` en `null`). Le formulaire poste des
  // chaînes (`<Form>`), d'où la conversion à la main.
  inventoryItemId: vine
    .string()
    .trim()
    .regex(/^\d*$/)
    .nullable()
    .optional()
    .transform((s) => (s === null || s === '' ? null : Number.parseInt(s, 10))),
  // Tags (#1255) : absent = inchangés, vide (`null`) = retirés.
  tags: tagNames().nullable().optional(),
}

export const createEnginePartValidator = vine.create(vine.object(partFields))

export const updateEnginePartValidator = vine.create(vine.object(partFields))
