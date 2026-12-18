import { DomainError } from '#exceptions/domain_error'
import {
  ADMIN_AI_USAGE_PATH,
  ADMIN_CONTACT_MESSAGES_PATH,
  ADMIN_ORGANIZATIONS_PATH,
  ADMIN_USERS_PATH,
} from '#shared/constants/admin'

/**
 * Erreurs du back-office plateforme. Celles de la commande `admin:grant`
 * (#1104) sont hors parcours HTTP : elles n'étendent pas `DomainError`, la
 * commande les affiche.
 */

export class PlatformAdminUserNotFoundError extends Error {
  name = 'PlatformAdminUserNotFoundError'
  constructor(readonly email: string) {
    super(`No user with the email "${email}"`)
  }
}

/** Compte démo ou anonymisé : il ne reçoit jamais l'accès au back-office. */
export class PlatformAdminIneligibleError extends Error {
  name = 'PlatformAdminIneligibleError'
  constructor(
    readonly email: string,
    readonly reason: 'demo' | 'anonymized'
  ) {
    super(`"${email}" is a ${reason} account and cannot be a platform admin`)
  }
}

/** Fiche `/admin/organizations/:id` : l'organisation n'existe pas, ou c'est la démo (#1123). */
export class AdminOrganizationNotFoundError extends DomainError {
  name = 'AdminOrganizationNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.organizationNotFound'
  readonly redirectTo = ADMIN_ORGANIZATIONS_PATH
}

/** Fiche `/admin/users/:id` : le compte n'existe pas, ou c'est la démo (#1124). */
export class AdminUserNotFoundError extends DomainError {
  name = 'AdminUserNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.userNotFound'
  readonly redirectTo = ADMIN_USERS_PATH
}

/** Fiche `/admin/contact-messages/:id` : le message n'existe pas, ou a été purgé (#1125). */
export class AdminContactMessageNotFoundError extends DomainError {
  name = 'AdminContactMessageNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.contactMessageNotFound'
  readonly redirectTo = ADMIN_CONTACT_MESSAGES_PATH
}

/**
 * `/admin/ai-usage?month=` : mois mal formé, futur ou au-delà de l'historique
 * conservé (#1126). Redirige vers le mois courant.
 */
export class AdminAiUsageInvalidMonthError extends DomainError {
  name = 'AdminAiUsageInvalidMonthError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.invalidAiUsageMonth'
  readonly redirectTo = ADMIN_AI_USAGE_PATH
  // Sans cela, la redirection recopierait le `?month=` refusé : boucle.
  readonly forwardQueryString = false
}

/**
 * Action de support sur un compte anonymisé (#1135) : il n'a plus d'adresse,
 * plus de session, plus rien à couper ni à envoyer.
 */
export class AdminUserAnonymizedError extends DomainError {
  name = 'AdminUserAnonymizedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userAnonymized'
}

/** Couper ses propres accès ou se suspendre depuis le back-office (#1135). */
export class AdminCannotTargetSelfError extends DomainError {
  name = 'AdminCannotTargetSelfError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.cannotTargetSelf'
}

/**
 * Suspendre un autre admin plateforme (#1135) : il faut d'abord lui retirer
 * le droit avec `admin:grant --revoke`.
 */
export class AdminCannotSuspendPlatformAdminError extends DomainError {
  name = 'AdminCannotSuspendPlatformAdminError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.cannotSuspendPlatformAdmin'
}

/** Renvoyer l'e-mail de vérification d'une adresse déjà vérifiée (#1135). */
export class AdminUserEmailAlreadyVerifiedError extends DomainError {
  name = 'AdminUserEmailAlreadyVerifiedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.emailAlreadyVerified'
}
