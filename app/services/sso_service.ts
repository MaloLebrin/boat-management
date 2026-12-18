import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import UserSsoIdentity from '#models/user_sso_identity'
import OrganizationMemberJoined from '#events/organization_member_joined'
import AuditLogService from '#services/audit_log_service'
import QuotaService from '#services/quota_service'
import {
  SsoAccessDeniedError,
  SsoAccountNotFoundError,
  SsoAutoSignupWithoutDomainError,
  SsoDomainNotOwnedError,
  SsoDomainTakenError,
  SsoEmailNotVerifiedError,
  SsoLocalAccountNotVerifiedError,
  SsoPlanNotAllowedError,
  SsoProviderFailedError,
  SsoProviderUnavailableError,
  SsoPublicDomainError,
  SsoSettingsPlanError,
  SsoSignupQuotaError,
  SsoStateMismatchError,
} from '#exceptions/sso_errors'
import { AccountSuspendedError } from '#exceptions/account_suspension_errors'
import {
  emailDomain,
  isGoogleEmailAuthoritative,
  isPublicEmailDomain,
  normalizeSsoDomain,
} from '#shared/constants/sso'
import {
  SSO_PROVIDERS,
  isSsoProvider,
  type OrganizationSsoSettings,
  type OrganizationSsoSettingsInput,
  type SsoCallbackDriver,
  type SsoProfile,
  type SsoProvider,
  type SsoUserResolution,
  type SsoCompletedLogin,
} from '#shared/types/sso'
import env from '#start/env'
import { PLAN_LIMITS } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { randomBytes } from 'node:crypto'

/** Violation d'unicité PostgreSQL (requêtes concurrentes). */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === '23505'
}

/** Domaine Workspace (`hd`) d'un profil Google, si l'IdP le fournit. */
function googleHostedDomain(original: unknown): string | null {
  const hd = (original as { hd?: unknown } | null | undefined)?.hd
  return typeof hd === 'string' && hd.length > 0 ? hd : null
}

/**
 * SSO OIDC « Google / Microsoft » (#874, étape 1).
 *
 * Règles de sécurité, dans l'ordre où le callback les applique :
 * 1. le paramètre `state` doit correspondre au cookie chiffré posé à l'aller ;
 * 2. l'IdP doit **affirmer** que l'adresse est vérifiée — sinon rien n'est lié
 *    ni créé, même si une identité existe déjà pour ce `subject` ;
 * 3. une identité déjà liée est retrouvée par `(provider, subject)` ;
 * 4. sinon, liaison à un compte existant **uniquement** si l'adresse FleetAi a
 *    elle aussi été confirmée (#768) — un compte créé par un tiers avec
 *    l'adresse d'autrui ne doit pas devenir accessible ;
 * 5. sinon, création si une organisation a déclaré ce domaine et ouvert
 *    l'inscription par domaine ;
 * 6. dans tous les cas, l'organisation doit avoir `canUseSso` (Entreprise).
 */
@inject()
export default class SsoService {
  constructor(
    private quotaService: QuotaService,
    private auditLogService: AuditLogService
  ) {}

  // ---------------------------------------------------------------------------
  // Fournisseurs
  // ---------------------------------------------------------------------------

  /** Fournisseurs dont l'identifiant et le secret sont posés dans l'environnement. */
  enabledProviders(): SsoProvider[] {
    return SSO_PROVIDERS.filter((provider) => this.#isConfigured(provider))
  }

  /** Garde des routes : fournisseur connu **et** configuré, sinon refus. */
  assertProvider(value: unknown): SsoProvider {
    if (!isSsoProvider(value) || !this.#isConfigured(value)) {
      throw new SsoProviderUnavailableError()
    }
    return value
  }

  #isConfigured(provider: SsoProvider): boolean {
    if (provider === 'google') {
      return Boolean(env.get('GOOGLE_CLIENT_ID') && env.get('GOOGLE_CLIENT_SECRET')?.release())
    }
    return Boolean(env.get('MICROSOFT_CLIENT_ID') && env.get('MICROSOFT_CLIENT_SECRET')?.release())
  }

  // ---------------------------------------------------------------------------
  // Callback
  // ---------------------------------------------------------------------------

  /**
   * Contrôle le retour de l'IdP et rend le profil. Le `state` est vérifié
   * **avant** tout échange de code : un retour forgé ne déclenche aucun appel.
   */
  async readProfile(provider: SsoProvider, driver: SsoCallbackDriver): Promise<SsoProfile> {
    if (driver.accessDenied()) throw new SsoAccessDeniedError()
    if (driver.stateMisMatch()) throw new SsoStateMismatchError()
    if (driver.hasError()) throw new SsoProviderFailedError()

    let raw: Awaited<ReturnType<SsoCallbackDriver['user']>>
    try {
      raw = await driver.user()
    } catch (error) {
      logger.warn({ err: error, provider }, 'SSO: échange du code ou lecture du profil en échec')
      throw new SsoProviderFailedError()
    }

    const email = raw.email ? raw.email.trim().toLowerCase() : null
    let emailVerified = email !== null && raw.emailVerificationState === 'verified'
    // Google n'est autoritaire que sur gmail.com et sur les domaines Workspace
    // (`hd`). Pour une adresse tierce rattachée à un compte Google grand public,
    // `email_verified` ne dit que « vérifiée à la création » : un ancien salarié
    // garderait l'accès après la fermeture de sa boîte.
    if (emailVerified && provider === 'google') {
      emailVerified = isGoogleEmailAuthoritative(email!, googleHostedDomain(raw.original))
    }
    return {
      provider,
      subject: String(raw.id),
      email,
      emailVerified,
      name: raw.name ? raw.name.trim() || null : null,
    }
  }

  /**
   * Retrouve, lie ou crée le compte du profil. Lève une `DomainError` dès
   * qu'une règle n'est pas remplie ; rien n'est écrit dans ce cas.
   */
  async resolveUser(profile: SsoProfile): Promise<SsoUserResolution<User>> {
    try {
      return await this.#resolve(profile)
    } catch (error) {
      // Deux retours concurrents (double clic, deux onglets) : le second bute
      // sur un index unique. On rejoue une fois — il trouve alors l'identité
      // ou le compte que le premier vient d'écrire.
      if (!isUniqueViolation(error)) throw error
      return this.#resolve(profile)
    }
  }

  async #resolve(profile: SsoProfile): Promise<SsoUserResolution<User>> {
    if (!profile.emailVerified || profile.email === null) throw new SsoEmailNotVerifiedError()
    const email = profile.email

    const identity = await UserSsoIdentity.query()
      .where('provider', profile.provider)
      .where('subject', profile.subject)
      .preload('user')
      .first()
    if (identity) {
      this.#assertNotSuspended(identity.user)
      await this.#assertOrganizationAllowsSso(identity.user)
      identity.email = email
      await identity.save()
      return { user: identity.user, resolution: 'existing_identity' }
    }

    const existing = await User.query().where('email', email).whereNull('anonymizedAt').first()
    if (existing) {
      if (existing.emailVerifiedAt === null) throw new SsoLocalAccountNotVerifiedError()
      this.#assertNotSuspended(existing)
      await this.#assertOrganizationAllowsSso(existing)
      await UserSsoIdentity.create({
        userId: existing.id,
        provider: profile.provider,
        subject: profile.subject,
        email,
      })
      await this.auditLogService.log({
        organizationId: existing.organizationId!,
        userId: existing.id,
        action: 'auth.sso_linked',
        metadata: { provider: profile.provider, email },
      })
      return { user: existing, resolution: 'linked_by_email' }
    }

    const user = await this.#createFromDomain(profile, email)
    return { user, resolution: 'created_by_domain' }
  }

  /**
   * Compte suspendu par un admin plateforme (#1135) : refusé avant toute
   * écriture (liaison d'identité, organisation courante). L'IdP a déjà prouvé
   * l'identité : le message dédié ne révèle rien.
   */
  #assertNotSuspended(user: User): void {
    if (user.isSuspended) throw new AccountSuspendedError()
  }

  /**
   * L'organisation courante doit ouvrir le SSO. Sinon, une autre organisation
   * dont le compte est membre et qui l'ouvre devient l'organisation courante :
   * c'est elle qui paie le SSO, la session s'ouvre chez elle.
   */
  async #assertOrganizationAllowsSso(user: User): Promise<void> {
    if (user.organizationId !== null) {
      if (user.organization === undefined) await user.load('organization')
      if (user.organization && this.quotaService.canUseSso(user.organization)) return
    }

    const memberships = await OrganizationMembership.query()
      .select('organizationId')
      .where('userId', user.id)
      .preload('organization')
      .orderBy('id', 'asc')
    const allowed = memberships.find(
      (membership) =>
        membership.organization && this.quotaService.canUseSso(membership.organization)
    )
    if (!allowed) throw new SsoPlanNotAllowedError()

    user.organizationId = allowed.organizationId
    await user.save()
    user.$setRelated('organization', allowed.organization)
  }

  /** Inscription par domaine : compte membre, adresse tenue pour vérifiée. */
  async #createFromDomain(profile: SsoProfile, email: string): Promise<User> {
    const domain = emailDomain(email)
    const organization = domain
      ? await Organization.query().where('ssoDomain', domain).where('ssoAutoSignup', true).first()
      : null
    if (!organization) throw new SsoAccountNotFoundError()
    if (!this.quotaService.canUseSso(organization)) throw new SsoPlanNotAllowedError()

    const { user, membership } = await db.transaction(async (trx) => {
      // Quota relu sous verrou de la ligne `organizations` : deux premières
      // connexions simultanées ne peuvent pas dépasser le plafond de membres.
      await trx.from('organizations').select('id').where('id', organization.id).forUpdate().first()
      const maxMembers = PLAN_LIMITS[organization.plan].maxMembers
      if (maxMembers !== null) {
        const row = await trx
          .from('organization_memberships')
          .where('organization_id', organization.id)
          .count('* as total')
          .first()
        if (Number(row?.total ?? 0) >= maxMembers) throw new SsoSignupQuotaError()
      }

      const created = await User.create(
        {
          email,
          fullName: profile.name,
          organizationId: organization.id,
          // Aucun mot de passe connu : le compte se connecte par SSO, ou passe
          // par « mot de passe oublié » s'il en veut un.
          password: randomBytes(32).toString('hex'),
          emailVerifiedAt: DateTime.now(),
        },
        { client: trx }
      )
      const joined = await OrganizationMembership.create(
        { userId: created.id, organizationId: organization.id, role: 'member' },
        { client: trx }
      )
      await UserSsoIdentity.create(
        {
          userId: created.id,
          provider: profile.provider,
          subject: profile.subject,
          email,
        },
        { client: trx }
      )
      return { user: created, membership: joined }
    })

    await this.auditLogService.log({
      organizationId: organization.id,
      userId: user.id,
      action: 'auth.sso_signup',
      entityType: 'user',
      entityId: user.id,
      metadata: { provider: profile.provider, email, domain },
    })
    await OrganizationMemberJoined.dispatch(membership, organization)
    user.$setRelated('organization', organization)
    return user
  }

  /**
   * Journalise la connexion SSO **une fois la session ouverte** — appelée par
   * `SsoController` ou, si la 2FA FleetAi est active, par
   * `TwoFactorChallengeController` après le code. Un second facteur abandonné
   * ne laisse donc ni `auth.sso_login` ni date de dernière connexion.
   */
  async recordLogin(user: User, login: SsoCompletedLogin): Promise<void> {
    await UserSsoIdentity.query()
      .where('provider', login.provider)
      .where('subject', login.subject)
      .where('userId', user.id)
      .update({ lastLoginAt: DateTime.now().toSQL() })
    if (user.organizationId === null) return
    await this.auditLogService.log({
      organizationId: user.organizationId,
      userId: user.id,
      action: 'auth.sso_login',
      metadata: { provider: login.provider, resolution: login.resolution },
    })
  }

  // ---------------------------------------------------------------------------
  // Réglages de l'organisation
  // ---------------------------------------------------------------------------

  settingsFor(organization: Organization): OrganizationSsoSettings {
    return {
      available: this.quotaService.canUseSso(organization),
      domain: organization.ssoDomain,
      autoSignup: organization.ssoAutoSignup,
      providers: this.enabledProviders(),
    }
  }

  /**
   * Déclare le domaine et l'inscription par domaine. Faute de vérification
   * DNS (étape ultérieure), l'administrateur prouve son lien avec le domaine
   * par sa propre adresse, confirmée, qui doit en faire partie.
   */
  async updateSettings(
    organization: Organization,
    actor: User,
    input: OrganizationSsoSettingsInput
  ): Promise<void> {
    if (!this.quotaService.canUseSso(organization)) throw new SsoSettingsPlanError()

    const domain = input.domain ? normalizeSsoDomain(input.domain) : null
    if (input.autoSignup && domain === null) throw new SsoAutoSignupWithoutDomainError()

    // Domaine inchangé : rien à reprouver — un second admin d'un autre domaine
    // doit pouvoir couper l'inscription par domaine sans le retirer.
    if (domain !== null && domain !== organization.ssoDomain) {
      if (isPublicEmailDomain(domain)) throw new SsoPublicDomainError()
      if (actor.emailVerifiedAt === null || emailDomain(actor.email) !== domain) {
        throw new SsoDomainNotOwnedError()
      }
      const taken = await Organization.query()
        .where('ssoDomain', domain)
        .whereNot('id', organization.id)
        .first()
      if (taken) throw new SsoDomainTakenError()
    }

    const before = { domain: organization.ssoDomain, autoSignup: organization.ssoAutoSignup }
    organization.ssoDomain = domain
    organization.ssoAutoSignup = domain !== null && input.autoSignup
    try {
      await organization.save()
    } catch (error) {
      // Domaine réservé entre la vérification et l'écriture (index unique).
      if (isUniqueViolation(error)) throw new SsoDomainTakenError()
      throw error
    }

    await this.auditLogService.log({
      organizationId: organization.id,
      userId: actor.id,
      action: 'sso.config_changed',
      entityType: 'organization',
      entityId: organization.id,
      metadata: {
        before,
        after: { domain: organization.ssoDomain, autoSignup: organization.ssoAutoSignup },
      },
    })
  }
}
