import vine from '@vinejs/vine'

/** État global d'un flag (#1104). */
export const featureFlagStateValidator = vine.create(
  vine.object({
    enabled: vine.boolean(),
  })
)

/** Exception d'organisation pour un flag (#1104). */
export const featureFlagOverrideValidator = vine.create(
  vine.object({
    organizationId: vine.number().positive(),
    enabled: vine.boolean(),
  })
)
