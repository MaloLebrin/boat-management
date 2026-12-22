import vine from '@vinejs/vine'
import {
  INVITATION_TOKEN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '#shared/constants/auth'

/**
 * Invitation d'un membre — seul chemin d'ajout (#1186). Un `boat_owner` sans
 * bateau arriverait sur un portail vide : au moins un bateau est exigé, et
 * l'erreur s'affiche sous le sélecteur. Pour les autres rôles, `boatIds` est
 * ignoré (le formulaire envoie toujours la liste, vide).
 */
export const inviteMemberValidator = vine.create(
  vine
    .object({
      email: vine.string().email().trim().toLowerCase(),
      role: vine.enum(['admin', 'member', 'mechanic', 'boat_owner'] as const),
    })
    .merge(
      vine.group([
        vine.group.if((data) => data.role === 'boat_owner', {
          boatIds: vine.array(vine.number().positive()).minLength(1),
        }),
        vine.group.else({
          boatIds: vine.array(vine.number().positive()).optional(),
        }),
      ])
    )
)

export const updateMemberRoleValidator = vine.create(
  vine.object({
    role: vine.enum(['admin', 'member', 'mechanic', 'boat_owner'] as const),
  })
)

export const acceptInvitationValidator = vine.create(
  vine.object({
    token: vine.string().trim(),
  })
)

export const declineInvitationValidator = vine.create(
  vine.object({
    token: vine.string().trim(),
  })
)

/**
 * Inscription depuis une invitation (#1112). Pas de champ email : l'adresse
 * est celle de l'invitation, jamais celle que le navigateur enverrait.
 * Reflète les champs de `InvitationSignupForm.vue`.
 */
export const registerFromInvitationValidator = vine.create({
  // `randomBytes(64).toString('hex')` : 128 caractères, jamais plus.
  token: vine.string().trim().fixedLength(INVITATION_TOKEN_LENGTH),
  firstName: vine.string().trim().minLength(1).maxLength(100),
  lastName: vine.string().trim().minLength(1).maxLength(100),
  password: vine.string().minLength(PASSWORD_MIN_LENGTH).maxLength(PASSWORD_MAX_LENGTH),
  acceptTerms: vine.accepted(),
})
