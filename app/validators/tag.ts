import vine from '@vinejs/vine'
import { TAG_COLORS, TAG_NAME_MAX_LENGTH, TAGS_PER_OBJECT_LIMIT } from '#shared/constants/tags'

/** Tag du catalogue (#1157). L'organisation vient de la session, jamais du corps. */
export const tagValidator = vine.create(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(TAG_NAME_MAX_LENGTH),
    color: vine.enum(TAG_COLORS),
  })
)

/** Champ de tags d'un objet : une liste de noms, que `TagService` résout (#1163). */
export const tagNames = () =>
  vine
    .array(vine.string().trim().minLength(1).maxLength(TAG_NAME_MAX_LENGTH))
    .maxLength(TAGS_PER_OBJECT_LIMIT)
