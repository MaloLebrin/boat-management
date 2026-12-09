import { QuotaExceededError } from '#exceptions/quota_errors'
import { PortsUnavailableForPrivateProfileError } from '#exceptions/port_errors'
import { UserNotInOrganizationError } from '#exceptions/organization_errors'
import Boat from '#models/boat'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import OrganizationModuleService from '#services/organization_module_service'
import { PLAN_LIMITS, getUpgradeTier, type QuotaUsage } from '#shared/types/plan'
import { canManagePortsFor, isPortlessOrganizationProfile } from '#shared/helpers/plan'
import {
  CSV_IMPORT_PLAN_FLAGS,
  CSV_IMPORT_TYPES,
  type BoatImportOverflow,
  type CsvImportType,
} from '#shared/types/csv'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { inject } from '@adonisjs/core'
import StorageThresholdCrossed from '#events/storage_threshold_crossed'
import db from '@adonisjs/lucid/services/db'

@inject()
export default class QuotaService {
  constructor(private organizationModuleService: OrganizationModuleService) {}
  /**
   * Garde contre un utilisateur sans organisation (issue #279). Les contrôleurs
   * chargent `user.organization` (typé non-null par la relation) puis appellent
   * `assertCan*(user.organization)` ; si `organizationId` est `null` (course à
   * l'onboarding, org supprimée, fixture), `org` vaut `null` à l'exécution et
   * `PLAN_LIMITS[org.plan]` lève une `TypeError` → 500 non géré. On lève ici une
   * erreur métier dédiée, traitée en flash + redirection par le handler global.
   */
  #assertOrganization(org: Organization | null): asserts org is Organization {
    if (org === null) {
      throw new UserNotInOrganizationError()
    }
  }

  async countBoats(org: Organization | null, client?: TransactionClientContract): Promise<number> {
    this.#assertOrganization(org)
    // Un bateau vendu (#870) sort de la flotte active : il ne consomme plus de
    // place dans le quota. Le remettre en service repasse par ce plafond
    // (`BoatStatusService.change`). Un bateau en corbeille (#858) est déjà
    // exclu par le scope du modèle.
    const rows = await Boat.query(client ? { client } : {})
      .where('organizationId', org.id)
      .whereNot('status', 'sold')
      .count('* as total')
    return Number(rows[0].$extras.total)
  }

  async countMembers(org: Organization | null): Promise<number> {
    this.#assertOrganization(org)
    const rows = await OrganizationMembership.query()
      .where('organizationId', org.id)
      .count('* as total')
    return Number(rows[0].$extras.total)
  }

  /**
   * Usage bateaux effectif (compteur + plafond) pour l'upsell côté UI (issue #418) :
   * le badge « 2/2 » et le bouton désactivé au quota ont besoin du couple used/limit,
   * pas seulement du booléen `canAddBoat`. `limit === null` = plan Enterprise (illimité).
   */
  async getBoatUsage(org: Organization | null): Promise<QuotaUsage['boats']> {
    this.#assertOrganization(org)
    const { maxBoats } = await this.organizationModuleService.getEffectiveQuotas(org)
    const used = await this.countBoats(org)
    return { used, limit: maxBoats }
  }

  async canAddBoat(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    // Quotas effectifs (tier + add-on `extra_boats`), pas le tier brut : l'add-on
    // quantitatif relève `maxBoats` au-delà du plafond du plan (épic #333).
    const { maxBoats } = await this.organizationModuleService.getEffectiveQuotas(org)
    if (maxBoats === null) return true
    return (await this.countBoats(org)) < maxBoats
  }

  async assertCanAddBoat(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const { maxBoats } = await this.organizationModuleService.getEffectiveQuotas(org)
    if (maxBoats === null) return

    const current = await this.countBoats(org)
    if (current >= maxBoats) {
      throw new QuotaExceededError('boats', {
        limit: maxBoats,
        current,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  async canAddMember(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    const limits = PLAN_LIMITS[org.plan]
    if (limits.maxMembers === null) return true
    return (await this.countMembers(org)) < limits.maxMembers
  }

  async assertCanAddMember(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const limits = PLAN_LIMITS[org.plan]
    if (limits.maxMembers === null) return

    const current = await this.countMembers(org)
    if (current >= limits.maxMembers) {
      throw new QuotaExceededError('members', {
        limit: limits.maxMembers,
        current,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  assertCanUseAI(org: Organization | null): void {
    this.#assertOrganization(org)
    const limits = PLAN_LIMITS[org.plan]
    if (!limits.canUseAI) {
      throw new QuotaExceededError('ai', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  canExport(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canExport
  }

  assertCanExport(org: Organization | null): void {
    this.#assertOrganization(org)
    const limits = PLAN_LIMITS[org.plan]
    if (!limits.canExport) {
      throw new QuotaExceededError('export', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  /** Reporting financier de flotte (#887) — capacité de tier pure, dès Pro. */
  canViewReports(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canViewReports
  }

  /** Inventaire de pièces (#892) — capacité de tier pure, dès Pro. */
  canManageInventory(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canManageInventory
  }

  assertCanManageInventory(org: Organization | null): void {
    if (!this.canManageInventory(org)) {
      throw new QuotaExceededError('inventory', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org!.plan),
      })
    }
  }

  /** Instruments de bord via Signal K (#988) — capacité de tier pure, dès Pro. */
  canConnectInstruments(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canConnectInstruments
  }

  assertCanConnectInstruments(org: Organization | null): void {
    if (!this.canConnectInstruments(org)) {
      throw new QuotaExceededError('instruments', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org!.plan),
      })
    }
  }

  /** API publique v1 (#873) — capacité de tier pure, Entreprise seul. */
  canUseApi(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canUseApi
  }

  assertCanUseApi(org: Organization | null): void {
    if (!this.canUseApi(org)) {
      throw new QuotaExceededError('api', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org!.plan),
      })
    }
  }

  /** Connexion SSO OIDC (#874) — capacité de tier pure, Entreprise seulement. */
  canUseSso(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return PLAN_LIMITS[org.plan].canUseSso
  }

  // Les capacités clients/pricing/invoices peuvent venir du tier OU d'un
  // module add-on (épic #327) : elles passent par les quotas effectifs.
  // Les autres checks restent tier-only tant qu'aucun module ne les accorde.
  async canManageClients(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    return limits.canManageClients
  }

  async assertCanManageClients(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    if (!limits.canManageClients) {
      throw new QuotaExceededError('clients', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  async canManagePricing(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    return limits.canManagePricing
  }

  async assertCanManagePricing(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    if (!limits.canManagePricing) {
      throw new QuotaExceededError('pricing', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  async canManageReservations(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    return limits.canManageReservations
  }

  async assertCanManageReservations(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    if (!limits.canManageReservations) {
      throw new QuotaExceededError('reservations', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  async canManageInvoices(org: Organization | null): Promise<boolean> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    return limits.canManageInvoices
  }

  async assertCanManageInvoices(org: Organization | null): Promise<void> {
    this.#assertOrganization(org)
    const limits = await this.organizationModuleService.getEffectiveQuotas(org)
    if (!limits.canManageInvoices) {
      throw new QuotaExceededError('invoices', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  /**
   * Cartographie de port (ports, pontons, mouillages, places) — capacité de
   * tier uniquement : aucun module add-on ne l'accorde, elle suit donc
   * `PLAN_LIMITS` et non les quotas effectifs. Réservée à Pro et Entreprise :
   * un plan Starter cadre un ou deux bateaux personnels, il n'a pas de marina
   * à modéliser (#604).
   *
   * S'y ajoute une restriction de **profil** : une organisation déclarée
   * particulier (`organizations.type === 'private'`) n'a pas de marina non
   * plus, même sur un plan qui inclut la fonctionnalité.
   */
  canManagePorts(org: Organization | null): boolean {
    this.#assertOrganization(org)
    return canManagePortsFor(org.plan, org.type)
  }

  /**
   * Deux refus distincts, dans cet ordre : le **profil** d'abord, parce qu'un
   * compte particulier ne débloquera jamais la cartographie en changeant de
   * plan — lui proposer un upgrade serait faux. Le plan ensuite, avec son
   * upsell habituel.
   */
  assertCanManagePorts(org: Organization | null): void {
    this.#assertOrganization(org)
    if (isPortlessOrganizationProfile(org.type)) {
      throw new PortsUnavailableForPrivateProfileError()
    }
    if (!PLAN_LIMITS[org.plan].canManagePorts) {
      throw new QuotaExceededError('ports', {
        limit: null,
        current: 0,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  /**
   * Types d'import CSV que le plan de l'organisation autorise, dans l'ordre de
   * `CSV_IMPORT_TYPES`. Chaque type a son palier (table
   * `CSV_IMPORT_PLAN_FLAGS`) : l'historique d'entretien est une reprise de
   * données réservée à Entreprise (#715), les dépenses du budget se chargent
   * dès Pro, la flotte dès Starter et les clients avec le CRM (#872). Lu sur
   * les quotas **effectifs** : le module `crm_invoicing` ouvre l'import de
   * clients à un Pro, les autres flags restent des capacités de tier.
   *
   * Distinctes de `canExport` (Pro et Entreprise), qui ouvre les **exports**
   * de la même page `/settings/import` : sortir ses propres données n'est pas
   * une migration.
   */
  async importableTypes(org: Organization | null): Promise<CsvImportType[]> {
    this.#assertOrganization(org)
    const quotas = await this.organizationModuleService.getEffectiveQuotas(org)
    return CSV_IMPORT_TYPES.filter((type) => quotas[CSV_IMPORT_PLAN_FLAGS[type]])
  }

  /**
   * Sans `type` : l'organisation peut importer **au moins un** type — c'est ce
   * qui ouvre la section d'import de l'écran. Avec `type` : ce type précis.
   */
  async canImport(org: Organization | null, type?: CsvImportType): Promise<boolean> {
    const types = await this.importableTypes(org)
    if (type === undefined) return types.length > 0
    return types.includes(type)
  }

  /**
   * Même sémantique que `canImport`, en refus. Le flash suit le type : les
   * dépenses (`import_expenses`, upsell vers Pro), les clients (`clients`,
   * le CRM), l'historique ou l'import en général (`import`).
   */
  async assertCanImport(org: Organization | null, type?: CsvImportType): Promise<void> {
    this.#assertOrganization(org)
    if (await this.canImport(org, type)) return
    const feature =
      type === 'expenses' ? 'import_expenses' : type === 'clients' ? 'clients' : 'import'
    throw new QuotaExceededError(feature, {
      limit: null,
      current: 0,
      upgradeTo: getUpgradeTier(org.plan),
    })
  }

  /**
   * Import de flotte (#872) : `count` bateaux de plus tiennent-ils dans le
   * plafond `maxBoats` (quotas effectifs) ? Renvoie `null` s'ils tiennent ; sinon
   * le plafond, le nombre **réel** de bateaux et la place restante — l'aperçu
   * le dit **avant** la confirmation (« 12 bateaux dans le fichier, votre plan
   * en permet 8 »). Avec `client`, le comptage se fait dans cette transaction
   * (voir `BoatImportService.importRows`, qui verrouille l'organisation).
   */
  async boatImportOverflow(
    org: Organization | null,
    count: number,
    client?: TransactionClientContract
  ): Promise<BoatImportOverflow | null> {
    this.#assertOrganization(org)
    const { maxBoats } = await this.organizationModuleService.getEffectiveQuotas(org)
    if (maxBoats === null) return null
    const current = await this.countBoats(org, client)
    const remaining = Math.max(0, maxBoats - current)
    return count > remaining ? { limit: maxBoats, current, remaining } : null
  }

  /**
   * Refus du `confirm` (et du job) quand la flotte a grossi depuis l'aperçu.
   * `current` est le compte réel : une organisation déjà au-delà de son
   * plafond (plan baissé) est signalée `alreadyOverLimit`.
   */
  async assertCanAddBoats(
    org: Organization | null,
    count: number,
    client?: TransactionClientContract
  ): Promise<void> {
    this.#assertOrganization(org)
    const overflow = await this.boatImportOverflow(org, count, client)
    if (overflow === null) return
    throw new QuotaExceededError('boats', {
      limit: overflow.limit,
      current: overflow.current,
      upgradeTo: getUpgradeTier(org.plan),
      alreadyOverLimit: overflow.current > overflow.limit,
    })
  }

  storageLimitBytes(org: Organization | null): number | null {
    this.#assertOrganization(org)
    const gb = PLAN_LIMITS[org.plan].storageGb
    return gb === null ? null : gb * 1024 * 1024 * 1024
  }

  // Note: two concurrent uploads can both read a stale org.storageUsedBytes and both pass this
  // guard. The EmailQueueService correlationSuffix deduplication handles notification races; quota
  // enforcement relies on DB-level atomicity in updateStorageUsed (increment/decrement) rather than
  // this optimistic check.
  assertCanUpload(org: Organization | null, bytes: number): void {
    this.#assertOrganization(org)
    const limit = this.storageLimitBytes(org)
    if (limit === null) return
    if (org.storageUsedBytes > limit) {
      // Already over limit (post-downgrade): even a 0-byte upload is blocked
      throw new QuotaExceededError('storage', {
        limit,
        current: org.storageUsedBytes,
        upgradeTo: getUpgradeTier(org.plan),
        alreadyOverLimit: true,
      })
    }
    if (org.storageUsedBytes + bytes > limit) {
      throw new QuotaExceededError('storage', {
        limit,
        current: org.storageUsedBytes,
        upgradeTo: getUpgradeTier(org.plan),
      })
    }
  }

  async updateStorageUsed(org: Organization | null, deltaBytes: number): Promise<void> {
    this.#assertOrganization(org)
    const limit = this.storageLimitBytes(org)

    // Calculate percentages before and after the update
    const oldBytes = org.storageUsedBytes
    const newBytes = Math.max(0, oldBytes + deltaBytes)

    // Update storage atomically in DB (use snake_case column name)
    if (deltaBytes >= 0) {
      await Organization.query().where('id', org.id).increment('storage_used_bytes', deltaBytes)
    } else {
      // GREATEST(0, …) ensures the column never goes below 0 — fully atomic, no read-then-write race
      await Organization.query()
        .where('id', org.id)
        .update({
          storage_used_bytes: db.raw('GREATEST(0, storage_used_bytes - ?)', [Math.abs(deltaBytes)]),
        })
    }

    // Refresh the organization in-place so the caller's reference reflects the new value.
    await org.refresh()

    // Only check for threshold notifications if adding bytes (not deleting)
    // Note: oldPercent/newPercent are derived from the pre-update in-memory value. Under concurrent
    // uploads two requests could both see oldPercent < 80 and both trigger the 80% email. The
    // correlationSuffix deduplication in EmailQueueService (one email per threshold per month)
    // is the intended safety net for this race window.
    if (deltaBytes > 0 && limit !== null) {
      const oldPercent = (oldBytes / limit) * 100
      const newPercent = (newBytes / limit) * 100

      // Check if we crossed 80% or 100% threshold
      const crossed80 = oldPercent < 80 && newPercent >= 80
      const crossed100 = oldPercent < 100 && newPercent >= 100

      if (crossed80) {
        StorageThresholdCrossed.dispatch(org, 80)
      }
      if (crossed100) {
        StorageThresholdCrossed.dispatch(org, 100)
      }
    }
  }
}
