import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { TrackedRememberMeTokensProvider } from '#utils/tracked_remember_me_tokens_provider'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import Boat from '#models/boat'
import { beforeSave, belongsTo, column, hasMany, manyToMany } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import type { BelongsTo, HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import type { OrgRole } from '#shared/types/organization'
import type { Capability } from '#shared/types/permissions'
import { ROLE_PERMISSIONS } from '#shared/types/permissions'
import { normalizeEmail } from '#shared/helpers/email'
import { isStoredDashboardLayout, type StoredDashboardLayout } from '#shared/types/dashboard_layout'

export default class User extends compose(
  UserSchema,
  withAuthFinder(() => hash.use())
) {
  /** Remember-me reliés au registre des sessions (#885). */
  static rememberMeTokens = new TrackedRememberMeTokensProvider({ tokenableModel: User })

  /**
   * Toute session ouverte **avant** cet instant est révoquée (#763).
   *
   * Posé à la réinitialisation du mot de passe et au changement depuis les
   * réglages. `null` = aucune révocation, l'état de tous les comptes avant la
   * migration.
   */
  @column.dateTime({ serializeAs: null })
  declare sessionsValidAfter: DateTime | null

  /**
   * Secret TOTP **chiffré** (`DataEncryptionService`, #884). Posé dès le
   * début de l'activation : la 2FA n'est active que si
   * `twoFactorConfirmedAt` est renseigné. Jamais sérialisé.
   */
  @column({ serializeAs: null })
  declare twoFactorSecret: string | null

  @column.dateTime({ serializeAs: null })
  declare twoFactorConfirmedAt: DateTime | null

  /** Dernier pas TOTP accepté (anti-rejeu). `bigint` rendu en chaîne par pg. */
  @column({
    serializeAs: null,
    consume: (value: unknown) => (value === null || value === undefined ? null : Number(value)),
  })
  declare twoFactorLastUsedStep: number | null

  /**
   * 2FA active (#884). Testé en vérité et non contre `null` : sur une instance
   * fraîchement créée, les colonnes non fournies valent `undefined`.
   */
  get hasTwoFactorEnabled(): boolean {
    return Boolean(this.twoFactorConfirmedAt) && Boolean(this.twoFactorSecret)
  }

  /**
   * Disposition personnalisée du tableau de bord (ordre des widgets par
   * colonne, widgets masqués). `null` = disposition par défaut. Un blob
   * illisible (version inconnue, ids retirés) est lu comme `null` plutôt que
   * de casser la page : l'utilisateur retrouve le défaut et repersonnalise.
   */
  @column({
    serializeAs: null,
    prepare: (value: StoredDashboardLayout | null) =>
      value === null ? null : JSON.stringify(value),
    consume: (value: unknown): StoredDashboardLayout | null => {
      const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
      return isStoredDashboardLayout(parsed) ? parsed : null
    },
  })
  declare dashboardLayout: StoredDashboardLayout | null

  /**
   * Accès au back-office plateforme `/admin/*` (#1104) — à ne pas confondre
   * avec le rôle `admin` d'une organisation.
   *
   * Posé **uniquement** par la commande `admin:grant` : jamais sérialisé,
   * jamais dans un validateur ni un `merge()` de formulaire, remis à `false`
   * à l'anonymisation.
   */
  @column({ serializeAs: null })
  declare isPlatformAdmin: boolean

  /**
   * Compte suspendu par un admin plateforme (#1135) : `null` pour un compte
   * actif. Bloque toute connexion et coupe la session en cours
   * (`RevokedSessionMiddleware`).
   *
   * Posé **uniquement** depuis le back-office (`AdminUserSupportService`) :
   * jamais sérialisé, jamais dans un validateur ni un `merge()` de formulaire.
   */
  @column.dateTime({ serializeAs: null })
  declare suspendedAt: DateTime | null

  /** Testé en vérité : sur une instance fraîche, la colonne vaut `undefined`. */
  get isSuspended(): boolean {
    return Boolean(this.suspendedAt)
  }

  @beforeSave()
  static normalizeEmail(user: User) {
    if (user.$dirty.email) {
      user.email = normalizeEmail(user.email)
    }
  }

  @belongsTo(() => Organization)
  declare organization: BelongsTo<typeof Organization>

  @hasMany(() => OrganizationMembership)
  declare memberships: HasMany<typeof OrganizationMembership>

  // `boat_owners` only has `created_at` (no `updated_at`) — cf. migration
  // 1820000003000_create_boat_owners_table.
  @manyToMany(() => Boat, {
    pivotTable: 'boat_owners',
    pivotTimestamps: { createdAt: true, updatedAt: false },
  })
  declare ownedBoats: ManyToMany<typeof Boat>

  get initials() {
    const [first, last] = this.fullName ? this.fullName.split(' ') : this.email.split('@')
    if (first && last) {
      return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
    }

    return `${first.slice(0, 2)}`.toUpperCase()
  }

  /**
   * Rôle par organisation, mémoïsé sur l'instance. Une requête HTTP hydrate
   * un seul `User` (`auth.user`) que se partagent le middleware Inertia, les
   * policies Bouncer et `PermissionService` : sans cache, une page bateau
   * refaisait 10 à 20 fois le même SELECT sur `organization_memberships`.
   *
   * Chaque entrée porte la génération de `OrganizationMembership` au moment
   * de la lecture : toute écriture sur une adhésion (create/save/delete) la
   * rend caduque, y compris pour une instance déjà en vie. `forgetRoles()`
   * vide le cache à la main si besoin.
   */
  #roleCache = new Map<number, { role: OrgRole | null; generation: number }>()

  forgetRoles(): void {
    this.#roleCache.clear()
  }

  async getRoleInOrg(orgId: number): Promise<OrgRole | null> {
    const generation = OrganizationMembership.generation
    const cached = this.#roleCache.get(orgId)
    if (cached !== undefined && cached.generation === generation) {
      return cached.role
    }

    const membership = await OrganizationMembership.query()
      .where('userId', this.id)
      .where('organizationId', orgId)
      .first()
    const role = (membership?.role as OrgRole) ?? null
    this.#roleCache.set(orgId, { role, generation })
    return role
  }

  async isAdminOf(orgId: number): Promise<boolean> {
    const role = await this.getRoleInOrg(orgId)
    return role === 'admin'
  }

  /**
   * Resolves the role to use for authorization purposes, including the
   * legacy fallback: a user linked to this org via the organizationId FK but
   * missing an explicit membership row defaults to 'member', matching the
   * pre-capability behavior (any org-linked user could act as a member)
   * until the self-heal (ensureMembershipsForOrgUsers) backfills the row.
   *
   * Both hasPermission() and PermissionService.sharedProps() must go through
   * this single method so the backend authorization result and the
   * frontend-visible capabilities never drift apart.
   */
  async getEffectiveRoleInOrg(orgId: number): Promise<OrgRole | null> {
    const role = await this.getRoleInOrg(orgId)
    if (role) return role
    return this.organizationId === orgId ? 'member' : null
  }

  async hasPermission(orgId: number, capability: Capability): Promise<boolean> {
    const role = await this.getEffectiveRoleInOrg(orgId)
    if (!role) return false
    return ROLE_PERMISSIONS[role].has(capability)
  }
}
