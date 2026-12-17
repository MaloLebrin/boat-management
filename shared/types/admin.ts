import type { BillingInterval, SubscriptionStatus } from './billing.js'
import type { CurrencyCode } from './currency.js'
import type { FeatureFlagKey } from './feature_flag.js'
import type { FleetSize, OrganizationType, OrgRole } from './organization.js'
import type { ModuleSource, PlanAddon, PlanModule, PlanTier } from './plan.js'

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
  aiTokens: {
    month: string
    used: number
  }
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
  aiTokens: { month: string; used: number }
  flagOverrides: AdminOrganizationFlagOverride[]
}

/** Props de la page `admin/organizations/show`. */
export interface AdminOrganizationShowProps {
  organization: AdminOrganizationDetail
}
