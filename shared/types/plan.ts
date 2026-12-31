export type PlanTier = 'starter' | 'pro' | 'enterprise'

export function isPlanTier(value: unknown): value is PlanTier {
  return value === 'starter' || value === 'pro' || value === 'enterprise'
}

export interface PlanQuotas {
  maxBoats: number | null
  maxMembers: number | null
  storageGb: number | null
  canUseAI: boolean
  canExport: boolean
  canCustomizeAI: boolean
  /** Retention in days; 0 = no audit log; null = unlimited */
  auditLogRetentionDays: number | null
  /** Monthly AI token limit; null = unlimited */
  aiTokensPerMonth: number | null
  canGroupTasks: boolean
  canWhiteLabel: boolean
  /** Client CRM (clients management) — Enterprise only. */
  canManageClients: boolean
  /** Tarification par bateau — Enterprise only. */
  canManagePricing: boolean
  /**
   * Réservations, états des lieux et contrats de location — périmètre du
   * module Location (#595). Inclus en Entreprise, add-on `charter` sur Pro.
   */
  canManageReservations: boolean
  /** Devis/factures — Enterprise only. */
  canManageInvoices: boolean
  /**
   * Ports, pontons, mouillages et places (cartographie marina) — Enterprise
   * uniquement. Fermé à Starter (#604) et à Pro : modéliser une marina relève
   * de l'offre supérieure.
   */
  canManagePorts: boolean
  /**
   * Import CSV de l'historique d'entretien (`/settings/import`, type
   * `maintenance`) — Entreprise uniquement (#715). Capacité de tier pure :
   * aucun module ni add-on ne l'accorde. À ne pas confondre avec `canExport`,
   * qui ouvre les **exports** de la même page dès le plan Pro : reprendre un
   * historique en masse est une opération de migration, la sortie de ses
   * propres données ne l'est pas.
   */
  canImport: boolean
  /**
   * Import CSV / Excel des dépenses du budget (`/settings/import`, type
   * `expenses`) — dès le plan **Pro**. Contrairement à l'historique
   * d'entretien, charger un relevé de dépenses relève du suivi courant d'un
   * budget, pas d'une migration : le refuser à Pro n'avait pas de raison
   * d'être. Capacité de tier pure elle aussi, sans module ni add-on. La
   * correspondance type d'import → flag vit dans `CSV_IMPORT_PLAN_FLAGS`
   * (`shared/types/csv.ts`).
   */
  canImportExpenses: boolean
  /**
   * Import CSV / Excel de la flotte (`/settings/import`, type `boats`, #872)
   * — **dès Starter** : c'est l'onboarding, le bloquer tue la conversion. Le
   * plafond `maxBoats` (quotas effectifs) s'applique toujours, avant la
   * confirmation. Capacité de tier pure.
   */
  canImportFleet: boolean
  /**
   * Reporting financier de flotte (`/reports`, #887) — dès le plan **Pro**.
   * Starter voit un aperçu figé de la page, sans données. Capacité de tier
   * pure : aucun module ne l'accorde (les revenus de location n'y
   * apparaissent qu'avec le module Location, mais les coûts se lisent sans).
   */
  canViewReports: boolean
  /**
   * Inventaire de pièces au niveau de l'organisation (`/inventory`, #892) :
   * stock central, fournisseurs, bons de commande — dès le plan **Pro**.
   * Capacité de tier pure, comme le reporting.
   */
  canManageInventory: boolean
  /**
   * Instruments de bord via Signal K (#986, #988) : enregistrer le serveur
   * Signal K d'un bateau et ingérer sa télémétrie — dès le plan **Pro**.
   * Capacité de tier pure, comme l'inventaire.
   */
  canConnectInstruments: boolean
  /**
   * API publique v1 (`/api/v1`, #873) et jetons d'accès de l'organisation
   * (`/settings/api`) — Entreprise uniquement. Capacité de tier pure : aucun
   * module ni add-on ne l'accorde. Un passage sous Entreprise coupe l'API
   * sans supprimer les jetons, qui redeviennent valides au retour du plan.
   */
  canUseApi: boolean
  /**
   * Connexion SSO OIDC « Google / Microsoft » (#874, étape 1) et inscription
   * par domaine e-mail — Entreprise uniquement. Capacité de tier pure : aucun
   * module ni add-on ne l'accorde.
   */
  canUseSso: boolean
}

export interface QuotaUsage {
  boats: { used: number; limit: number | null }
  members: { used: number; limit: number | null }
  storage: { usedBytes: number; limitBytes: number | null }
  aiTokens: { used: number; limit: number | null }
  canUseAI: boolean
  canExport: boolean
}

export interface PlanPrice {
  monthly: number
  annualMonthly: number
  annualTotal: number
}

/**
 * Barème des socles. `annualTotal` est le montant **réellement facturé** par
 * Stripe pour douze mois ; `annualMonthly` en est le mensuel-équivalent affiché
 * sur la page tarifs, arrondi à l'euro (#612). Entreprise est le seul palier où
 * l'arrondi se voit : 950 / 12 = 79,17 € affichés « 79 € ». La correspondance
 * avec le catalogue Stripe se vérifie par `node ace pricing:check`.
 */
export const PLAN_PRICES: Record<PlanTier, PlanPrice> = {
  starter: { monthly: 0, annualMonthly: 0, annualTotal: 0 },
  pro: { monthly: 20, annualMonthly: 16, annualTotal: 192 },
  enterprise: { monthly: 99, annualMonthly: 79, annualTotal: 950 },
}

export const PLAN_LIMITS: Record<PlanTier, PlanQuotas> = {
  starter: {
    maxBoats: 2,
    maxMembers: 1,
    storageGb: 1,
    canUseAI: false,
    canExport: false,
    canCustomizeAI: false,
    auditLogRetentionDays: 0,
    aiTokensPerMonth: null,
    canGroupTasks: false,
    canWhiteLabel: false,
    canManageClients: false,
    canManagePricing: false,
    canManageReservations: false,
    canManageInvoices: false,
    canManagePorts: false,
    canImport: false,
    canImportExpenses: false,
    canImportFleet: true,
    canViewReports: false,
    canManageInventory: false,
    canConnectInstruments: false,
    canUseApi: false,
    canUseSso: false,
  },
  pro: {
    maxBoats: 8,
    maxMembers: 5,
    storageGb: 20,
    canUseAI: true,
    canExport: true,
    canCustomizeAI: false,
    auditLogRetentionDays: 90,
    aiTokensPerMonth: 1_000_000,
    canGroupTasks: true,
    canWhiteLabel: false,
    canManageClients: false,
    canManagePricing: false,
    canManageReservations: false,
    canManageInvoices: false,
    canManagePorts: false,
    canImport: false,
    canImportExpenses: true,
    canImportFleet: true,
    canViewReports: true,
    canManageInventory: true,
    canConnectInstruments: true,
    canUseApi: false,
    canUseSso: false,
  },
  enterprise: {
    maxBoats: null,
    maxMembers: null,
    storageGb: null,
    canUseAI: true,
    canExport: true,
    canCustomizeAI: true,
    auditLogRetentionDays: null,
    aiTokensPerMonth: null,
    canGroupTasks: true,
    canWhiteLabel: true,
    canManageClients: true,
    canManagePricing: true,
    canManageReservations: true,
    canManageInvoices: true,
    canManagePorts: true,
    canImport: true,
    canImportExpenses: true,
    canImportFleet: true,
    canViewReports: true,
    canManageInventory: true,
    canConnectInstruments: true,
    canUseApi: true,
    canUseSso: true,
  },
}

/**
 * Modules add-ons souscriptibles à la carte sur le socle Pro (épic #327).
 * Enterprise les inclut tous ; Starter n'y a pas accès.
 */
export type PlanModule = 'charter' | 'crm_invoicing'

export const PLAN_MODULES: readonly PlanModule[] = ['charter', 'crm_invoicing'] as const

/**
 * Origine d'un module actif : souscrit via Stripe, ou offert manuellement
 * (grandfathering des comptes existants, geste commercial).
 */
export type ModuleSource = 'subscription' | 'granted'

/** Module actif d'une organisation avec son origine, pour l'affichage in-app. */
export interface ActiveModuleInfo {
  module: PlanModule
  source: ModuleSource
}

export const MODULE_PRICES: Record<PlanModule, PlanPrice> = {
  charter: { monthly: 15, annualMonthly: 12, annualTotal: 144 },
  crm_invoicing: { monthly: 15, annualMonthly: 12, annualTotal: 144 },
}

/**
 * Flags de `PlanQuotas` accordés par chaque module, fusionnés avec ceux du
 * tier par la résolution des quotas effectifs (#329). Un module ne peut
 * qu'accorder des capacités, jamais en retirer.
 */
export const MODULE_FLAGS: Record<PlanModule, Partial<PlanQuotas>> = {
  charter: { canManagePricing: true, canManageReservations: true },
  crm_invoicing: { canManageClients: true, canManageInvoices: true },
}

export function isPlanModule(value: string): value is PlanModule {
  return (PLAN_MODULES as readonly string[]).includes(value)
}

/**
 * Add-ons **quantitatifs** souscriptibles sur le socle Pro (épic #333). À la
 * différence des modules (`PlanModule`) qui sont des flags booléens de
 * capacité, un add-on porte une **quantité** et **augmente un quota numérique**
 * (ex. `extra_boats` relève `maxBoats` de `perUnit × quantity`). Enterprise
 * ayant des quotas illimités (`null`), les add-ons y sont sans objet.
 */
export type PlanAddon = 'extra_boats'

export const PLAN_ADDONS: readonly PlanAddon[] = ['extra_boats'] as const

/** Prix unitaire d'un add-on (par unité de quantité, ex. par bateau). */
export const ADDON_PRICES: Record<PlanAddon, PlanPrice> = {
  extra_boats: { monthly: 4, annualMonthly: 3, annualTotal: 36 },
}

/** Clés de `PlanQuotas` dont la valeur est numérique (`number | null`). */
export type NumericQuotaKey = {
  [K in keyof PlanQuotas]: PlanQuotas[K] extends number | null ? K : never
}[keyof PlanQuotas]

/** Clés de `PlanQuotas` dont la valeur est un flag booléen de capacité. */
export type BooleanQuotaKey = {
  [K in keyof PlanQuotas]: PlanQuotas[K] extends boolean ? K : never
}[keyof PlanQuotas]

/**
 * Incrément de quota accordé par **une unité** d'add-on : le champ numérique de
 * `PlanQuotas` visé et le nombre ajouté par unité. La résolution des quotas
 * effectifs additionne `perUnit × quantity` au quota du tier (jamais sur un
 * quota illimité `null`).
 */
export const ADDON_QUOTA_INCREMENTS: Record<
  PlanAddon,
  { field: NumericQuotaKey; perUnit: number }
> = {
  extra_boats: { field: 'maxBoats', perUnit: 1 },
}

/** Add-on actif d'une organisation avec sa quantité et son origine, pour l'affichage in-app. */
export type ActiveAddonInfo = {
  addon: PlanAddon
  quantity: number
  source: ModuleSource
}

export function isPlanAddon(value: string): value is PlanAddon {
  return (PLAN_ADDONS as readonly string[]).includes(value)
}

export function getUpgradeTier(current: PlanTier): PlanTier | null {
  if (current === 'starter') return 'pro'
  if (current === 'pro') return 'enterprise'
  return null
}

/**
 * Capacités gardées par module sur des groupes de routes
 * (`middleware.requireModulePlan({ feature })`) : chacune correspond à un
 * `assertCanManage*` de `QuotaService` et à un message `flash.quota.<feature>Exceeded`.
 */
export type ModulePlanFeature =
  | 'clients'
  | 'invoices'
  | 'pricing'
  | 'reservations'
  | 'inventory'
  | 'instruments'
