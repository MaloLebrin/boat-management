import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import { isSharedCatalogKind } from '#shared/constants/admin_catalog'
import { ADMIN_CATALOG_KINDS } from '#shared/types/admin_catalog'
import router from '@adonisjs/core/services/router'

const oneOf = (values: readonly string[]) => new RegExp(`^(?:${values.join('|')})$`)
const SHARED_CATALOG = oneOf(ADMIN_CATALOG_KINDS.filter(isSharedCatalogKind))

/**
 * Back-office plateforme (#1104). `platformAdmin` répond 404 à tout autre
 * visiteur, anonyme compris : il n'est donc **pas** précédé de `auth()`, dont
 * la redirection vers `/login` trahirait l'existence de `/admin`.
 */
router
  .group(() => {
    router.get('/', [controllers.AdminDashboard, 'index']).as('admin.dashboard')
    router
      .get('organizations', [controllers.AdminOrganizations, 'index'])
      .as('admin.organizations.index')
    // Création d'une organisation et invitation de son responsable (#1152).
    router
      .get('organizations/create', [controllers.AdminOrganizations, 'create'])
      .as('admin.organizations.create')
    router
      .post('organizations', [controllers.AdminOrganizations, 'store'])
      .as('admin.organizations.store')
    router
      .post('organizations/:id/owner-invitation', [controllers.AdminOrganizations, 'inviteOwner'])
      .where('id', /^\d+$/)
      .as('admin.organizations.ownerInvitation.store')
    router
      .get('organizations/:id', [controllers.AdminOrganizations, 'show'])
      .where('id', /^\d+$/)
      .as('admin.organizations.show')
    // Gestion d'une organisation (#1140).
    router
      .post('organizations/:id/ownership', [controllers.AdminOrganizations, 'transferOwnership'])
      .where('id', /^\d+$/)
      .as('admin.organizations.ownership.transfer')
    router
      .put('organizations/:id/ai-quota-override', [
        controllers.AdminOrganizations,
        'setAiQuotaOverride',
      ])
      .where('id', /^\d+$/)
      .as('admin.organizations.aiQuotaOverride.update')
    router
      .delete('organizations/:id/ai-quota-override', [
        controllers.AdminOrganizations,
        'removeAiQuotaOverride',
      ])
      .where('id', /^\d+$/)
      .as('admin.organizations.aiQuotaOverride.destroy')
    // Abonnement d'une organisation : offre, plan, mois et modules offerts.
    router
      .post('organizations/:id/subscription', [controllers.AdminOrganizationSubscriptions, 'offer'])
      .where('id', /^\d+$/)
      .as('admin.organizations.subscription.offer')
    router
      .put('organizations/:id/subscription/plan', [
        controllers.AdminOrganizationSubscriptions,
        'changePlan',
      ])
      .where('id', /^\d+$/)
      .as('admin.organizations.subscription.plan')
    router
      .post('organizations/:id/subscription/free-period', [
        controllers.AdminOrganizationSubscriptions,
        'grantFreePeriod',
      ])
      .where('id', /^\d+$/)
      .as('admin.organizations.subscription.freePeriod')
    router
      .put('organizations/:id/granted-module', [
        controllers.AdminOrganizationSubscriptions,
        'setGrantedModule',
      ])
      .where('id', /^\d+$/)
      .as('admin.organizations.grantedModule.update')
    router.get('users', [controllers.AdminUsers, 'index']).as('admin.users.index')
    router
      .get('users/:id', [controllers.AdminUsers, 'show'])
      .where('id', /^\d+$/)
      .as('admin.users.show')
    // Actions de support sur un compte (#1135).
    router
      .post('users/:id/revoke-access', [controllers.AdminUsers, 'revokeAccess'])
      .where('id', /^\d+$/)
      .as('admin.users.revokeAccess')
    router
      .post('users/:id/verification-email', [controllers.AdminUsers, 'sendVerificationEmail'])
      .where('id', /^\d+$/)
      .as('admin.users.verificationEmail')
    router
      .post('users/:id/password-reset', [controllers.AdminUsers, 'sendPasswordReset'])
      .where('id', /^\d+$/)
      .as('admin.users.passwordReset')
    router
      .post('users/:id/suspension', [controllers.AdminUsers, 'suspend'])
      .where('id', /^\d+$/)
      .as('admin.users.suspend')
    router
      .delete('users/:id/suspension', [controllers.AdminUsers, 'unsuspend'])
      .where('id', /^\d+$/)
      .as('admin.users.unsuspend')
    // Suppression d'un compte (#1139) : demande (rétractation puis
    // anonymisation par `PurgeDeletedAccounts`) et annulation.
    router
      .post('users/:id/deletion', [controllers.AdminUsers, 'requestDeletion'])
      .where('id', /^\d+$/)
      .as('admin.users.deletion.store')
    router
      .delete('users/:id/deletion', [controllers.AdminUsers, 'cancelDeletion'])
      .where('id', /^\d+$/)
      .as('admin.users.deletion.destroy')
    // Impersonation en lecture seule (#1141). La sortie est la seule écriture
    // admise pendant l'impersonation (`ImpersonationMiddleware`).
    router
      .post('users/:id/impersonation', [controllers.AdminImpersonations, 'store'])
      .where('id', /^\d+$/)
      .as('admin.impersonation.store')
    router
      .delete('impersonation', [controllers.AdminImpersonations, 'destroy'])
      .as('admin.impersonation.destroy')
    router
      .get('contact-messages', [controllers.AdminContactMessages, 'index'])
      .as('admin.contactMessages.index')
    router
      .get('contact-messages/:id', [controllers.AdminContactMessages, 'show'])
      .where('id', router.matchers.uuid())
      .as('admin.contactMessages.show')
    router
      .patch('contact-messages/:id/status', [controllers.AdminContactMessages, 'updateStatus'])
      .where('id', router.matchers.uuid())
      .as('admin.contactMessages.status.update')
    // Leads du simulateur, en lecture seule, et leur export CSV (#1335).
    router
      .get('simulator-leads', [controllers.AdminSimulatorLeads, 'index'])
      .as('admin.simulatorLeads.index')
    router
      .get('simulator-leads/export', [controllers.AdminSimulatorLeads, 'export'])
      .as('admin.simulatorLeads.export')
    // Référentiels partagés (#1362). Les ports appartiennent aux organisations :
    // ils se consultent, sans route d'écriture.
    router
      .get('catalogs/:kind?', [controllers.AdminCatalogs, 'index'])
      .where('kind', oneOf(ADMIN_CATALOG_KINDS))
      .as('admin.catalogs.index')
    router
      .get('catalogs/:kind/create', [controllers.AdminCatalogs, 'create'])
      .where('kind', SHARED_CATALOG)
      .as('admin.catalogs.create')
    router
      .post('catalogs/:kind', [controllers.AdminCatalogs, 'store'])
      .where('kind', SHARED_CATALOG)
      .as('admin.catalogs.store')
    router
      .get('catalogs/:kind/:id/edit', [controllers.AdminCatalogs, 'edit'])
      .where('kind', SHARED_CATALOG)
      .where('id', /^\d+$/)
      .as('admin.catalogs.edit')
    router
      .put('catalogs/:kind/:id', [controllers.AdminCatalogs, 'update'])
      .where('kind', SHARED_CATALOG)
      .where('id', /^\d+$/)
      .as('admin.catalogs.update')
    // Annonces plateforme : bandeau de l'app connectée (#1364).
    router
      .get('announcements', [controllers.AdminAnnouncements, 'index'])
      .as('admin.announcements.index')
    router
      .get('announcements/create', [controllers.AdminAnnouncements, 'create'])
      .as('admin.announcements.create')
    router
      .post('announcements', [controllers.AdminAnnouncements, 'store'])
      .as('admin.announcements.store')
    router
      .get('announcements/:id/edit', [controllers.AdminAnnouncements, 'edit'])
      .where('id', /^\d+$/)
      .as('admin.announcements.edit')
    router
      .put('announcements/:id', [controllers.AdminAnnouncements, 'update'])
      .where('id', /^\d+$/)
      .as('admin.announcements.update')
    router
      .delete('announcements/:id', [controllers.AdminAnnouncements, 'destroy'])
      .where('id', /^\d+$/)
      .as('admin.announcements.destroy')
    router.get('ai-usage', [controllers.AdminAiUsage, 'index']).as('admin.aiUsage.index')
    router.get('jobs', [controllers.AdminJobs, 'index']).as('admin.jobs.index')
    // Imports CSV et exports en arrière-plan, et leur relance (#1365).
    router
      .get('data-transfers', [controllers.AdminDataTransfers, 'index'])
      .as('admin.dataTransfers.index')
    router
      .post('data-transfers/imports/:id/retry', [controllers.AdminDataTransfers, 'retryImport'])
      .where('id', /^\d+$/)
      .as('admin.dataTransfers.imports.retry')
    router
      .post('data-transfers/exports/:id/retry', [controllers.AdminDataTransfers, 'retryExport'])
      .where('id', /^\d+$/)
      .as('admin.dataTransfers.exports.retry')
    // Abonnements, en lecture seule (#1155).
    router
      .get('subscriptions', [controllers.AdminSubscriptions, 'index'])
      .as('admin.subscriptions.index')
    router.get('actions', [controllers.AdminActions, 'index']).as('admin.actions.index')
    router
      .get('feature-flags', [controllers.AdminFeatureFlags, 'index'])
      .as('admin.featureFlags.index')
    router
      .get('feature-flags/:flag', [controllers.AdminFeatureFlags, 'show'])
      .as('admin.featureFlags.show')
    router
      .put('feature-flags/:flag', [controllers.AdminFeatureFlags, 'update'])
      .as('admin.featureFlags.update')
    router
      .put('feature-flags/:flag/overrides', [controllers.AdminFeatureFlags, 'storeOverride'])
      .as('admin.featureFlags.overrides.store')
    router
      .delete('feature-flags/:flag/overrides/:organizationId', [
        controllers.AdminFeatureFlags,
        'destroyOverride',
      ])
      .where('organizationId', /^\d+$/)
      .as('admin.featureFlags.overrides.destroy')
  })
  .prefix('admin')
  .use(middleware.platformAdmin())
