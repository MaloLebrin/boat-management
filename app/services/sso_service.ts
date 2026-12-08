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
import { emailDomain, isPublicEmailDomain, normalizeSsoDomain } from '#shared/constants/sso'
import {
  SSO_PROVIDERS,
  isSsoProvider,
  type OrganizationSsoSettings,
  type OrganizationSsoSettingsInput,
  type SsoCallbackDriver,
  type SsoProfile,
  type SsoProvider,
  type SsoResolution,
} from '#shared/types/sso'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { randomBytes } from 'node:crypto'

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
    return {
      provider,
      subject: String(raw.id),
      email,
      emailVerified: email !== null && raw.emailVerificationState === 'verified',
      name: raw.name ? raw.name.trim() || null : null,
    }
  }

  /**
   * Retrouve, lie ou crée le compte du profil. Lève une `DomainError` dès
   * qu'une règle n'est pas remplie ; rien n'est écrit dans ce cas.
   */
  async resolveUser(profile: SsoProfile): Promise<{ user: User; resolution: SsoResolution }> {
    if (!profile.emailVerified || profile.email === null) throw new SsoEmailNotVerifiedError()
    const email = profile.email

    const identity = await UserSsoIdentity.query()
      .where('provider', profile.provider)
      .where('subject', profile.subject)
      .preload('user')
      .first()
    if (identity) {
      await this.#assertOrganizationAllowsSso(identity.user)
      identity.email = email
      identity.lastLoginAt = DateTime.now()
      await identity.save()
      await this.#logLogin(identity.user, profile, 'existing_identity')
      return { user: identity.user, resolution: 'existing_identity' }
    }

    const existing = await User.query().where('email', email).whereNull('anonymizedAt').first()
    if (existing) {
      if (existing.emailVerifiedAt === null) throw new SsoLocalAccountNotVerifiedError()
      await this.#assertOrganizationAllowsSso(existing)
      await UserSsoIdentity.create({
        userId: existing.id,
        provider: profile.provider,
        subject: profile.subject,
        email,
        lastLoginAt: DateTime.now(),
      })
      await this.auditLogService.log({
        organizationId: existing.organizationId!,
        userId: existing.id,
        action: 'auth.sso_linked',
        metadata: { provider: profile.provider, email },
      })
      await this.#logLogin(existing, profile, 'linked_by_email')
      return { user: existing, resolution: 'linked_by_email' }
    }

    const user = await this.#createFromDomain(profile, email)
    await this.#logLogin(user, profile, 'created_by_domain')
    return { user, resolution: 'created_by_domain' }
  }

  async #assertOrganizationAllowsSso(user: User): Promise<void> {
    if (user.organizationId === null) throw new SsoPlanNotAllowedError()
    if (user.organization === undefined) await user.load('organization')
    if (!user.organization || !this.quotaService.canUseSso(user.organization)) {
      throw new SsoPlanNotAllowedError()
    }
  }

  /** Inscription par domaine : compte membre, adresse tenue pour vérifiée. */
  async #createFromDomain(profile: SsoProfile, email: string): Promise<User> {
    const domain = emailDomain(email)
    const organization = domain
      ? await Organization.query().where('ssoDomain', domain).where('ssoAutoSignup', true).first()
      : null
    if (!organization) throw new SsoAccountNotFoundError()
    if (!this.quotaService.canUseSso(organization)) throw new SsoPlanNotAllowedError()
    if (!(await this.quotaService.canAddMember(organization))) throw new SsoSignupQuotaError()

    const { user, membership } = await db.transaction(async (trx) => {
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
          lastLoginAt: DateTime.now(),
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

  async #logLogin(user: User, profile: SsoProfile, resolution: SsoResolution): Promise<void> {
    if (user.organizationId === null) return
    await this.auditLogService.log({
      organizationId: user.organizationId,
      userId: user.id,
      action: 'auth.sso_login',
      metadata: { provider: profile.provider, resolution },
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

    if (domain !== null) {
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
    await organization.save()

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
