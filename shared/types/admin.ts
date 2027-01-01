import type { PublicAiSurface } from '../constants/public_ai_budget.js'
import type { AppLocale } from '../helpers/locale_path.js'
import type { AdminSharedCatalogKind } from './admin_catalog.js'
import type { AiFeature, AiProvider } from './ai.js'
import type { AnnouncementAudience, AnnouncementKind, AnnouncementStatus } from './announcement.js'
import type { BillingInterval, SubscriptionStatus } from './billing.js'
import type { ContactFleetSize, ContactMessageStatus, ContactSubject } from './contact.js'
import type { CurrencyCode } from './currency.js'
import type { CsvImportType, ImportFailureReason } from './csv.js'
import type { FleetExportType } from './export.js'
import type { FeatureFlagKey } from './feature_flag.js'
import type { FleetSize, OrganizationType, OrgRole } from './organization.js'
import type { ModuleSource, PlanAddon, PlanModule, PlanTier } from './plan.js'
import type { QueueDedupKeyStatus } from './queue.js'
import type {
  SimulatorBoatType,
  SimulatorFollowUpReminderState,
  SimulatorFollowUpStep,
  SimulatorWearLevel,
  SimulatorWinteringZone,
} from './simulator.js'
import type { SsoProvider } from './sso.js'
import type { DateTime } from 'luxon'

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
  /** Messages au statut `new`, toutes dates confondues (#1136). */
  contactMessagesUnhandled: number
  /** Leads du simulateur public (#1335). */
  simulatorLeads: { total: number; newRecently: number }
  aiTokens: AdminAiTokens
  /** Santé des jobs (#1159). */
  jobs: AdminJobsSummary
  /** Imports et exports en échec ou bloqués (#1365). */
  dataTransfers: AdminDataTransfersSummary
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
  /** Remise à 100 % en cours : l'abonnement est offert. */
  offered: AdminOfferedPeriod | null
  /** Sans moyen de paiement, l'abonnement s'arrête à la fin de l'offre (#1144). */
  hasPaymentMethod: boolean
}

export interface AdminOfferedPeriod {
  /** ISO 8601, ou `null` : sans limite. */
  endsAt: string | null
}

export interface AdminOrganizationModule {
  module: PlanModule | PlanAddon
  source: ModuleSource
  /** Unités d'un add-on ; toujours 1 pour un module. */
  quantity: number
}

/** Plans qui passent par un abonnement Stripe. */
export type PaidPlanTier = Exclude<PlanTier, 'starter'>

/** Abonnement offert à une organisation sans abonnement en cours. */
export interface AdminSubscriptionOfferInput {
  planTier: PaidPlanTier
  /** Une valeur de `ADMIN_OFFER_DURATIONS`. */
  duration: string
}

/** Changement de plan d'un abonnement en cours, sans prorata. */
export interface AdminPlanChangeInput {
  planTier: PaidPlanTier
}

/** Période offerte sur un abonnement en cours. */
export interface AdminFreePeriodInput {
  /** Une valeur de `ADMIN_OFFER_DURATIONS`. */
  duration: string
}

/** Module ou add-on offert ; `quantity = 0` le retire. */
export interface AdminGrantedModuleInput {
  module: PlanModule | PlanAddon
  quantity: number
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
  aiQuota: AdminOrganizationAiQuota
  flagOverrides: AdminOrganizationFlagOverride[]
  /**
   * Invitation du responsable (#1152) : servie seulement tant que
   * l'organisation n'a aucun membre — c'est alors la seule façon d'y entrer.
   * `null` : membres présents, ou aucune invitation en attente.
   */
  ownerInvitation: AdminOrganizationOwnerInvitation | null
}

/** Dernière invitation en attente d'une organisation sans membre (#1152). */
export interface AdminOrganizationOwnerInvitation {
  email: string
  /** ISO 8601. */
  expiresAt: string
  /** Le lien ne sert plus : il faut renvoyer une invitation. */
  expired: boolean
}

/**
 * Création d'une organisation depuis le back-office (#1152) : les champs de
 * l'organisation à l'inscription, plus l'adresse de son futur responsable.
 */
export interface AdminOrganizationCreateInput {
  organizationName: string
  organizationType?: OrganizationType | null
  fleetSize?: FleetSize | null
  email: string
  /** Langue de l'e-mail d'invitation, choisie par l'admin (#1172). */
  locale: AppLocale
}

/** (Ré)invitation du responsable d'une organisation sans membre (#1152). */
export interface AdminOwnerInvitationInput {
  email: string
  /** Langue de l'e-mail d'invitation, choisie par l'admin (#1172). */
  locale: AppLocale
}

/**
 * Surcharge temporaire du quota IA d'une organisation (#1140) : remplace le
 * plafond mensuel du plan jusqu'à `expiresAt`. Seule la surcharge **active**
 * est servie ; une surcharge expirée n'existe plus pour l'écran.
 */
export interface AdminAiQuotaOverride {
  tokensPerMonth: number
  /** ISO 8601. */
  expiresAt: string
}

/** Quota IA de la fiche organisation (#1140). */
export interface AdminOrganizationAiQuota {
  /** Plafond mensuel du plan, ou `null` : illimité ou sans IA (pas de surcharge possible). */
  planLimit: number | null
  override: AdminAiQuotaOverride | null
}

/** Transfert de propriété, fiche `/admin/organizations/:id` (#1140). */
export interface AdminOwnershipTransferInput {
  /** Membre de l'organisation qui reçoit le rôle `admin`. */
  userId: number
}

/** Surcharge du quota IA telle que le formulaire l'envoie (#1140). */
export interface AdminAiQuotaOverrideInput {
  tokensPerMonth: number
  /** `YYYY-MM-DD` : la surcharge vaut jusqu'à la fin de ce jour (UTC). */
  expiresOn: string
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
  /** Comptes suspendus (#1135) : `yes` les seuls suspendus, `no` les autres. */
  suspended: AdminUserFlagFilter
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
  /** ISO 8601, ou `null` pour un compte actif (#1135). */
  suspendedAt: string | null
  /**
   * Date d'effet d'une suppression demandée et pas encore exécutée (ISO
   * 8601), ou `null` (#1139).
   */
  deletionScheduledFor: string | null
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

/** Fiche `/admin/users/:id` ; ses actions de support passent par `AdminUserSupportService` (#1135). */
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
  /**
   * Date d'effet de la suppression demandée (ISO 8601) : demande +
   * `ACCOUNT_DELETION_GRACE_DAYS`. `null` sans demande en cours (#1139).
   */
  deletionScheduledFor: string | null
  /**
   * Organisations actives dont le compte est le seul admin : non vide, la
   * suppression est refusée tant que le rôle n'est pas transféré (#1139).
   */
  deletionBlockedBy: string[]
  /** ISO 8601, ou `null`. */
  anonymizedAt: string | null
  /** ISO 8601, ou `null` pour un compte actif (#1135). */
  suspendedAt: string | null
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

/**
 * Filtre de statut (#1136) : un statut, ou `all` (archivés compris). `''`, le
 * défaut, montre les messages **non archivés**.
 */
export const ADMIN_CONTACT_MESSAGE_STATUS_FILTERS = ['new', 'handled', 'archived', 'all'] as const
export type AdminContactMessageStatusFilter = (typeof ADMIN_CONTACT_MESSAGE_STATUS_FILTERS)[number]

export interface AdminContactMessageFilters {
  q: string
  /** `''` : tous les sujets. */
  subject: ContactSubject | ''
  /** `''` : toute la période conservée. */
  period: AdminContactMessagePeriod | ''
  /** `''` : les messages non archivés. */
  status: AdminContactMessageStatusFilter | ''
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
  status: ContactMessageStatus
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
  status: ContactMessageStatus
  /** ISO 8601 de la clôture (traité ou archivé), ou `null` : à traiter. */
  handledAt: string | null
  /** E-mail de l'admin qui l'a clos ; `null` : à traiter, ou compte supprimé depuis. */
  handledByEmail: string | null
  /** Objet de la réponse `mailto:`, dans la langue de l'expéditeur (#1136). */
  replySubject: string
  /** ISO 8601. */
  createdAt: string
}

/**
 * Actions de la fiche (#1136) : chacune mène à un statut. `handle` →
 * `handled`, `reopen` → `new`, `archive` → `archived`.
 */
export const ADMIN_CONTACT_MESSAGE_ACTIONS = ['handle', 'reopen', 'archive'] as const
export type AdminContactMessageAction = (typeof ADMIN_CONTACT_MESSAGE_ACTIONS)[number]

/** Props de la page `admin/contact_messages/show`. */
export interface AdminContactMessageShowProps {
  message: AdminContactMessageDetail
}

/** Écran Consommation IA du back-office (#1126). */

export interface AdminAiUsageFilters {
  /** `yyyy-MM`, un des mois de `AdminAiUsageIndexProps.months`. */
  month: string
  page: number
}

/** Organisation qui a consommé des tokens IA sur le mois. */
export interface AdminAiUsageOrganizationRow {
  id: number
  name: string
  /** Plan **actuel** : la base ne garde pas le plan d'un mois passé. */
  plan: PlanTier
  /** Tokens payés par la plateforme : les seuls que le quota compte (#1132). */
  tokensUsed: number
  /** Tokens du copilote payés par la clé BYOK de l'org : hors quota (#1132). */
  byokTokensUsed: number
  /** Quota mensuel du plan, ou `null` si illimité. */
  quota: number | null
  /** `tokensUsed / quota` (1 = quota atteint), ou `null` si illimité. */
  quotaShare: number | null
  /**
   * Fournisseur BYOK **actif** (`organizations.ai_provider`), ou `null` : clé
   * de la plateforme. Le BYOK ne couvre que le copilote : les autres fonctions
   * restent sur la clé et le quota de la plateforme.
   * Les tokens BYOK n'entrent pas dans le quota (#1132).
   */
  byokProvider: AiProvider | null
  /**
   * Fin de la surcharge **active** du quota (#1140), ISO 8601, ou `null`.
   * Quand elle est posée, `quota` est celui de la surcharge. Comme le plan,
   * c'est l'état actuel, même sur un mois passé.
   */
  quotaOverrideExpiresAt: string | null
}

export interface AdminAiUsageOrganizationsPaginated {
  data: AdminAiUsageOrganizationRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

export interface AdminAiUsageCounters {
  conversations: number
  tokensUsed: number
}

/** Usage public d'un jour, par surface. */
export interface AdminAiUsagePublicDay {
  /** `yyyy-MM-dd`. */
  day: string
  bySurface: Record<PublicAiSurface, AdminAiUsageCounters>
}

export interface AdminAiUsagePublic {
  totals: Record<PublicAiSurface, AdminAiUsageCounters>
  /** Jours avec de l'activité, les plus récents d'abord. */
  days: AdminAiUsagePublicDay[]
}

/**
 * Tokens des organisations sur le mois pour une feature IA (#1346).
 * `unattributed` : tokens émargés avant la ventilation par feature.
 */
export interface AdminAiUsageFeatureRow {
  feature: AiFeature | 'unattributed'
  /** Tokens payés par la plateforme. */
  tokensUsed: number
  /** Tokens payés par les clés BYOK des organisations (copilote), hors quota. */
  byokTokensUsed: number
}

/** Total plateforme d'un mois de l'évolution. */
export interface AdminAiUsageMonthTotal {
  /** `yyyy-MM`. */
  month: string
  organizationTokens: number
  publicTokens: number
}

/** Props de la page `admin/ai_usage/index`. */
export interface AdminAiUsageIndexProps {
  filters: AdminAiUsageFilters
  /** Mois proposés par le sélecteur, du plus récent au plus ancien. */
  months: string[]
  /** Tokens des organisations payés par la plateforme sur le mois, démo exclue. */
  organizationTokens: number
  /** Tokens du copilote payés par les clés BYOK des organisations, hors quota (#1132). */
  organizationByokTokens: number
  organizations: AdminAiUsageOrganizationsPaginated
  /** Par feature, la plus consommatrice d'abord ; `unattributed` en dernier (#1346). */
  features: AdminAiUsageFeatureRow[]
  public: AdminAiUsagePublic
  /**
   * Les `ADMIN_AI_USAGE_HISTORY_MONTHS` mois qui finissent au mois choisi, du
   * plus ancien au plus récent ; moins si certains sont au-delà de la rétention.
   */
  history: AdminAiUsageMonthTotal[]
}

/** Écran Leads du simulateur du back-office (#1335). */

/** Période du dernier contact : `recent` = les `ADMIN_DASHBOARD_RECENT_DAYS` derniers jours. */
export const ADMIN_SIMULATOR_LEAD_PERIODS = ['recent'] as const
export type AdminSimulatorLeadPeriod = (typeof ADMIN_SIMULATOR_LEAD_PERIODS)[number]

/**
 * Rapprochement d'adresse avec les comptes : `converted`, compte créé après le
 * premier contact ; `existingCustomer`, avant — exclu du taux de conversion.
 */
export const ADMIN_SIMULATOR_LEAD_CONVERSIONS = [
  'converted',
  'existingCustomer',
  'notConverted',
] as const
export type AdminSimulatorLeadConversion = (typeof ADMIN_SIMULATOR_LEAD_CONVERSIONS)[number]

/** Accord aux relances (#1314) : seul `confirmed` permet d'écrire au prospect. */
export const ADMIN_SIMULATOR_LEAD_CONSENTS = ['confirmed', 'pending', 'withdrawn', 'none'] as const
export type AdminSimulatorLeadConsent = (typeof ADMIN_SIMULATOR_LEAD_CONSENTS)[number]

/** Les clés sont celles de la query string ; `''` : pas de filtre. */
export interface AdminSimulatorLeadFilters {
  /** Cherché dans l'adresse e-mail. */
  q: string
  period: AdminSimulatorLeadPeriod | ''
  boatType: SimulatorBoatType | ''
  locale: AppLocale | ''
  conversion: AdminSimulatorLeadConversion | ''
  consent: AdminSimulatorLeadConsent | ''
  page: number
}

export interface AdminSimulatorLeadOverview {
  total: number
  newRecently: number
  converted: number
  existingCustomers: number
  /** Convertis parmi les leads qui n'étaient pas déjà clients, de 0 à 1 ; `null` sans aucun. */
  conversionRate: number | null
  consented: number
  /** Liens de partage : anonymes, sans rapport avec un lead. */
  shares: { createdRecently: number; active: number }
}

/** Ligne brute de la liste, telle que PostgreSQL la rend. */
export interface AdminSimulatorLeadListRow {
  id: string
  email: string
  boat_type: SimulatorBoatType
  length_m: number
  hull_wear: SimulatorWearLevel | null
  engine_wear: SimulatorWearLevel | null
  safety_wear: SimulatorWearLevel | null
  rigging_wear: SimulatorWearLevel | null
  wintering_zone: SimulatorWinteringZone | null
  total_min: number
  total_max: number
  locale: string
  created_at: Date
  updated_at: Date
  confirmed_at: Date | null
  user_id: number | null
  d3_status: QueueDedupKeyStatus | null
  d7_status: QueueDedupKeyStatus | null
  consent: AdminSimulatorLeadConsent
  conversion: AdminSimulatorLeadConversion
}

/** Un lead lu par `AdminSimulatorLeadService`, avant mise en forme (écran ou CSV). */
export interface AdminSimulatorLeadRecord {
  id: string
  email: string
  boatType: SimulatorBoatType
  lengthM: number
  hullWear: SimulatorWearLevel | null
  engineWear: SimulatorWearLevel | null
  safetyWear: SimulatorWearLevel | null
  riggingWear: SimulatorWearLevel | null
  winteringZone: SimulatorWinteringZone | null
  totalMin: number
  totalMax: number
  locale: string
  firstContactAt: DateTime
  lastContactAt: DateTime
  consent: AdminSimulatorLeadConsent
  /** Relances du dernier accord demandé. */
  reminders: Record<SimulatorFollowUpStep, SimulatorFollowUpReminderState>
  conversion: AdminSimulatorLeadConversion
  /** Compte de la même personne, `null` sans compte. */
  userId: number | null
}

/** Ligne de la liste : la dernière simulation de cette adresse, dates en ISO 8601. */
export interface AdminSimulatorLeadRow extends Pick<
  AdminSimulatorLeadRecord,
  | 'id'
  | 'email'
  | 'boatType'
  | 'lengthM'
  | 'totalMin'
  | 'totalMax'
  | 'locale'
  | 'consent'
  | 'reminders'
  | 'conversion'
  | 'userId'
> {
  firstContactAt: string
  lastContactAt: string
}

export interface AdminSimulatorLeadPageMeta {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
}

export interface AdminSimulatorLeadPage {
  records: AdminSimulatorLeadRecord[]
  meta: AdminSimulatorLeadPageMeta
}

/** Props de la page `admin/simulator_leads/index`. */
export interface AdminSimulatorLeadsIndexProps {
  overview: AdminSimulatorLeadOverview
  leads: { data: AdminSimulatorLeadRow[]; meta: AdminSimulatorLeadPageMeta }
  filters: AdminSimulatorLeadFilters
  recentDays: number
}

/** Journal des actions admin du back-office (#1127). */

/**
 * Actions tracées. Toute écriture du back-office passe par
 * `PlatformAdminActionService.record()` avec une de ces valeurs : en ajouter
 * une, c'est aussi ajouter son libellé `admin.actions.types.<action>`.
 */
export const PLATFORM_ADMIN_ACTIONS = [
  'featureFlagGlobalSet',
  'featureFlagOverrideSet',
  'featureFlagOverrideRemoved',
  // Messages de contact (#1136).
  'contactMessageHandled',
  'contactMessageReopened',
  'contactMessageArchived',
  // Actions de support sur un compte, fiche `/admin/users/:id` (#1135).
  'userAccessRevoked',
  'userVerificationEmailSent',
  'userPasswordResetSent',
  'userSuspended',
  'userUnsuspended',
  // Impersonation en lecture seule d'un compte (#1141) : début et fin.
  'userImpersonationStarted',
  'userImpersonationEnded',
  // Suppression d'un compte (#1139) : demande (rétractation puis
  // anonymisation par `PurgeDeletedAccounts`) et annulation.
  'userDeletionRequested',
  'userDeletionCancelled',
  // Gestion d'une organisation, fiche `/admin/organizations/:id` (#1140).
  'organizationOwnershipTransferred',
  'organizationAiQuotaOverrideSet',
  'organizationAiQuotaOverrideRemoved',
  // Création d'une organisation et invitation de son responsable (#1152).
  'organizationCreated',
  'organizationOwnerInvited',
  // Abonnement d'une organisation : offre, changement de plan, mois et modules offerts.
  'organizationSubscriptionOffered',
  'organizationPlanChanged',
  'organizationFreePeriodGranted',
  'organizationModuleGranted',
  'organizationModuleRevoked',
  // Export CSV des leads du simulateur : des données personnelles sortent (#1335).
  'simulatorLeadsExported',
  // Référentiels partagés (#1362) : entrée ajoutée ou corrigée.
  'catalogEntryCreated',
  'catalogEntryUpdated',
  // Relance d'un import CSV ou d'un export (#1365).
  'dataImportRetried',
  'dataExportRetried',
  // Annonces plateforme (#1364).
  'announcementCreated',
  'announcementUpdated',
  'announcementDeleted',
] as const
export type PlatformAdminActionType = (typeof PLATFORM_ADMIN_ACTIONS)[number]

/** Nature de la cible : dit vers quel écran pointe le lien du journal. */
export const PLATFORM_ADMIN_TARGET_TYPES = [
  'featureFlag',
  'contactMessage',
  'user',
  'organization',
  'simulatorLeads',
  'catalogEntry',
  'dataImport',
  'dataExport',
  'announcement',
] as const
export type PlatformAdminTargetType = (typeof PLATFORM_ADMIN_TARGET_TYPES)[number]

/** Valeur avant ou après une action ; `null` : absente (pas de ligne, retour au défaut). */
export type PlatformAdminActionValue = string | number | boolean | null

export interface PlatformAdminActionMetadata {
  before: PlatformAdminActionValue
  after: PlatformAdminActionValue
  /** Membre concerné par une action sur une organisation (transfert de propriété, #1140). */
  userId?: number
  /** Fin de la surcharge du quota IA posée (#1140) ou de l'offre, ISO 8601. */
  expiresAt?: string
  /** Durée d'un abonnement ou d'une période offerts, en mois ; `null` : sans limite. */
  offeredMonths?: number | null
  /** Module offert ou retiré ; `before` et `after` sont alors des quantités. */
  module?: PlanModule | PlanAddon
  /** Lignes d'un export (#1335) ; `before` et `after` sont alors `null`. */
  count?: number
  /** Référentiel de l'entrée ajoutée ou corrigée (#1362) ; `before` et `after` sont ses noms. */
  catalog?: AdminSharedCatalogKind
  /** Champs changés d'une annonce (#1364) ou d'une entrée de référentiel, sans leurs valeurs. */
  fields?: string[]
}

/** Auteur d'une écriture du back-office : l'admin connecté et l'IP de sa requête. */
export interface PlatformAdminActor {
  userId: number
  ipAddress: string | null
}

/** Entrée à consigner, telle que l'écriture la décrit. */
export interface PlatformAdminActionInput {
  action: PlatformAdminActionType
  targetType: PlatformAdminTargetType
  targetId: string
  /** Organisation concernée, s'il y en a une (exception de flag…). */
  organizationId: number | null
  metadata: PlatformAdminActionMetadata
}

/** Les clés sont celles de la query string (`?admin=&action=&organization=&page=`). */
export interface AdminActionFilters {
  /** Id de l'admin auteur ; `null` : tous les admins. */
  admin: number | null
  /** `''` : toutes les actions. */
  action: PlatformAdminActionType | ''
  /** Id de l'organisation concernée ; `null` : toutes. */
  organization: number | null
  page: number
}

/** Ligne du journal `/admin/actions`. */
export interface AdminActionRow {
  id: number
  action: PlatformAdminActionType
  targetType: PlatformAdminTargetType
  targetId: string
  /** Libellé de la cible résolu côté serveur (libellé du flag…), sinon son id. */
  targetLabel: string
  adminUserId: number
  /** `null` : compte supprimé depuis (le journal n'a pas de clé étrangère). */
  adminEmail: string | null
  organizationId: number | null
  /** `null` : organisation supprimée depuis, ou action sans organisation. */
  organizationName: string | null
  metadata: PlatformAdminActionMetadata
  ipAddress: string | null
  /** ISO 8601. */
  createdAt: string
}

export interface AdminActionsPaginated {
  data: AdminActionRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/**
 * Entrée lue en base, avant que le transformer résolve le libellé de la cible.
 * `targetUserEmail` : e-mail actuel d'une cible `user` (#1135), `null` sinon
 * ou si le compte a disparu.
 */
export type PlatformAdminActionRecord = Omit<AdminActionRow, 'targetLabel'> & {
  targetUserEmail: string | null
}

export interface PlatformAdminActionPage {
  records: PlatformAdminActionRecord[]
  meta: AdminActionsPaginated['meta']
}

/** Option d'un filtre du journal (admin ou organisation déjà présents au journal). */
export interface AdminActionFilterOption {
  id: number
  label: string
}

/** Props de la page `admin/actions/index`. */
export interface AdminActionsIndexProps {
  actions: AdminActionsPaginated
  filters: AdminActionFilters
  admins: AdminActionFilterOption[]
  organizations: AdminActionFilterOption[]
}

// ── Abonnements (#1155) ─────────────────────────────────────────────────────

/** Plans payants : seuls ceux-là portent un abonnement Stripe. */
export type AdminPaidPlan = Exclude<PlanTier, 'starter'>

/**
 * Filtres transverses de la liste des abonnements :
 * - `free_period` : période offerte en cours (coupon à 100 % sur une durée, #1144) ;
 * - `no_payment_method` : aucun moyen de paiement par défaut chez Stripe ;
 * - `cancel_scheduled` : résiliation programmée à la fin de la période.
 */
export type AdminSubscriptionFlag = '' | 'free_period' | 'no_payment_method' | 'cancel_scheduled'

export interface AdminSubscriptionFilters {
  /** Nom d'organisation recherché. */
  q: string
  status: SubscriptionStatus | ''
  plan: AdminPaidPlan | ''
  interval: BillingInterval | ''
  flag: AdminSubscriptionFlag
  page: number
}

/** Remise en cours, telle que l'écran l'affiche. */
export interface AdminSubscriptionDiscount {
  name: string | null
  percentOff: number | null
  amountOffCents: number | null
  /** Code ISO de la devise du montant, en minuscules comme chez Stripe. */
  currency: string | null
  /** ISO 8601, `null` pour une remise sans fin (`forever`) ou d'une seule facture (`once`). */
  end: string | null
}

/** Ligne de la liste `/admin/subscriptions` et des listes de vigilance. */
export interface AdminSubscriptionRow {
  id: number
  organizationId: number
  organizationName: string
  planTier: PlanTier
  billingInterval: BillingInterval
  status: SubscriptionStatus
  discount: AdminSubscriptionDiscount | null
  hasPaymentMethod: boolean
  /** Fin de la période offerte en cours (ISO 8601), `null` hors période offerte. */
  freePeriodEndsAt: string | null
  /** Le rappel J-7 de cette période offerte est parti (#1144). */
  freePeriodReminded: boolean
  /** ISO 8601. */
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  /** ISO 8601. */
  createdAt: string
  /** Le prix Stripe du plan n'est pas celui du barème pour ce plan et cette périodicité. */
  offCatalog: boolean
  stripeSubscriptionUrl: string
  /** `null` si l'organisation n'a pas de client Stripe. */
  stripeCustomerUrl: string | null
}

export interface AdminSubscriptionsPaginated {
  data: AdminSubscriptionRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/**
 * Ce qu'il faut pour estimer le revenu mensuel d'un abonnement d'après le
 * barème (`shared/helpers/subscription_mrr.ts`).
 */
export interface MrrSubscriptionInput {
  status: SubscriptionStatus
  planTier: PlanTier
  billingInterval: BillingInterval
  discountPercentOff: number | null
  discountAmountOffCents: number | null
  /** ISO 8601, `null` sans fin connue. */
  discountEnd: string | null
  /** Modules et add-ons facturés sur l'abonnement (`source = 'subscription'`). */
  items: Array<{ key: PlanModule | PlanAddon; quantity: number }>
}

/** Indicateurs en tête de l'écran Abonnements. */
export interface AdminSubscriptionsOverview {
  byStatus: Record<SubscriptionStatus, number>
  /** Abonnements en cours (hors `canceled`, `incomplete`, `incomplete_expired`). */
  byPlan: Record<AdminPaidPlan, number>
  byInterval: Record<BillingInterval, number>
  mrr: {
    /** MRR estimé d'après le barème, en centimes d'euro. */
    estimatedCents: number
    /** Abonnements comptés (statut `active` ou `past_due`, prix du barème). */
    countedSubscriptions: number
    /** Abonnements facturables au prix hors barème : non comptés dans l'estimation. */
    offCatalogCount: number
  }
  cancelScheduled: {
    count: number
    /** Part du MRR estimé qui partira avec ces résiliations, en centimes. */
    estimatedCents: number
  }
}

/** Listes de vigilance : ce qui demande un geste. */
export interface AdminSubscriptionsWatchlists {
  /** Périodes offertes qui finissent dans les `ADMIN_FREE_PERIOD_WATCH_DAYS` jours. */
  freePeriodsEnding: AdminSubscriptionRow[]
  /** Paiements en retard (`past_due`), du plus ancien au plus récent. */
  pastDue: AdminSubscriptionRow[]
  /** Checkouts commencés jamais payés (`incomplete`). */
  incomplete: AdminSubscriptionRow[]
}

/** Santé du webhook Stripe, lue dans `processed_stripe_events`. */
export interface AdminStripeWebhookHealth {
  /** ISO 8601 du dernier événement traité, `null` si aucun. */
  lastEventAt: string | null
  /** Aucun événement depuis `ADMIN_STRIPE_WEBHOOK_STALE_HOURS` heures (ou jamais). */
  stale: boolean
  /** Événements par type sur `ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS` jours, du plus fréquent au moins fréquent. */
  eventsByType: Array<{ type: string; count: number }>
}

/** Props de la page `admin/subscriptions/index`. */
export interface AdminSubscriptionsIndexProps {
  overview: AdminSubscriptionsOverview
  watchlists: AdminSubscriptionsWatchlists
  webhook: AdminStripeWebhookHealth
  subscriptions: AdminSubscriptionsPaginated
  filters: AdminSubscriptionFilters
  freePeriodWatchDays: number
  webhookStaleHours: number
  webhookWindowDays: number
}

/** Santé des jobs (#1159) : filtres de la liste des échecs. `''` = toutes. */
export interface AdminFailedJobFilters {
  queue: string
  job: string
  page: number
}

/** Tâche planifiée de `start/scheduler.ts`, lue dans `queue_schedules`. */
export interface AdminJobSchedule {
  /** Identifiant posé par `.id(…)` dans le scheduler. */
  id: string
  jobName: string
  cronExpression: string | null
  everyMs: number | null
  timezone: string
  paused: boolean
  runCount: number
  /** ISO 8601. */
  lastRunAt: string | null
  /** ISO 8601. */
  nextRunAt: string | null
  /** Passage dû depuis plus de `ADMIN_JOBS_LATE_MINUTES` : aucun worker ne le réclame. */
  late: boolean
  /** Échecs de ce job sur `ADMIN_JOBS_RECENT_FAILURE_HOURS`. */
  recentFailures: number
}

/** Une file : jobs par statut et attente du plus ancien. */
export interface AdminJobQueue {
  name: string
  pending: number
  delayed: number
  active: number
  failed: number
  /** ISO 8601 : mise en file du plus ancien job en attente. */
  oldestPendingAt: string | null
  /** Le plus ancien job attend depuis plus de `ADMIN_JOBS_LATE_MINUTES`. */
  backlogged: boolean
}

/** Job pris en charge par un worker et jamais terminé. */
export interface AdminStalledJob {
  id: string
  queue: string
  jobName: string
  attempts: number
  /** ISO 8601. */
  acquiredAt: string
}

/** Job en échec définitif. Le payload n'en sort jamais : il peut porter un e-mail. */
export interface AdminFailedJob {
  id: string
  queue: string
  jobName: string
  attempts: number
  /** ISO 8601. */
  failedAt: string | null
  /** Message d'erreur tronqué à `ADMIN_JOBS_ERROR_EXCERPT_LENGTH`. */
  error: string | null
}

export interface AdminFailedJobsPaginated {
  data: AdminFailedJob[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

/** Valeurs proposées par les filtres de la liste des échecs. */
export interface AdminFailedJobFacets {
  queues: string[]
  jobNames: string[]
}

/** Props de la page `admin/jobs/index`. */
export interface AdminJobsIndexProps {
  schedules: AdminJobSchedule[]
  queues: AdminJobQueue[]
  stalled: AdminStalledJob[]
  failed: AdminFailedJobsPaginated
  facets: AdminFailedJobFacets
  filters: AdminFailedJobFilters
  lateMinutes: number
  recentFailureHours: number
  failedRetentionDays: number
}

/** Tuile « Jobs » du tableau de bord `/admin`. */
export interface AdminJobsSummary {
  recentFailures: number
  lateSchedules: number
}

/** Écran Imports et exports du back-office (#1365). */

export const ADMIN_DATA_TRANSFER_KINDS = ['import', 'export'] as const
export type AdminDataTransferKind = (typeof ADMIN_DATA_TRANSFER_KINDS)[number]

/**
 * États affichés, par nature. `stalled` : en file depuis plus de
 * `ADMIN_DATA_TRANSFERS_STALLED_MINUTES`. `expired` : échéance passée, pas
 * encore purgé.
 */
export const ADMIN_DATA_TRANSFER_STATES = {
  import: ['awaitingConfirmation', 'queued', 'stalled', 'failed'],
  export: ['queued', 'stalled', 'ready', 'failed', 'expired'],
} as const satisfies Record<AdminDataTransferKind, readonly string[]>
export type AdminDataTransferState =
  (typeof ADMIN_DATA_TRANSFER_STATES)[AdminDataTransferKind][number]

/** États d'où le support peut relancer. */
export type AdminRetryableDataTransferState = Extract<AdminDataTransferState, 'failed' | 'stalled'>

/** Relance d'une ligne en échec ou bloquée : possible, ou ce qui l'empêche. */
export type AdminDataTransferRetry = 'available' | 'jobInQueue' | 'requesterUnavailable'

/** Refus d'une relance ; clé de `flash.admin.dataTransfers`. */
export type AdminDataTransferRefusal =
  | 'notFound'
  | 'running'
  | 'stateChanged'
  | 'jobInQueue'
  | 'expired'
  | 'requesterUnavailable'
  | 'requesterNotAllowed'
  | 'boatUnavailable'
  | 'planLimit'
  | 'featureDisabled'
  | 'alreadyImported'
  | 'queueUnavailable'

/** Les clés sont celles de la query string (`?kind=&state=&q=&page=`). */
export interface AdminDataTransferFilters {
  kind: AdminDataTransferKind
  /** `''` : tous les états. */
  state: AdminDataTransferState | ''
  /** Nom de l'organisation ou e-mail du demandeur. */
  q: string
  page: number
}

/** Ligne brute, telle que PostgreSQL la rend. */
export interface AdminDataTransferListRow {
  id: number
  type: CsvImportType | FleetExportType
  state: AdminDataTransferState
  organization_id: number | null
  organization_name: string | null
  user_id: number | null
  user_email: string | null
  row_count: number | null
  created_at: Date
  queued_at: Date | null
  failed_at: Date | null
  kept_until: Date | null
  failure_reason: ImportFailureReason | null
  live_job: boolean
}

export interface AdminDataTransferRow {
  id: number
  type: CsvImportType | FleetExportType
  state: AdminDataTransferState
  organization: { id: number; name: string } | null
  /** `null` : compte supprimé depuis (exports seulement). */
  requester: { id: number; email: string } | null
  /** `null` : export pas encore généré. */
  rowCount: number | null
  /** ISO 8601. */
  createdAt: string
  /** ISO 8601, seulement en file ou bloqué. */
  queuedAt: string | null
  /** ISO 8601, seulement en échec. */
  failedAt: string | null
  /** Suppression prévue (ISO 8601) ; `null` : pas d'échéance. */
  keptUntil: string | null
  /** Code de l'échec d'un import ; un export n'en a pas. */
  failureReason: ImportFailureReason | null
  /** `null` : l'état n'appelle aucune relance. */
  retry: AdminDataTransferRetry | null
}

interface AdminDataTransfersMeta {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
}

export interface AdminDataTransferPage {
  records: AdminDataTransferListRow[]
  meta: AdminDataTransfersMeta
}

export interface AdminDataTransferCounts {
  failed: number
  stalled: number
}

export type AdminDataTransfersSummary = Record<AdminDataTransferKind, AdminDataTransferCounts>

/** Props de la page `admin/data_transfers/index`. */
export interface AdminDataTransfersIndexProps {
  summary: AdminDataTransfersSummary
  transfers: { data: AdminDataTransferRow[]; meta: AdminDataTransfersMeta }
  filters: AdminDataTransferFilters
  stalledMinutes: number
}

/** Champs d'une annonce plateforme (#1364), tels que le formulaire les envoie. */
export const ADMIN_ANNOUNCEMENT_FIELDS = [
  'kind',
  'audience',
  'messageFr',
  'messageEn',
  'startsAt',
  'endsAt',
] as const
export type AdminAnnouncementField = (typeof ADMIN_ANNOUNCEMENT_FIELDS)[number]

export interface AdminAnnouncementInput {
  kind: AnnouncementKind
  audience: AnnouncementAudience
  messageFr: string
  messageEn: string
  startsAt: DateTime
  endsAt: DateTime
}

/** Filtres de `/admin/announcements` ; `''` : tous les statuts. */
export interface AdminAnnouncementFilters {
  status: AnnouncementStatus | ''
  page: number
}

export interface AdminAnnouncementRow {
  id: number
  kind: AnnouncementKind
  audience: AnnouncementAudience
  status: AnnouncementStatus
  messageFr: string
  messageEn: string
  /**
   * Heure de Paris sans décalage (`YYYY-MM-DDTHH:mm`) : la valeur du champ de
   * saisie, affichée telle quelle quel que soit le fuseau du navigateur.
   */
  startsAt: string
  endsAt: string
}

export interface AdminAnnouncementsPaginated {
  data: AdminAnnouncementRow[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

export interface AdminAnnouncementsIndexProps {
  announcements: AdminAnnouncementsPaginated
  filters: AdminAnnouncementFilters
}

export interface AdminAnnouncementEditProps {
  announcement: AdminAnnouncementRow
}
