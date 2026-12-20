import vine from '@vinejs/vine'
import { TAG_COLORS, TAG_NAME_MAX_LENGTH } from '#shared/constants/tags'

/** Tag du catalogue (#1157). L'organisation vient de la session, jamais du corps. */
export const tagValidator = vine.create(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(TAG_NAME_MAX_LENGTH),
    color: vine.enum(TAG_COLORS),
  })
)
