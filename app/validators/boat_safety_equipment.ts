import vine from '@vinejs/vine'
import { safetyEquipmentStatuses, safetyEquipmentTypes } from '#validators/boat'
import { equipmentPurchaseFields } from '#validators/equipment_purchase'

export const createSafetyEquipmentValidator = vine.create(
  vine.object({
    equipmentType: vine.enum(safetyEquipmentTypes),
    quantity: vine.number().withoutDecimals().positive().nullable().optional(),
    expiryDate: vine.date().nullable().optional(),
    status: vine.enum(safetyEquipmentStatuses).optional(),
    notes: vine.string().trim().nullable().optional(),
    ...equipmentPurchaseFields,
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
  })
)
