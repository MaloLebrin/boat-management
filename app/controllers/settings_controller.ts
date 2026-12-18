import { isImpersonating } from '#utils/impersonation'
import OrganizationAiKeyService from '#services/organization_ai_key_service'
import OrganizationMemberService from '#services/organization_member_service'
import PushSubscriptionService from '#services/push_subscription_service'
import * as PushSubscriptionTransformer from '#transformers/push_subscription_transformer'
import OrganizationInvitationService from '#services/organization_invitation_service'
import SubscriptionService from '#services/subscription_service'
import QuotaService from '#services/quota_service'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import OrganizationModuleService from '#services/organization_module_service'
import BoatListService from '#services/boat_list_service'
import OnlinePaymentService from '#services/online_payment_service'
import InvoiceReminderService from '#services/invoice_reminder_service'
import AccountingSettingsService from '#services/accounting_settings_service'
import { BrandingService } from '#services/branding_service'
import OrganizationPolicy from '#policies/organization_policy'
import {
  changePasswordValidator,
  updateAiApiKeyValidator,
  updateAiProviderValidator,
  updateAiSettingsValidator,
  updateLocaleValidator,
  updateOrganizationValidator,
  updateProfileValidator,
  updateThemeValidator,
} from '#validators/user'
import { updateBrandingValidator, uploadLogoValidator } from '#validators/branding'
import { AiProviderKeyMissingError } from '#exceptions/ai_errors'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isAiProvider, modelBelongsToProvider } from '#shared/types/ai'
import { PLAN_LIMITS } from '#shared/types/plan'
import type { ThemePreference } from '#shared/types/theme'
import type { BooleanQuotaKey } from '#shared/types/plan'
import { BILLING_SETTINGS_PATH } from '#shared/constants/billing'
import { AUTH_SESSION_STARTED_AT_KEY } from '#shared/constants/auth'
import PasswordResetService from '#services/password_reset_service'
import TwoFactorService from '#services/two_factor_service'
import SsoService from '#services/sso_service'
import UserSessionService from '#services/user_session_service'
import AccountService from '#services/account_service'
import OrganizationDeletionService from '#services/organization_deletion_service'
import OrganizationService from '#services/organization_service'
import NotificationPreferenceService from '#services/notification_preference_service'
import { TWO_FACTOR_RECOVERY_CODES_FLASH_KEY } from '#shared/constants/two_factor'
import type { TwoFactorSettingsProps } from '#shared/types/two_factor'

@inject()
export default class SettingsController {
  constructor(
    private memberService: OrganizationMemberService,
    private invitationService: OrganizationInvitationService,
    private subscriptionService: SubscriptionService,
    private quotaService: QuotaService,
    private aiTokenQuotaService: AiTokenQuotaService,
    private organizationModuleService: OrganizationModuleService,
    private brandingService: BrandingService,
    private boatListService: BoatListService,
    private pushSubscriptionService: PushSubscriptionService,
    private organizationAiKeyService: OrganizationAiKeyService,
    private passwordResetService: PasswordResetService,
    private onlinePaymentService: OnlinePaymentService,
    private invoiceReminderService: InvoiceReminderService,
    private accountingSettingsService: AccountingSettingsService,
    private twoFactorService: TwoFactorService,
    private userSessionService: UserSessionService,
    private accountService: AccountService,
    private organizationDeletionService: OrganizationDeletionService,
    private notificationPreferenceService: NotificationPreferenceService,
    private organizationService: OrganizationService,
    private ssoService: SsoService
  ) {}

  async me(ctx: HttpContext) {
    const { inertia, auth, session } = ctx
    const user = await auth.authenticate()
    // Impersonation (#1141) : la 2FA en cours d'enrôlement (secret, QR code)
    // n'est jamais montrée à l'admin.
    const revealSecrets = !isImpersonating(ctx)

    // Double authentification (#884). Les codes de secours en clair ne
    // transitent que par le flash qui suit leur génération : affichés une
    // fois, introuvables ensuite.
    const flashedCodes: unknown = session.flashMessages.get(TWO_FACTOR_RECOVERY_CODES_FLASH_KEY)
    const [pendingSetup, recoveryCodesRemaining, enforcement, sessions, account] =
      await Promise.all([
        revealSecrets ? this.twoFactorService.pendingSetup(user) : null,
        user.hasTwoFactorEnabled ? this.twoFactorService.recoveryCodesRemaining(user.id) : 0,
        this.twoFactorService.enforcementFor(user),
        // Appareils et sessions (#885).
        this.userSessionService.settingsFor(user, this.userSessionService.currentId(session)),
        // Zone dangereuse : organisations, suppression du compte (#886).
        this.accountService.settingsFor(user),
      ])
    const twoFactor: TwoFactorSettingsProps = {
      enabled: user.hasTwoFactorEnabled,
      recoveryCodesRemaining,
      pendingSetup,
      recoveryCodes:
        revealSecrets &&
        Array.isArray(flashedCodes) &&
        flashedCodes.every((code) => typeof code === 'string')
          ? flashedCodes
          : null,
      requiredByOrganization: enforcement.required,
      graceEndsAt: enforcement.graceEndsAt,
    }

    return inertia.render('settings/me', { twoFactor, sessions, account })
  }

  /** Gestion des notifications push et des appareils abonnés (#498). */
  async notifications({ inertia, auth }: HttpContext) {
    const user = await auth.authenticate()
    if (user.organizationId !== null) await this.organizationService.loadForUser(user)
    // Rapport mensuel par e-mail (#871) : proposé si le plan ouvre `/reports`.
    const canViewReports =
      user.organizationId !== null && this.quotaService.canViewReports(user.organization)
    const [subscriptions, preferences] = await Promise.all([
      this.pushSubscriptionService.listForUser(user.id),
      // Matrice familles × canaux (#888).
      this.notificationPreferenceService.settingsFor(user, canViewReports),
    ])
    return inertia.render('settings/notifications', {
      pushSubscriptions: subscriptions.map(PushSubscriptionTransformer.toRow),
      preferences,
    })
  }

  async org({ inertia, auth, bouncer }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)
    // Même audience que l'annuaire (#761) : `SettingsShell` n'affiche l'onglet
    // qu'à `members.view`, le backend le garde désormais aussi. Le formulaire
    // de renommage, lui, est gardé par `manageOrganization` sur le PUT.
    await bouncer.with(OrganizationPolicy).authorize('viewMembers')

    return inertia.render('settings/org', {
      organization: {
        id: org.id,
        name: org.name,
        currency: org.currency,
      },
      // Politique 2FA (#884) : éditée par `organization.manage`, lue par tous.
      twoFactorPolicy: await this.twoFactorService.organizationPolicy(org),
      // Suppression de l'organisation (#886) : zone dangereuse, admins seuls.
      deletion: this.organizationDeletionService.stateFor(org),
      // Connexion SSO (#874) : éditée par `organization.manage`, Entreprise.
      sso: this.ssoService.settingsFor(org),
    })
  }

  async members({ inertia, auth, bouncer, impersonation }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)
    // #761 — `allows('manageMembers')` plus bas ne sert qu'au flag d'affichage :
    // sans cette autorisation, tout membre authentifié récupérait l'annuaire
    // complet (e-mails, rôles, invitations en attente). Elle passe avant le
    // `Promise.all` : on ne charge pas des données qu'on va refuser.
    await bouncer.with(OrganizationPolicy).authorize('viewMembers')

    const [members, pendingInvitations, canManageMembers, canAddMember, boatOptions] =
      await Promise.all([
        this.memberService.listMembers(user.organizationId!, { repair: !impersonation }),
        this.invitationService.listPending(user.organizationId!),
        bouncer.with(OrganizationPolicy).allows('manageMembers'),
        this.quotaService.canAddMember(org),
        this.boatListService.listNamesForOrg(user),
      ])

    return inertia.render('settings/members', {
      currentUserId: user.id,
      members,
      pendingInvitations,
      canManageMembers,
      canAddMember,
      boatOptions,
    })
  }

  async billing({ inertia, auth, bouncer }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)
    const limits = PLAN_LIMITS[org.plan]
    const storageLimit = this.quotaService.storageLimitBytes(org)

    const [
      boatCount,
      memberCount,
      activeSub,
      aiTokensUsed,
      aiTokensLimit,
      orgModules,
      orgAddons,
      effective,
    ] = await Promise.all([
      this.quotaService.countBoats(org),
      this.quotaService.countMembers(org),
      this.subscriptionService.getActive(org.id),
      this.aiTokenQuotaService.getUsage(org.id),
      // Plafond en vigueur : la surcharge du back-office passe avant le plan (#1140).
      this.aiTokenQuotaService.monthlyLimit(org),
      this.organizationModuleService.listWithSource(org.id),
      this.organizationModuleService.getActiveAddons(org.id),
      this.organizationModuleService.getEffectiveQuotas(org),
    ])
    const canManageBilling = await bouncer.with(OrganizationPolicy).allows('manageBilling')

    return inertia.render('settings/billing', {
      plan: org.plan,
      quotaUsage: {
        // Limite bateaux = quota effectif (inclut l'add-on `extra_boats`, #333).
        boats: { used: boatCount, limit: effective.maxBoats },
        members: { used: memberCount, limit: limits.maxMembers },
        storage: { usedBytes: org.storageUsedBytes, limitBytes: storageLimit },
        aiTokens: { used: aiTokensUsed, limit: aiTokensLimit },
        canUseAI: limits.canUseAI,
        canExport: limits.canExport,
      },
      subscription: activeSub ? this.subscriptionService.toInfo(activeSub) : null,
      // Nommé `orgModules` (et non `activeModules`) pour NE PAS écraser la prop
      // Inertia partagée `activeModules: PlanModule[]` (chaînes) posée par le
      // middleware et consommée par `usePlan()`/la nav — la fusion Inertia
      // {...shared, ...pageProps} ferait sinon tomber les quotas à tier-only ici.
      orgModules,
      // Add-ons quantitatifs actifs (ex. `extra_boats`) avec quantité + origine.
      orgAddons,
      // Compte Stripe connecté pour le paiement en ligne des factures (#876).
      onlinePayments: await this.onlinePaymentService.settingsFor(org, canManageBilling),
      // Relances automatiques des factures en retard (#878).
      invoiceReminders: await this.invoiceReminderService.settingsFor(org, canManageBilling),
      // Comptes du FEC et SIREN (#879).
      accounting: this.accountingSettingsService.settingsFor(org, canManageBilling),
    })
  }

  async updateProfile({ request, response, session, auth, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const { fullName } = await request.validateUsing(updateProfileValidator)

    await this.accountService.updatePreferences(user, { fullName })

    session.flash('success', i18n.t('flash.settings.profileUpdated'))
    return response.redirect().back()
  }

  async changePassword({ request, response, session, auth, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const { currentPassword, password } = await request.validateUsing(changePasswordValidator)

    const isValid = await this.accountService.verifyPassword(user, currentPassword)
    if (!isValid) {
      session.flashAll()
      session.flash('inputErrorsBag', {
        currentPassword: [i18n.t('validator.settings.wrongCurrentPassword')],
      })
      return response.redirect().back()
    }

    // Révocation des autres sessions (#763) + journal d'audit (#856). On
    // réestampille la session courante pour ne pas déconnecter celui qui
    // vient d'agir — la comparaison du middleware est stricte (`<`).
    const validAfter = await this.passwordResetService.changePasswordForUser(
      user,
      password,
      this.userSessionService.currentId(session)
    )
    session.put(AUTH_SESSION_STARTED_AT_KEY, validAfter.toISO() ?? '')

    session.flash('success', i18n.t('flash.settings.passwordUpdatedOtherDevicesSignedOut'))
    return response.redirect().back()
  }

  /**
   * Le cookie double la colonne `users.locale` pour que les pages pré-auth
   * (login, marketing) rendent la bonne langue dès le serveur — cf. #403.
   * `httpOnly: false` est voulu : le switcher de langue lit ce cookie côté
   * client.
   */
  #rememberLocale(response: HttpContext['response'], locale: 'en' | 'fr'): void {
    response.cookie('locale', locale, { maxAge: '365d', path: '/', httpOnly: false })
  }

  /**
   * Même schéma pour le thème (#416) : cookie signé, lu côté serveur
   * uniquement (`resolveSharedTheme`) — le front applique le thème via la
   * prop partagée.
   */
  #rememberTheme(response: HttpContext['response'], theme: ThemePreference): void {
    response.cookie('theme', theme, { maxAge: '365d', path: '/' })
  }

  async updateLocale({ request, response, session, auth, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const { locale } = await request.validateUsing(updateLocaleValidator)

    await this.accountService.updatePreferences(user, { locale })
    this.#rememberLocale(response, locale)

    session.flash('success', i18n.t('flash.settings.localeUpdated'))
    return response.redirect().back()
  }

  async updateTheme({ request, response, session, auth, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const { theme } = await request.validateUsing(updateThemeValidator)

    await this.accountService.updatePreferences(user, { theme })
    this.#rememberTheme(response, theme)

    session.flash('success', i18n.t('flash.settings.themeUpdated'))
    return response.redirect().back()
  }

  /**
   * Route publique `POST /locale` (switcher de l'en-tête, aussi présent sur
   * le marketing et l'écran de login). Une valeur inconnue est ignorée sans
   * erreur ; la préférence est persistée sur le profil quand l'utilisateur
   * est connecté, pour survivre au logout (#414 / #403).
   */
  async setLocale({ request, response, auth }: HttpContext) {
    // `tryValidate` plutôt que `validateUsing` : le contrat de #414 / #403 est
    // qu'une valeur inconnue soit **ignorée sans erreur**. Un validateur qui
    // lève casserait le switcher sur les pages publiques, où il n'y a pas de
    // formulaire Inertia pour afficher l'erreur de session. On garde donc la
    // tolérance, mais le vocabulaire fermé vient désormais du validateur et
    // non d'une comparaison à la main invisible depuis la couche route.
    const [, payload] = await updateLocaleValidator.tryValidate(request.all())
    if (payload) {
      this.#rememberLocale(response, payload.locale)
      if (await auth.check()) {
        await this.accountService.updatePreferences(auth.user!, { locale: payload.locale })
      }
    }
    return response.redirect().back()
  }

  /** Route publique `POST /theme`, pendant de `setLocale` pour le thème (#416). */
  async setTheme({ request, response, auth }: HttpContext) {
    // Même tolérance que `setLocale` ci-dessus, et pour la même raison.
    const [, payload] = await updateThemeValidator.tryValidate(request.all())
    if (payload) {
      this.#rememberTheme(response, payload.theme)
      if (await auth.check()) {
        await this.accountService.updatePreferences(auth.user!, { theme: payload.theme })
      }
    }
    return response.redirect().back()
  }

  async updateOrganization({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)
    await bouncer.with(OrganizationPolicy).authorize('manageOrganization')

    const { name, currency } = await request.validateUsing(updateOrganizationValidator)
    await this.organizationService.updateDetails(org, { name, currency })

    session.flash('success', i18n.t('flash.settings.orgUpdated'))
    return response.redirect().back()
  }

  async ai({ inertia, auth, bouncer, response, session, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    // La page est ouverte dès qu'un plan a l'IA (`canUseAI`) : la clé API BYOK
    // est un outil de maîtrise des coûts, pas une personnalisation enterprise.
    // Les sections prompt/modèle restent gardées par `canCustomizeAI`
    // (`updateAiSettings`) et masquées côté front.
    if (
      !this.guardPlanFeature(org, 'canUseAI', 'aiSettingsRequirePlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }

    await bouncer.with(OrganizationPolicy).authorize('configureAI')

    return inertia.render('settings/ai', {
      aiSystemPrompt: org.aiSystemPrompt,
      aiModelOverride: org.aiModelOverride,
      aiProvider: org.aiProvider,
      // Jamais les clés elles-mêmes — seuls ces booléens sortent du backend.
      configuredProviders: await this.organizationAiKeyService.listConfigured(org.id),
    })
  }

  async updateAiSettings({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canCustomizeAI', 'aiCustomizationRequiresPlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }

    await bouncer.with(OrganizationPolicy).authorize('configureAI')

    const { aiSystemPrompt, aiModelOverride } =
      await request.validateUsing(updateAiSettingsValidator)

    // Le validator accepte l'union des modèles de tous les fournisseurs ; ici
    // on vérifie l'appartenance au fournisseur actif de l'org (null = mistral).
    const model = aiModelOverride ?? null
    if (model !== null && !modelBelongsToProvider(model, org.aiProvider ?? 'mistral')) {
      session.flashAll()
      session.flash('inputErrorsBag', {
        aiModelOverride: [i18n.t('validator.settings.aiModelWrongProvider')],
      })
      return response.redirect().back()
    }

    await this.organizationService.updateAiSettings(org, {
      aiSystemPrompt: aiSystemPrompt ?? null,
      aiModelOverride: model,
    })

    session.flash('success', i18n.t('flash.settings.aiSettingsUpdated'))
    return response.redirect().back()
  }

  /** Enregistre la clé API du fournisseur `:provider` (BYOK) — chiffrée au repos. */
  async updateAiApiKey({ request, params, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canUseAI', 'aiSettingsRequirePlan', { response, session, i18n })
    ) {
      return
    }

    await bouncer.with(OrganizationPolicy).authorize('configureAI')

    // Le matcher de route garantit déjà un fournisseur connu — narrowing TS.
    if (!isAiProvider(params.provider)) {
      return response.notFound()
    }

    const { aiApiKey } = await request.validateUsing(updateAiApiKeyValidator)

    await this.organizationAiKeyService.setKey(org, params.provider, aiApiKey)

    session.flash('success', i18n.t('flash.settings.aiApiKeyUpdated'))
    return response.redirect().back()
  }

  /**
   * Retire la clé du fournisseur `:provider`. Si c'était le fournisseur actif,
   * l'org revient à la clé de l'app et à son quota.
   */
  async removeAiApiKey({ params, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canUseAI', 'aiSettingsRequirePlan', { response, session, i18n })
    ) {
      return
    }

    await bouncer.with(OrganizationPolicy).authorize('configureAI')

    if (!isAiProvider(params.provider)) {
      return response.notFound()
    }

    await this.organizationAiKeyService.removeKey(org, params.provider)

    session.flash('success', i18n.t('flash.settings.aiApiKeyRemoved'))
    return response.redirect().back()
  }

  /** Sélectionne le fournisseur IA actif — refuse un fournisseur sans clé. */
  async updateAiProvider({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canUseAI', 'aiSettingsRequirePlan', { response, session, i18n })
    ) {
      return
    }

    await bouncer.with(OrganizationPolicy).authorize('configureAI')

    const { aiProvider } = await request.validateUsing(updateAiProviderValidator)

    try {
      await this.organizationAiKeyService.setActiveProvider(org, aiProvider)
    } catch (error) {
      if (error instanceof AiProviderKeyMissingError) {
        session.flash('error', i18n.t('flash.settings.aiProviderKeyMissing'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.settings.aiProviderUpdated'))
    return response.redirect().back()
  }

  async branding({ inertia, auth, bouncer, response, session, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canWhiteLabel', 'brandingRequiresPlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }
    await bouncer.with(OrganizationPolicy).authorize('configureBranding')

    return inertia.render('settings/branding', {
      branding: this.brandingService.toBrandingConfig(org),
    })
  }

  async updateBranding({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canWhiteLabel', 'brandingRequiresPlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }
    await bouncer.with(OrganizationPolicy).authorize('configureBranding')

    const data = await request.validateUsing(updateBrandingValidator)
    await this.brandingService.updateBranding(org, data)

    session.flash('success', i18n.t('flash.settings.brandingUpdated'))
    return response.redirect().back()
  }

  async uploadLogo({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canWhiteLabel', 'brandingRequiresPlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }
    await bouncer.with(OrganizationPolicy).authorize('configureBranding')

    const { logo } = await request.validateUsing(uploadLogoValidator)
    await this.brandingService.uploadLogo(org, logo)

    session.flash('success', i18n.t('flash.settings.logoUpdated'))
    return response.redirect().back()
  }

  async deleteLogo({ response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await auth.authenticate()
    const org = await this.organizationService.loadForUser(user)

    if (
      !this.guardPlanFeature(org, 'canWhiteLabel', 'brandingRequiresPlan', {
        response,
        session,
        i18n,
      })
    ) {
      return
    }
    await bouncer.with(OrganizationPolicy).authorize('configureBranding')

    await this.brandingService.deleteLogo(org)

    session.flash('success', i18n.t('flash.settings.logoDeleted'))
    return response.redirect().back()
  }

  /**
   * Garde une section de réglages derrière un flag de plan. Une section fermée
   * renvoie sur la facturation **avec un flash explicite** (#456) : sans lui, la
   * redirection est muette et l'utilisateur croit à un bug — d'autant que la
   * carte plan coche « IA / Copilote » sur Pro, alors que seule la
   * *personnalisation* du prompt est réservée à Entreprise.
   */
  private guardPlanFeature(
    org: { plan: keyof typeof PLAN_LIMITS },
    flag: BooleanQuotaKey,
    flashKey: string,
    { response, session, i18n }: Pick<HttpContext, 'response' | 'session' | 'i18n'>
  ): boolean {
    if (!PLAN_LIMITS[org.plan][flag]) {
      session.flash('error', i18n.t(`flash.settings.${flashKey}`))
      response.redirect(BILLING_SETTINGS_PATH)
      return false
    }
    return true
  }
}
