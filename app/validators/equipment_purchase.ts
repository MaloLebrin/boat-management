import vine from '@vinejs/vine'
import { equipmentDate } from '#validators/boat_equipment'

/** Plus grande valeur que tient une colonne `purchase_price`, `decimal(10, 2)`. */
const PURCHASE_PRICE_MAX = 99_999_999.99

/**
 * Prix et date d'achat d'un équipement générique ou de sécurité. `null` (champ
 * vidé) efface la valeur ; absent, il la laisse inchangée à la modification.
 */
export const equipmentPurchaseFields = {
  purchasePrice: vine.number().min(0).max(PURCHASE_PRICE_MAX).decimal([0, 2]).nullable().optional(),
  purchasedAt: equipmentDate(),
}
