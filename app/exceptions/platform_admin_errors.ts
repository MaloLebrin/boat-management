import { DomainError } from '#exceptions/domain_error'
import {
  ADMIN_AI_USAGE_PATH,
  ADMIN_CONTACT_MESSAGES_PATH,
  ADMIN_ORGANIZATIONS_PATH,
  ADMIN_USERS_PATH,
} from '#shared/constants/admin'
import { ADMIN_CATALOG_ALIASES_MAX, ADMIN_CATALOGS_PATH } from '#shared/constants/admin_catalog'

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
 * Action de la fiche d'un message de contact qui ne change rien : le message
 * est déjà dans le statut visé (double clic, deux onglets) (#1136).
 */
export class AdminContactMessageStatusUnchangedError extends DomainError {
  name = 'AdminContactMessageStatusUnchangedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.contactMessageStatusUnchanged'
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
 * Actions de support sur un compte, fiche `/admin/users/:id` (#1135). Le
 * compte démo n'arrive jamais jusque-là : `AdminUserNotFoundError`. Sans
 * `redirectTo`, retour à la fiche.
 */

/** Compte anonymisé : plus de données personnelles, plus d'action possible. */
export class AdminUserAnonymizedError extends DomainError {
  name = 'AdminUserAnonymizedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userSupport.anonymized'
}

/** Un admin ne se suspend pas lui-même : il perdrait l'accès au back-office. */
export class AdminCannotSuspendSelfError extends DomainError {
  name = 'AdminCannotSuspendSelfError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.userSupport.cannotSuspendSelf'
}

/** Un admin plateforme se suspend après `admin:grant --revoke`, pas avant. */
export class AdminCannotSuspendPlatformAdminError extends DomainError {
  name = 'AdminCannotSuspendPlatformAdminError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.userSupport.cannotSuspendPlatformAdmin'
}

export class AdminUserAlreadySuspendedError extends DomainError {
  name = 'AdminUserAlreadySuspendedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userSupport.alreadySuspended'
}

export class AdminUserNotSuspendedError extends DomainError {
  name = 'AdminUserNotSuspendedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userSupport.notSuspended'
}

/** Renvoi du lien de vérification : l'adresse l'est déjà. */
export class AdminUserEmailAlreadyVerifiedError extends DomainError {
  name = 'AdminUserEmailAlreadyVerifiedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userSupport.emailAlreadyVerified'
}

/**
 * Demande de suppression d'un compte depuis le back-office (#1139). Mêmes
 * garde-fous que la suspension (soi-même, autre admin plateforme), plus la
 * règle du libre-service : pas de suppression du dernier admin d'une
 * organisation active. Sans `redirectTo`, retour à la fiche.
 */

/** Un admin ne demande pas la suppression de son propre compte depuis le back-office. */
export class AdminCannotDeleteSelfError extends DomainError {
  name = 'AdminCannotDeleteSelfError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.userDeletion.cannotDeleteSelf'
}

/** Un admin plateforme perd d'abord son droit (`admin:grant --revoke`). */
export class AdminCannotDeletePlatformAdminError extends DomainError {
  name = 'AdminCannotDeletePlatformAdminError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.userDeletion.cannotDeletePlatformAdmin'
}

/** Seul admin d'au moins une organisation active : transférer le rôle d'abord. */
export class AdminUserLastAdminError extends DomainError {
  name = 'AdminUserLastAdminError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userDeletion.lastAdmin'
  readonly flashParams: Record<string, string>
  constructor(readonly organizationNames: string[]) {
    super('User is the last admin of an active organization')
    this.flashParams = { organizations: organizationNames.join(', ') }
  }
}

/** L'e-mail ressaisi ne correspond pas à celui du compte : rien n'est fait. */
export class AdminUserDeletionConfirmationMismatchError extends DomainError {
  name = 'AdminUserDeletionConfirmationMismatchError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.userDeletion.confirmationMismatch'
}

export class AdminUserDeletionAlreadyRequestedError extends DomainError {
  name = 'AdminUserDeletionAlreadyRequestedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userDeletion.alreadyRequested'
}

export class AdminUserDeletionNotRequestedError extends DomainError {
  name = 'AdminUserDeletionNotRequestedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.userDeletion.notRequested'
}

/**
 * Impersonation en lecture seule (#1141). Les refus du démarrage reviennent à
 * la fiche `/admin/users/:id` (pas de `redirectTo`). Le compte démo n'y arrive
 * jamais : `AdminUserNotFoundError`, comme la fiche ; un compte anonymisé
 * lève `AdminUserAnonymizedError`.
 */

/** Compte suspendu : il ne peut plus se connecter, on ne le visite pas non plus. */
export class AdminImpersonationTargetSuspendedError extends DomainError {
  name = 'AdminImpersonationTargetSuspendedError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.impersonation.targetSuspended'
}

/** Un admin plateforme, soi-même compris, ne s'impersonne pas : pas d'escalade entre admins. */
export class AdminCannotImpersonatePlatformAdminError extends DomainError {
  name = 'AdminCannotImpersonatePlatformAdminError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.impersonation.targetPlatformAdmin'
}

/**
 * L'admin n'a pas de 2FA active : un mot de passe d'admin volé ne doit pas
 * ouvrir la lecture de tous les comptes, 2FA des clients comprise.
 */
export class AdminImpersonationRequiresTwoFactorError extends DomainError {
  name = 'AdminImpersonationRequiresTwoFactorError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.impersonation.requiresTwoFactor'
}

/** Une impersonation est déjà en cours dans cette session : pas d'imbrication. */
export class AdminImpersonationAlreadyActiveError extends DomainError {
  name = 'AdminImpersonationAlreadyActiveError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.impersonation.alreadyActive'
}

/** Sortie demandée sans impersonation en cours (double clic, onglet resté ouvert). */
export class AdminImpersonationNotActiveError extends DomainError {
  name = 'AdminImpersonationNotActiveError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.impersonation.notActive'
  readonly redirectTo = ADMIN_USERS_PATH
}

/**
 * Écriture refusée pendant une impersonation : lecture seule stricte. Écran
 * Inertia : flash et retour en arrière ; `/api/**` : 403 JSON.
 */
export class ImpersonationReadOnlyError extends DomainError {
  name = 'ImpersonationReadOnlyError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.impersonation.readOnly'
}

/** Écran qui montre ou génère un secret : refusé même en lecture pendant une impersonation. */
export class ImpersonationRestrictedPageError extends DomainError {
  name = 'ImpersonationRestrictedPageError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.impersonation.restrictedPage'
  readonly redirectTo = '/dashboard'
  readonly forwardQueryString = false
}

/**
 * Gestion d'une organisation, fiche `/admin/organizations/:id` (#1140). Sans
 * `redirectTo`, retour à la fiche. La démo n'arrive jamais jusque-là :
 * `AdminOrganizationNotFoundError`, comme la fiche.
 */

/** Suppression programmée : l'organisation est en sursis, on ne la gère plus. */
export class AdminOrganizationPendingDeletionError extends DomainError {
  name = 'AdminOrganizationPendingDeletionError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationManagement.pendingDeletion'
}

/** Transfert de propriété : le compte n'est pas membre de cette organisation. */
export class AdminOrganizationMemberNotFoundError extends DomainError {
  name = 'AdminOrganizationMemberNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.organizationManagement.memberNotFound'
}

/** Le membre choisi est déjà admin de l'organisation : rien à transférer. */
export class AdminOwnershipAlreadyAdminError extends DomainError {
  name = 'AdminOwnershipAlreadyAdminError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationManagement.alreadyAdmin'
}

/**
 * Membre qui ne peut pas recevoir la propriété : compte anonymisé ou suspendu
 * (il ne peut pas se connecter), ou propriétaire de bateau (client externe de
 * l'organisation, pas un membre de son équipe).
 */
export class AdminOwnershipIneligibleMemberError extends DomainError {
  name = 'AdminOwnershipIneligibleMemberError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.admin.organizationManagement.ineligibleMember'
}

/** Le plan n'a pas de plafond de tokens (illimité, ou sans IA) : rien à surcharger. */
export class AdminAiQuotaOverrideNotApplicableError extends DomainError {
  name = 'AdminAiQuotaOverrideNotApplicableError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationManagement.quotaNotApplicable'
}

/** La surcharge doit dépasser le plafond du plan et rester sous le maximum admis. */
export class AdminAiQuotaOverrideInvalidTokensError extends DomainError {
  name = 'AdminAiQuotaOverrideInvalidTokensError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.organizationManagement.invalidTokens'
}

/** Date d'expiration passée, ou au-delà de la durée maximale. */
export class AdminAiQuotaOverrideInvalidExpiryError extends DomainError {
  name = 'AdminAiQuotaOverrideInvalidExpiryError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.organizationManagement.invalidExpiry'
}

/** Retrait demandé sans surcharge active (double clic, surcharge expirée entre-temps). */
export class AdminAiQuotaOverrideNotFoundError extends DomainError {
  name = 'AdminAiQuotaOverrideNotFoundError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationManagement.noActiveOverride'
}

/**
 * Invitation du responsable (#1152) : l'organisation a déjà des membres. On
 * passe alors par le transfert de propriété, ou l'organisation invite elle-même.
 */
export class AdminOrganizationHasMembersError extends DomainError {
  name = 'AdminOrganizationHasMembersError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationCreation.hasMembers'
}

/** Invitation du responsable (#1152) : adresse du compte démo public, refusée. */
export class AdminOwnerEmailNotAllowedError extends DomainError {
  name = 'AdminOwnerEmailNotAllowedError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.organizationCreation.emailNotAllowed'
}

/**
 * Abonnement d'une organisation, depuis sa fiche du back-office
 * (`AdminOrganizationSubscriptionService`). Sans `redirectTo` : retour à la fiche.
 */

/** Stripe n'est pas configuré sur l'instance : clé API ou identifiant de prix absent. */
export class AdminStripeNotConfiguredError extends DomainError {
  name = 'AdminStripeNotConfiguredError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.stripeNotConfigured'
}

/** Stripe a refusé la demande, ou n'a pas répondu : rien n'est écrit en base. */
export class AdminStripeRequestFailedError extends DomainError {
  name = 'AdminStripeRequestFailedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.stripeFailed'
}

/** Offre d'un abonnement à une organisation qui en a déjà un en cours. */
export class AdminSubscriptionAlreadyLiveError extends DomainError {
  name = 'AdminSubscriptionAlreadyLiveError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.alreadySubscribed'
}

/**
 * Abonnement ni en cours ni terminé (`incomplete`, `unpaid`, `paused`) : il se règle dans Stripe.
 */
export class AdminSubscriptionUnsettledError extends DomainError {
  name = 'AdminSubscriptionUnsettledError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.unsettled'
}

/** Changement de plan ou mois offerts sans abonnement en cours. */
export class AdminSubscriptionNotFoundError extends DomainError {
  name = 'AdminSubscriptionNotFoundError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.noSubscription'
}

/** L'abonnement est déjà sur le plan demandé. */
export class AdminSubscriptionSamePlanError extends DomainError {
  name = 'AdminSubscriptionSamePlanError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.samePlan'
}

/** Ni admin ni invitation en attente : aucune adresse pour créer le client Stripe. */
export class AdminSubscriptionNoContactError extends DomainError {
  name = 'AdminSubscriptionNoContactError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.noContact'
}

/** Impayé en cours : une remise ne règle pas la facture déjà émise. */
export class AdminFreePeriodPastDueError extends DomainError {
  name = 'AdminFreePeriodPastDueError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.pastDue'
}

/** Fin d'abonnement programmée : des mois offerts ne l'empêcheraient pas de s'arrêter. */
export class AdminFreePeriodCancelingError extends DomainError {
  name = 'AdminFreePeriodCancelingError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.canceling'
}

/** Facturation annuelle : une remise de quelques mois offrirait l'année entière, ou rien. */
export class AdminFreePeriodAnnualError extends DomainError {
  name = 'AdminFreePeriodAnnualError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.annualBilling'
}

/** Les modules et add-ons ne se posent que sur le plan Pro (Entreprise les inclut). */
export class AdminModuleRequiresProError extends DomainError {
  name = 'AdminModuleRequiresProError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.moduleRequiresPro'
}

/** Module déjà souscrit et facturé : l'offrir masquerait l'item Stripe toujours payé. */
export class AdminModuleSubscribedError extends DomainError {
  name = 'AdminModuleSubscribedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.moduleSubscribed'
}

/** Le module est déjà dans l'état demandé (double clic). */
export class AdminModuleUnchangedError extends DomainError {
  name = 'AdminModuleUnchangedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.organizationSubscription.moduleUnchanged'
}

/** `/admin/catalogs/:kind/:id` : l'entrée n'existe pas (#1362). */
export class AdminCatalogEntryNotFoundError extends DomainError {
  name = 'AdminCatalogEntryNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.catalogs.notFound'
  readonly redirectTo = ADMIN_CATALOGS_PATH
}

/** Marque ou modèle moteur choisi à la création, absent en base. */
export class AdminCatalogParentNotFoundError extends DomainError {
  name = 'AdminCatalogParentNotFoundError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.catalogs.parentNotFound'
}

/** Le nom ou un alias désigne déjà une autre entrée du même référentiel. */
export class AdminCatalogDuplicateError extends DomainError {
  name = 'AdminCatalogDuplicateError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.catalogs.duplicate'
  readonly flashParams: Record<string, string>
  constructor(entryName: string) {
    super('Catalog entry already exists')
    this.flashParams = { name: entryName }
  }
}

/** Nom sans aucune lettre latine ni chiffre : aucun slug n'en est dérivable. */
export class AdminCatalogInvalidNameError extends DomainError {
  name = 'AdminCatalogInvalidNameError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.catalogs.invalidName'
}

/** Renommage d'une entrée qui a déjà le nombre maximal d'alias : l'ancien nom n'y tient plus. */
export class AdminCatalogTooManyAliasesError extends DomainError {
  name = 'AdminCatalogTooManyAliasesError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.catalogs.tooManyAliases'
  readonly flashParams = { max: String(ADMIN_CATALOG_ALIASES_MAX) }
}

/** Fin de production ou d'activité antérieure au début. */
export class AdminCatalogInvalidPeriodError extends DomainError {
  name = 'AdminCatalogInvalidPeriodError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.admin.catalogs.invalidPeriod'
}

/** Correction qui ne change rien : ni écriture, ni entrée au journal. */
export class AdminCatalogUnchangedError extends DomainError {
  name = 'AdminCatalogUnchangedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.catalogs.unchanged'
}

/** Annonce plateforme absente ou supprimée depuis (#1364). */
export class AdminAnnouncementNotFoundError extends DomainError {
  name = 'AdminAnnouncementNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.admin.announcements.notFound'
  readonly redirectTo = '/admin/announcements'
}

/** Enregistrement sans changement : il réafficherait l'annonce à ceux qui l'ont fermée. */
export class AdminAnnouncementUnchangedError extends DomainError {
  name = 'AdminAnnouncementUnchangedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.admin.announcements.unchanged'
}
