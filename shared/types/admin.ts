import type { PlanTier } from './plan.js'

/**
 * Back-office plateforme (#1104, #1121) : types partagés entre les
 * contrôleurs `/admin/*` et leurs pages.
 */

/** Fenêtre glissante des indicateurs « récents » du tableau de bord. */
export const ADMIN_DASHBOARD_RECENT_DAYS = 30

/** Nombre d'organisations listées dans « Dernières inscriptions ». */
export const ADMIN_DASHBOARD_RECENT_ORGANIZATIONS = 5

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
