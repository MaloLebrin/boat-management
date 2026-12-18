import vine from '@vinejs/vine'

/**
 * Demande de suppression d'un compte depuis le back-office (#1139) : l'admin
 * ressaisit l'e-mail du compte. La comparaison avec le compte, elle, se fait
 * dans `AdminUserSupportService`, qui seul le connaît.
 */
export const adminUserDeletionValidator = vine.create(
  vine.object({
    confirmEmail: vine.string().trim().maxLength(254),
  })
)
