import { DomainError } from '#exceptions/domain_error'

/**
 * Erreurs métier du SSO OIDC (#874). Toutes étendent `DomainError` : le
 * service les lève, `SsoController` / `SsoSettingsController` ne les
 * rattrapent pas, le handler global flashe le message et redirige.
 *
 * Les erreurs de connexion ramènent sur `/login` : au retour de l'IdP, il n'y a
 * pas de page « précédente » utile (le referer est le fournisseur).
 */
const LOGIN_PATH = '/login'

/**
 * Base des erreurs du parcours de connexion : retour sur `/login` sans recopier
 * `code` / `state` de l'URL de callback.
 */
abstract class SsoLoginError extends DomainError {
  readonly redirectTo = LOGIN_PATH
  readonly forwardQueryString = false
}

/** Fournisseur inconnu ou sans identifiants configurés côté serveur. */
export class SsoProviderUnavailableError extends SsoLoginError {
  name = 'SsoProviderUnavailableError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.sso.providerUnavailable'
}

/** L'utilisateur a refusé le consentement chez l'IdP. */
export class SsoAccessDeniedError extends SsoLoginError {
  name = 'SsoAccessDeniedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.sso.accessDenied'
}

/**
 * Le paramètre `state` du retour ne correspond pas au cookie chiffré posé à
 * l'aller : retour forgé, rejoué ou ouvert dans un autre navigateur.
 */
export class SsoStateMismatchError extends SsoLoginError {
  name = 'SsoStateMismatchError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.sso.stateMismatch'
}

/** Erreur renvoyée par l'IdP, code absent, ou échange du code en échec. */
export class SsoProviderFailedError extends SsoLoginError {
  name = 'SsoProviderFailedError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.sso.providerFailed'
}

/** L'IdP ne garantit pas l'adresse : aucun compte n'est lié ni créé. */
export class SsoEmailNotVerifiedError extends SsoLoginError {
  name = 'SsoEmailNotVerifiedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.sso.emailNotVerified'
}

/**
 * Le compte FleetAi existant n'a jamais confirmé son adresse (#768) : le lier
 * offrirait la porte d'un compte préparé par un tiers avec l'adresse d'autrui.
 */
export class SsoLocalAccountNotVerifiedError extends SsoLoginError {
  name = 'SsoLocalAccountNotVerifiedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.sso.localAccountNotVerified'
}

/** L'organisation du compte n'est pas au plan Entreprise. */
export class SsoPlanNotAllowedError extends SsoLoginError {
  name = 'SsoPlanNotAllowedError'
  readonly kind = 'quota'
  readonly flashKey = 'flash.sso.planNotAllowed'
}

/** Aucun compte pour cette adresse, et aucune organisation n'ouvre son domaine. */
export class SsoAccountNotFoundError extends SsoLoginError {
  name = 'SsoAccountNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.sso.accountNotFound'
}

/** L'organisation qui ouvre son domaine a atteint son quota de membres. */
export class SsoSignupQuotaError extends SsoLoginError {
  name = 'SsoSignupQuotaError'
  readonly kind = 'quota'
  readonly flashKey = 'flash.sso.signupQuota'
}

/**
 * ID token Microsoft refusé (audience, expiration, émetteur, forme). Erreur
 * interne : `SsoService.readProfile` la convertit en `SsoProviderFailedError`.
 */
export class InvalidMicrosoftIdTokenError extends Error {
  constructor(reason: string) {
    super(`Invalid Microsoft ID token: ${reason}`)
    this.name = 'InvalidMicrosoftIdTokenError'
  }
}

// ---------------------------------------------------------------------------
// Réglages de l'organisation (`PUT /settings/org/sso`) — retour en arrière.
// ---------------------------------------------------------------------------

/** Réglage SSO demandé hors plan Entreprise. */
export class SsoSettingsPlanError extends DomainError {
  name = 'SsoSettingsPlanError'
  readonly kind = 'quota'
  readonly flashKey = 'flash.sso.settingsPlan'
}

/** Messagerie grand public (gmail.com…) : n'appartient à aucune organisation. */
export class SsoPublicDomainError extends DomainError {
  name = 'SsoPublicDomainError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.sso.publicDomain'
}

/**
 * L'administrateur ne prouve pas son lien avec le domaine : sa propre adresse,
 * vérifiée, doit en faire partie.
 */
export class SsoDomainNotOwnedError extends DomainError {
  name = 'SsoDomainNotOwnedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.sso.domainNotOwned'
}

/** Domaine déjà déclaré par une autre organisation. */
export class SsoDomainTakenError extends DomainError {
  name = 'SsoDomainTakenError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.sso.domainTaken'
}

/** Inscription par domaine demandée sans domaine déclaré. */
export class SsoAutoSignupWithoutDomainError extends DomainError {
  name = 'SsoAutoSignupWithoutDomainError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.sso.autoSignupWithoutDomain'
}
