import { DomainError } from '#exceptions/domain_error'

/**
 * Compte suspendu par un admin plateforme (#1135).
 *
 * Levée **seulement après** des identifiants valides (mot de passe, retour de
 * l'IdP SSO, second facteur) : avant, un compte suspendu reçoit le même refus
 * que n'importe quel autre, sinon le message dirait qu'une adresse existe.
 * Ramène sur `/login` sans recopier la query string (`code` et `state` du
 * retour SSO n'ont rien à y faire).
 */
export class AccountSuspendedError extends DomainError {
  name = 'AccountSuspendedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.auth.accountSuspended'
  readonly redirectTo = '/login'
  readonly forwardQueryString = false
}
