import vine from '@vinejs/vine'
import { ADMIN_CONTACT_MESSAGE_ACTIONS } from '#shared/types/admin'

/** Action de la fiche d'un message de contact : traité, rouvert, archivé (#1136). */
export const adminContactMessageActionValidator = vine.create(
  vine.object({
    action: vine.enum(ADMIN_CONTACT_MESSAGE_ACTIONS),
  })
)
