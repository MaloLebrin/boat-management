import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { checkoutThrottle, preferencesThrottle } from '#start/limiter'
import { AI_PROVIDERS } from '#shared/types/ai'
import { CSV_IMPORT_TYPES } from '#shared/types/csv'

// Un fournisseur inconnu ne matche pas la route → 404 natif (pas de 500).
const AI_PROVIDER_MATCHER = new RegExp(`^(${AI_PROVIDERS.join('|')})$`)

const SettingsController = () => import('#controllers/settings_controller')
const BillingController = () => import('#controllers/billing_controller')
const AuditLogsController = () => import('#controllers/audit_logs_controller')
const CsvImportController = () => import('#controllers/csv_import_controller')
const CsvImportTemplatesController = () => import('#controllers/csv_import_templates_controller')
const OnlinePaymentsController = () => import('#controllers/online_payments_controller')
const InvoiceRemindersController = () => import('#controllers/invoice_reminders_controller')
const AccountingSettingsController = () => import('#controllers/accounting_settings_controller')
const DataExportsController = () => import('#controllers/data_exports_controller')
const TwoFactorSettingsController = () => import('#controllers/two_factor_settings_controller')
const SsoSettingsController = () => import('#controllers/sso_settings_controller')
const UserSessionsController = () => import('#controllers/user_sessions_controller')
const AccountController = () => import('#controllers/account_controller')
const OrganizationDeletionController = () => import('#controllers/organization_deletion_controller')
const ApiTokensController = () => import('#controllers/api_tokens_controller')
const TagsController = () => import('#controllers/tags_controller')
const NotificationPreferencesController = () =>
  import('#controllers/notification_preferences_controller')

// Préférences pré-auth (switchers de langue et de thème, aussi disponibles
// sur le marketing et l'écran de login) : persistées sur le profil quand
// l'utilisateur est connecté, en cookie sinon.
router.post('/locale', [SettingsController, 'setLocale']).as('locale.set').use(preferencesThrottle)
router.post('/theme', [SettingsController, 'setTheme']).as('theme.set').use(preferencesThrottle)

router
  .group(() => {
    // Réglages personnels : ouverts à tout utilisateur connecté, `boat_owner`
    // compris (#1188) — son compte, sa sécurité, ses notifications.
    router.get('settings', ({ response }) => response.redirect('/settings/me')).as('settings.index')
    router.get('settings/me', [SettingsController, 'me']).as('settings.me')
    // Double authentification (#884).
    router
      .post('settings/two-factor', [TwoFactorSettingsController, 'store'])
      .as('settings.two_factor.store')
    router
      .post('settings/two-factor/confirm', [TwoFactorSettingsController, 'confirm'])
      .as('settings.two_factor.confirm')
    router
      .delete('settings/two-factor/setup', [TwoFactorSettingsController, 'cancel'])
      .as('settings.two_factor.cancel')
    router
      .delete('settings/two-factor', [TwoFactorSettingsController, 'destroy'])
      .as('settings.two_factor.destroy')
    router
      .post('settings/two-factor/recovery-codes', [
        TwoFactorSettingsController,
        'regenerateRecoveryCodes',
      ])
      .as('settings.two_factor.recovery_codes')
    // Appareils et sessions connectés (#885). `others` et `remembered` avant
    // `:id` : sinon ils seraient lus comme un identifiant de session.
    router
      .delete('settings/sessions/others', [UserSessionsController, 'destroyOthers'])
      .as('settings.sessions.destroy_others')
    router
      .delete('settings/sessions/remembered', [UserSessionsController, 'destroyRemembered'])
      .as('settings.sessions.destroy_remembered')
    router
      .put('settings/sessions/notifications', [UserSessionsController, 'updateNotifications'])
      .as('settings.sessions.notifications')
    router
      .delete('settings/sessions/:id', [UserSessionsController, 'destroy'])
      .where('id', router.matchers.uuid())
      .as('settings.sessions.destroy')
    // Gestion du compte en libre-service (#886) : export de ses données,
    // quitter une organisation, supprimer son compte (la suppression de
    // l'organisation, elle, est rangée avec les onglets organisation).
    router.get('settings/me/export', [AccountController, 'export']).as('settings.account.export')
    router
      .delete('settings/me/memberships/:organizationId', [AccountController, 'leave'])
      .where('organizationId', router.matchers.number())
      .as('settings.account.leave')
    router.delete('settings/me', [AccountController, 'destroy']).as('settings.account.destroy')
    router
      .get('settings/notifications', [SettingsController, 'notifications'])
      .as('settings.notifications')
    router
      .put('settings/notifications/preferences', [NotificationPreferencesController, 'update'])
      .as('settings.notifications.preferences')
    router
      .put('settings/profile', [SettingsController, 'updateProfile'])
      .as('settings.profile.update')
    router
      .put('settings/password', [SettingsController, 'changePassword'])
      .as('settings.password.update')
    router.put('settings/locale', [SettingsController, 'updateLocale']).as('settings.locale.update')
    router.put('settings/theme', [SettingsController, 'updateTheme']).as('settings.theme.update')
    // Téléchargement d'un export généré (#879) : hors `/settings`, signé et
    // scopé à l'auteur de l'export par `DataExportService.findFileForUser`.
    router.get('exports/:id/download', [DataExportsController, 'download']).as('exports.download')

    // Onglets « organisation » des réglages (#1188) : réservés aux rôles
    // internes (`STAFF_ROLES`) par `OrganizationPolicy.accessOrganizationSettings`.
    // Un `boat_owner` est renvoyé sur `/owner/boats` en lecture, refusé par
    // Bouncer en écriture. Toute route `settings/*` qui n'est pas un réglage
    // personnel se range ici. Chaque écran garde ensuite sa propre policy.
    router
      .group(() => {
        router
          .delete('settings/org', [OrganizationDeletionController, 'destroy'])
          .as('settings.org.destroy')
        router
          .post('settings/org/restore', [OrganizationDeletionController, 'cancel'])
          .as('settings.org.restore')
        router
          .put('settings/org/two-factor', [TwoFactorSettingsController, 'updateOrganizationPolicy'])
          .as('settings.org.two_factor')
        // Réglages SSO (#874) : domaine et inscription par domaine, Entreprise.
        router.put('settings/org/sso', [SsoSettingsController, 'update']).as('settings.org.sso')
        router.get('settings/org', [SettingsController, 'org']).as('settings.org')
        router.get('settings/members', [SettingsController, 'members']).as('settings.members')
        router.get('settings/billing', [SettingsController, 'billing']).as('settings.billing')
        router
          .post('settings/billing/checkout', [BillingController, 'checkout'])
          .as('settings.billing.checkout')
          // Passer au paiement engage de l'argent sur une adresse dont rien ne
          // prouve encore qu'elle appartient à l'inscrit (#768). Le portail
          // Stripe, lui, reste ouvert : un client déjà payant doit pouvoir gérer
          // son abonnement, y compris le résilier.
          .use(middleware.requireVerifiedEmail())
          // Chaque envoi avec un code promo interroge Stripe (#955) : borné pour
          // qu'un compte vérifié ne puisse pas énumérer les codes existants.
          .use(checkoutThrottle)
        router
          .post('settings/billing/portal', [BillingController, 'portal'])
          .as('settings.billing.portal')
        router
          .post('settings/billing/module', [BillingController, 'addModule'])
          .as('settings.billing.module.add')
        router
          .delete('settings/billing/module', [BillingController, 'removeModule'])
          .as('settings.billing.module.remove')
        router
          .post('settings/billing/module/enterprise', [
            BillingController,
            'activateEnterpriseModule',
          ])
          .as('settings.billing.module.enterprise.activate')
        router
          .delete('settings/billing/module/enterprise', [
            BillingController,
            'deactivateEnterpriseModule',
          ])
          .as('settings.billing.module.enterprise.deactivate')
        router
          .post('settings/billing/addon', [BillingController, 'setAddon'])
          .as('settings.billing.addon.set')
        // Compte Stripe connecté de l'organisation (#876) : l'argent des clients
        // y arrive — même exigence d'adresse vérifiée que le passage au paiement.
        router
          .post('settings/billing/online-payments', [OnlinePaymentsController, 'connect'])
          .as('settings.billing.onlinePayments.connect')
          .use(middleware.requireVerifiedEmail())
        router
          .get('settings/billing/online-payments/refresh', [OnlinePaymentsController, 'refresh'])
          .as('settings.billing.onlinePayments.refresh')
          .use(middleware.requireVerifiedEmail())
        router
          .get('settings/billing/online-payments/return', [OnlinePaymentsController, 'return'])
          .as('settings.billing.onlinePayments.return')
        router
          .delete('settings/billing/online-payments', [OnlinePaymentsController, 'disconnect'])
          .as('settings.billing.onlinePayments.disconnect')
        // Relances automatiques des factures en retard (#878).
        router
          .patch('settings/billing/invoice-reminders', [
            InvoiceRemindersController,
            'updateSettings',
          ])
          .as('settings.billing.invoiceReminders.update')
        router
          .put('settings/org', [SettingsController, 'updateOrganization'])
          .as('settings.org.update')
        router.get('settings/ai', [SettingsController, 'ai']).as('settings.ai')
        router.put('settings/ai', [SettingsController, 'updateAiSettings']).as('settings.ai.update')
        router
          .put('settings/ai/provider', [SettingsController, 'updateAiProvider'])
          .as('settings.ai.provider.update')
        router
          .put('settings/ai/api-key/:provider', [SettingsController, 'updateAiApiKey'])
          .as('settings.ai.apiKey.update')
          .where('provider', AI_PROVIDER_MATCHER)
        router
          .delete('settings/ai/api-key/:provider', [SettingsController, 'removeAiApiKey'])
          .as('settings.ai.apiKey.remove')
          .where('provider', AI_PROVIDER_MATCHER)
        router.get('settings/audit-log', [AuditLogsController, 'index']).as('settings.auditLog')
        // Jetons de l'API publique v1 (#873) — admin, plan Entreprise.
        router.get('settings/api', [ApiTokensController, 'index']).as('settings.api')
        router
          .post('settings/api/tokens', [ApiTokensController, 'store'])
          .as('settings.api.tokens.store')
        router
          .delete('settings/api/tokens/:id', [ApiTokensController, 'destroy'])
          .where('id', router.matchers.number())
          .as('settings.api.tokens.destroy')
        router.get('settings/branding', [SettingsController, 'branding']).as('settings.branding')
        router
          .put('settings/branding', [SettingsController, 'updateBranding'])
          .as('settings.branding.update')
        router
          .post('settings/branding/logo', [SettingsController, 'uploadLogo'])
          .as('settings.branding.logo.upload')
        router
          .delete('settings/branding/logo', [SettingsController, 'deleteLogo'])
          .as('settings.branding.logo.delete')
        // Exports comptables (#879) : comptes du FEC, exports générés en
        // arrière-plan et leur téléchargement par lien signé.
        router
          .put('settings/billing/accounting', [AccountingSettingsController, 'update'])
          .as('settings.billing.accounting.update')
        router.get('settings/exports', [DataExportsController, 'index']).as('settings.exports')
        router.get('settings/import', [CsvImportController, 'show']).as('settings.import')
        // Guide de préparation d'un fichier de flotte (#872) : contenu statique,
        // ouvert à tout membre connecté — lire le guide n'importe rien.
        router
          .get('settings/import/guide', [CsvImportController, 'guide'])
          .as('settings.import.guide')
        // Flag `csvImport` (#1104) : coupé, l'import est indisponible (flash + retour).
        // `cancel` reste ouvert — il ne fait que vider une attente déjà posée — et
        // l'écran, avec les exports, reste lisible.
        router
          .post('settings/import/preview', [CsvImportController, 'preview'])
          .as('settings.import.preview')
          .use(middleware.requireFeature({ flag: 'csvImport' }))
        router
          .post('settings/import/confirm', [CsvImportController, 'confirm'])
          .as('settings.import.confirm')
          .use(middleware.requireFeature({ flag: 'csvImport' }))
        router
          .post('settings/import/cancel', [CsvImportController, 'cancel'])
          .as('settings.import.cancel')
        // Catalogue de tags (#1157), derrière le flag `tags` : 404 en lecture,
        // flash + retour en écriture tant que le flag est coupé.
        router
          .group(() => {
            router.get('settings/tags', [TagsController, 'index']).as('settings.tags')
            router.post('settings/tags', [TagsController, 'store']).as('settings.tags.store')
            router
              .put('settings/tags/:id', [TagsController, 'update'])
              .where('id', router.matchers.number())
              .as('settings.tags.update')
            router
              .delete('settings/tags/:id', [TagsController, 'destroy'])
              .where('id', router.matchers.number())
              .as('settings.tags.destroy')
          })
          .use(middleware.requireFeature({ flag: 'tags' }))
        // Modèle `.xlsx` d'un type d'import (#872).
        router
          .get('settings/import/template/:type', [CsvImportTemplatesController, 'show'])
          .where('type', { match: new RegExp(`^(${CSV_IMPORT_TYPES.join('|')})$`) })
          .as('settings.import.template')
      })
      .use(middleware.staffSettings())
  })
  .use(middleware.auth())
