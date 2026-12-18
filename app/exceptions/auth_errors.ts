import { DomainError } from '#exceptions/domain_error'

/**
 * Connexion d'un compte suspendu par un admin plateforme (#1135). Levée
 * **après** des identifiants valides (mot de passe ou retour SSO) : le message
 * ne renseigne donc pas un tiers sur l'existence du compte. Retour sur
 * `/login`, sans recopier `code` / `state` d'un callback SSO.
 */
export class AccountSuspendedError extends DomainError {
  name = 'AccountSuspendedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.auth.accountSuspended'
  readonly redirectTo = '/login'
  readonly forwardQueryString = false
}
