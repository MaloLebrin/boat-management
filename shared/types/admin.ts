import type { BillingInterval, SubscriptionStatus } from './billing.js'
import type { ContactFleetSize, ContactSubject } from './contact.js'
import type { CurrencyCode } from './currency.js'
import type { FeatureFlagKey } from './feature_flag.js'
import type { FleetSize, OrganizationType, OrgRole } from './organization.js'
import type { ModuleSource, PlanAddon, PlanModule, PlanTier } from './plan.js'
import type { SsoProvider } from './sso.js'

/**
 * Back-office plateforme (#1104, #1121) : types partagés entre les
 * contrôleurs `/admin/*` et leurs pages.
 */

/** Chiffres bruts lus par `AdminDashboardService`, avant mise en forme. */
export interface AdminDashboardOverview {
  organizations: {
    total: number
    newRecently: number
    byPlan: Record<PlanTier, number>
    pendingDeletion: number
  }
  users: {
    total: number
    newRecently: number
    activeRecently: number
  }
  subscriptions: {
    active: number
    pastDue: number
  }
  boats: number
  contactMessagesRecently: number
  aiTokens: AdminAiTokens
}

/**
 * Tokens IA d'un mois (`YYYY-MM`). `used` : payés par la clé de l'app, ceux
 * que compte le quota ; `byokUsed` : payés par la clé BYOK des organisations,
 * mesurés à part (#1132).
 */
export interface AdminAiTokens {
  month: string
  used: number
  byokUsed: number
}

/** Sommes brutes de `ai_token_usages` (PostgreSQL rend `SUM` en chaîne). */
export interface AiTokenSumsRow {
  used: string | number | null
  byok_used: string | number | null
}

/** Ligne de « Dernières inscriptions ». */
export interface AdminRecentOrganization {
  id: number
  name: string
  plan: PlanTier
  /** ISO 8601. */
  createdAt: string
}

/** Props de la page `admin/dashboard`. */
export interface AdminDashboardProps {
  overview: AdminDashboardOverview
  recentOrganizations: AdminRecentOrganization[]
  recentDays: number
}

/** Écran Organisations du back-office (#1123). */

/** Filtre « suppression programmée » : toutes, seulement elles, ou aucune. */
export type AdminOrganizationDeletionFilter = '' | 'pending' | 'none'

export interface AdminOrganizationFilters {
  q: string
  plan: PlanTier | ''
  deletion: AdminOrganizationDeletionFilter
  page: number
}

/** Ligne de la liste `/admin/organizations`. */
export interface AdminOrganizationRow {
  id: number
  name: string
  slug: string
  plan: PlanTier
  subscriptionStatus: SubscriptionStatus | null
  memberCount: number
  boatCount: number
  storageUsedBytes: number
  /** ISO 8601. */
  createdAt: string
  /** ISO 8601, ou `null` sans suppression programmée. */
  deletionRequestedAt: string | null
}

export interface AdminOrganizationsPaginated {
  data: AdminOrganizationRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/** Props de la page `admin/organizations/index`. */
export interface AdminOrganizationsIndexProps {
  organizations: AdminOrganizationsPaginated
  filters: AdminOrganizationFilters
}

export interface AdminOrganizationMember {
  userId: number
  fullName: string | null
  email: string
  role: OrgRole
  /** ISO 8601. */
  joinedAt: string
}

export interface AdminOrganizationSubscription {
  status: SubscriptionStatus
  planTier: PlanTier
  billingInterval: BillingInterval
  cancelAtPeriodEnd: boolean
  /** ISO 8601. */
  currentPeriodEnd: string
}

export interface AdminOrganizationModule {
  module: PlanModule | PlanAddon
  source: ModuleSource
}

/** Exception de feature flag d'une organisation, libellé résolu côté serveur. */
export interface AdminOrganizationFlagOverride {
  flag: FeatureFlagKey
  label: string
  enabled: boolean
}

/** Fiche `/admin/organizations/:id`, en lecture seule. */
export interface AdminOrganizationDetail {
  id: number
  name: string
  slug: string
  plan: PlanTier
  type: OrganizationType | null
  fleetSize: FleetSize | null
  currency: CurrencyCode
  requireTwoFactor: boolean
  ssoDomain: string | null
  storageUsedBytes: number
  /** ISO 8601. */
  createdAt: string
  /** ISO 8601, ou `null`. */
  deletionRequestedAt: string | null
  subscription: AdminOrganizationSubscription | null
  modules: AdminOrganizationModule[]
  members: AdminOrganizationMember[]
  boatCount: number
  aiTokens: AdminAiTokens
  flagOverrides: AdminOrganizationFlagOverride[]
}

/** Props de la page `admin/organizations/show`. */
export interface AdminOrganizationShowProps {
  organization: AdminOrganizationDetail
}

/** Écran Utilisateurs du back-office (#1124). */

/** Filtre oui / non : tous, seulement ceux qui l'ont, ou seulement les autres. */
export type AdminUserFlagFilter = '' | 'yes' | 'no'

/** Comptes anonymisés : exclus par défaut, inclus, ou seuls. */
export type AdminUserAnonymizedFilter = '' | 'include' | 'only'

export interface AdminUserFilters {
  q: string
  twoFactor: AdminUserFlagFilter
  sso: AdminUserFlagFilter
  platformAdmin: AdminUserFlagFilter
  anonymized: AdminUserAnonymizedFilter
  page: number
}

/** Organisation d'un compte, dans la liste. */
export interface AdminUserOrganizationRef {
  id: number
  name: string
}

/** Ligne de la liste `/admin/users`. */
export interface AdminUserRow {
  id: number
  fullName: string | null
  email: string
  organizations: AdminUserOrganizationRef[]
  twoFactorEnabled: boolean
  hasSso: boolean
  isPlatformAdmin: boolean
  /** ISO 8601, ou `null` sans connexion enregistrée. */
  lastLoginAt: string | null
  /** ISO 8601. */
  createdAt: string
  /** ISO 8601, ou `null`. */
  anonymizedAt: string | null
}

export interface AdminUsersPaginated {
  data: AdminUserRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/** Props de la page `admin/users/index`. */
export interface AdminUsersIndexProps {
  users: AdminUsersPaginated
  filters: AdminUserFilters
}

/** Adhésion d'un compte, fiche `/admin/users/:id`. */
export interface AdminUserMembership {
  organizationId: number
  name: string
  plan: PlanTier
  role: OrgRole
  /** ISO 8601. */
  joinedAt: string
}

/** Identité SSO : le fournisseur seulement, jamais le `subject`. */
export interface AdminUserSsoIdentity {
  provider: SsoProvider
  /** ISO 8601. */
  linkedAt: string
  /** ISO 8601, ou `null`. */
  lastLoginAt: string | null
}

/** Fiche `/admin/users/:id`, en lecture seule. */
export interface AdminUserDetail {
  id: number
  fullName: string | null
  email: string
  locale: string | null
  /** ISO 8601, ou `null` si l'adresse n'est pas vérifiée. */
  emailVerifiedAt: string | null
  twoFactorEnabled: boolean
  isPlatformAdmin: boolean
  /** ISO 8601. */
  createdAt: string
  /** ISO 8601, ou `null`. */
  lastLoginAt: string | null
  /** ISO 8601, ou `null`. */
  deletionRequestedAt: string | null
  /** ISO 8601, ou `null`. */
  anonymizedAt: string | null
  memberships: AdminUserMembership[]
  ssoIdentities: AdminUserSsoIdentity[]
  sessions: {
    active: number
    /** ISO 8601 de la dernière activité, ou `null` sans session active. */
    lastSeenAt: string | null
  }
}

/** Props de la page `admin/users/show`. */
export interface AdminUserShowProps {
  user: AdminUserDetail
}

/** Écran Messages de contact du back-office (#1125). */

/**
 * Périodes de la liste : `recent` = les `ADMIN_DASHBOARD_RECENT_DAYS` derniers
 * jours, la fenêtre de la tuile du tableau de bord.
 */
export const ADMIN_CONTACT_MESSAGE_PERIODS = ['recent'] as const
export type AdminContactMessagePeriod = (typeof ADMIN_CONTACT_MESSAGE_PERIODS)[number]

export interface AdminContactMessageFilters {
  q: string
  /** `''` : tous les sujets. */
  subject: ContactSubject | ''
  /** `''` : toute la période conservée. */
  period: AdminContactMessagePeriod | ''
  page: number
}

/** Ligne de la liste : l'adresse IP n'est jamais servie. */
export interface AdminContactMessageRow {
  id: string
  subject: ContactSubject
  firstName: string
  lastName: string
  email: string
  organization: string | null
  /** Début du message, coupé à `ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH` caractères. */
  excerpt: string
  /** ISO 8601. */
  createdAt: string
}

export interface AdminContactMessagesPaginated {
  data: AdminContactMessageRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/** Props de la page `admin/contact_messages/index`. */
export interface AdminContactMessagesIndexProps {
  messages: AdminContactMessagesPaginated
  filters: AdminContactMessageFilters
}

/** Fiche d'un message : tout sauf l'adresse IP. */
export interface AdminContactMessageDetail {
  id: string
  subject: ContactSubject
  firstName: string
  lastName: string
  email: string
  organization: string | null
  fleetSize: ContactFleetSize | null
  message: string
  locale: string
  /** ISO 8601. */
  createdAt: string
}

/** Props de la page `admin/contact_messages/show`. */
export interface AdminContactMessageShowProps {
  message: AdminContactMessageDetail
}
