import type User from '#models/user'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'
import OrgScopedPolicy from '#utils/org_scoped_policy'
import { isStaffRole } from '#shared/types/permissions'

export default class OrganizationPolicy extends OrgScopedPolicy {
  /**
   * Onglets « organisation » des réglages (#1188) : tout ce qui n'est pas
   * `/settings/me` ni `/settings/notifications`. Réservés aux rôles internes
   * (`STAFF_ROLES`) — un `boat_owner`, client externe sans capability, n'y voit
   * ni le plan, ni l'abonnement, ni la consommation de l'organisation.
   *
   * Pas de capability dédiée : la frontière est le rôle, pas un droit. Le
   * mechanic garde ainsi `/settings/billing` en lecture, CTA masqués (#843) ;
   * chaque écran garde ensuite sa propre policy (`viewMembers`, `configureAI`…).
   * Posée sur le groupe de routes par `middleware.staffSettings()`.
   */
  async accessOrganizationSettings(user: User): Promise<AuthorizerResponse> {
    return this.#isStaff(user)
  }

  /**
   * Copilote FleetAi (#1333) — réservé aux rôles internes. Son prompt porte
   * les données de toute l'organisation (roster, planning, tags) : aucune
   * capability ne les borne, la frontière est donc le rôle.
   */
  async useAssistant(user: User): Promise<AuthorizerResponse> {
    return this.#isStaff(user)
  }

  async viewMembers(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'members.view')
  }

  async manageMembers(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'members.manage')
  }

  async configureAI(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'ai.configure')
  }

  async configureBranding(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'branding.configure')
  }

  /**
   * Renommer l'organisation (`PUT /settings/org`, #761) — admin seul.
   *
   * Distinct de `viewMembers`, qui ouvre l'écran : un member consulte
   * `/settings/org` sans pouvoir réécrire la raison sociale qui figure sur les
   * factures émises et les PDF. Distinct aussi de `manageMembers` — gérer un
   * annuaire et changer l'identité contractuelle ne sont pas le même geste.
   */
  async manageOrganization(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'organization.manage')
  }

  /**
   * Import CSV (`/settings/import`) — admin seul (#715). L'import écrit en
   * masse dans l'historique d'entretien, que seul `maintenance.delete` permet
   * ensuite de corriger : ouvrir l'écriture plus largement que la correction
   * laisserait un historique que son auteur ne peut pas défaire.
   */
  async runImport(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'import.run')
  }

  async viewAuditLog(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'audit_log.view')
  }

  /** Reporting financier de flotte (`/reports`, #887) — admin seul. */
  async viewReports(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'reports.view')
  }

  /**
   * Jetons de l'API publique (`/settings/api`, #873) — admin seul. Un jeton
   * lit toute l'organisation (clients, factures), au-delà de ce que voit un
   * membre : le créer est un geste d'administration.
   */
  async manageApi(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'api.manage')
  }

  async manageBilling(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'subscription.manage')
  }

  async #isStaff(user: User): Promise<boolean> {
    if (!user.organizationId) return false
    return isStaffRole(await user.getEffectiveRoleInOrg(user.organizationId))
  }
}
