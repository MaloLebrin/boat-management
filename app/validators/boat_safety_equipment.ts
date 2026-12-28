import vine from '@vinejs/vine'
import { safetyEquipmentStatuses, safetyEquipmentTypes } from '#validators/boat'
import { equipmentPurchaseFields } from '#validators/equipment_purchase'
import { tagNames } from '#validators/tag'

export const createSafetyEquipmentValidator = vine.create(
  vine.object({
    equipmentType: vine.enum(safetyEquipmentTypes),
    quantity: vine.number().withoutDecimals().positive().nullable().optional(),
    expiryDate: vine.date().nullable().optional(),
    status: vine.enum(safetyEquipmentStatuses).optional(),
    notes: vine.string().trim().nullable().optional(),
    ...equipmentPurchaseFields,
    // Tags (#1329) : absent = inchangés, vide (`null`) = retirés.
    tags: tagNames().nullable().optional(),
  })
)

export const updateSafetyEquipmentValidator = vine.create(
  vine.object({
    equipmentType: vine.enum(safetyEquipmentTypes),
    quantity: vine.number().withoutDecimals().positive().nullable().optional(),
    expiryDate: vine.date().nullable().optional(),
    status: vine.enum(safetyEquipmentStatuses).optional(),
    notes: vine.string().trim().nullable().optional(),
    ...equipmentPurchaseFields,
    // Tags (#1329) : absent = inchangés, vide (`null`) = retirés.
    tags: tagNames().nullable().optional(),
  })
)
