import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'
import { IMPERSONATION_RESTRICTED_PATHS } from '#shared/constants/impersonation'

/**
 * Garde de `IMPERSONATION_RESTRICTED_PATHS` (#1141).
 *
 * Pendant une impersonation en lecture seule, toute méthode d'écriture est
 * refusée, mais une **lecture** peut écrire au nom du compte (ligne
 * `audit_logs` d'un export, job en file, appel Stripe, lien d'e-mail). Ces
 * `GET` sont refusés par chemin, dans une liste tenue à la main : une route
 * renommée en sortirait sans bruit, une nouvelle route n'y entrerait pas.
 *
 * Cette garde lit la table de routage :
 * - chaque route de `RESTRICTED_ROUTES` doit exister et être refusée ;
 * - chaque route de `REVIEWED_READ_ONLY_ROUTES` doit exister et rester ouverte ;
 * - toute autre route `GET` dont le chemin a l'allure d'un export, d'un
 *   téléchargement ou d'un lien d'e-mail doit être rangée dans l'une des deux.
 */

/** Lectures qui écrivent ou font sortir les données en masse : refusées. */
const RESTRICTED_ROUTES: Record<string, string> = {
  'settings.account.export': 'ligne `audit_logs` account.export',
  'invoices.export': 'audit export.run, ou job GenerateExport au-delà du seuil',
  'invoices.export.fec': 'audit export.run, ou job GenerateExport',
  'reservations.export': 'audit export.run, ou job GenerateExport',
  'clients.exportCsv': 'audit client.export_bulk et export.run',
  'clients.export': 'export RGPD des données d’un client',
  'reports.export': 'export en masse des rapports',
  'maintenance.history.csv': 'audit export.run, ou job GenerateExport',
  'exports.download': 'téléchargement d’un export généré',
  'settings.billing.onlinePayments.refresh': 'appel Stripe : crée le compte Connect',
  'settings.billing.onlinePayments.return': 'appel Stripe : met à jour le compte Connect',
  'email_verification.confirm': 'marque l’adresse vérifiée',
  'invitations.show': 'range un jeton d’invitation en session',
}

/** Passées en revue : lecture pure, laissées ouvertes à l'admin qui consulte. */
const REVIEWED_READ_ONLY_ROUTES: Record<string, string> = {
  'boats.export.maintenance': 'CSV d’un bateau, sans audit',
  'boats.export.maintenanceTasks': 'CSV d’un bateau, sans audit',
  'boats.export.fuelLogs': 'CSV d’un bateau, sans audit',
  'boats.export.navigationLogs': 'CSV d’un bateau, sans audit',
  'boats.export.budget': 'CSV d’un bateau, sans audit',
  'spareParts.cart.export': 'CSV de la liste de pièces, sans écriture',
  'boats.maintenanceLog.download': 'PDF généré sans être enregistré',
  'boats.navigationLogs.crewRole.download': 'PDF généré sans être enregistré',
  'boats.reservations.inspections.pdf': 'PDF archivé, ou généré sans être enregistré',
  'boats.reservations.crew.pdf': 'PDF généré sans être enregistré',
  'boats.reservations.contract.pdf': 'PDF généré sans être enregistré',
  'maintenance.history.pdf': 'PDF généré sans être enregistré',
  'invoices.pdf': 'PDF de la facture, sans écriture',
  'boat_engine_parts.download_media': 'téléchargement d’un média existant',
  'boat_media.download_media': 'téléchargement d’un média existant',
  'boat_media.download_engine_media': 'téléchargement d’un média existant',
  'clients.media.download': 'téléchargement d’un média existant',
  'settings.exports': 'liste des exports, sans écriture',
  'sso.callback': 'réservé aux invités : un compte substitué est redirigé',
  'notifications.unsubscribe': 'page de confirmation ; le désabonnement est un POST',
  'reports.digest.unsubscribe': 'page de confirmation ; le désabonnement est un POST',
  'pdf_previews.index': 'outil de développement, hors production',
  'pdf_previews.show': 'outil de développement, hors production',
}

/** Allure d'une lecture à effet de bord : export, fichier, lien d'e-mail, retour d'un tiers. */
const SUSPICIOUS_PATH =
  /export|\.csv|\.xlsx|\/fec|download|pdf|online-payments|confirm|accept|callback|unsubscribe|refresh|return/

interface GetRoute {
  name: string
  pattern: string
}

function getRoutes(): GetRoute[] {
  router.commit()
  return Object.values(router.toJSON())
    .flat()
    .filter((route) => route.methods.includes('GET'))
    .map((route) => ({ name: route.name ?? '', pattern: String(route.pattern) }))
}

/** Un chemin concret pour le motif : chaque paramètre devient `1`. */
function samplePath(pattern: string): string {
  return pattern.replace(/:[^/.]+/g, '1')
}

function isRestricted(pattern: string): boolean {
  const path = samplePath(pattern)
  return IMPERSONATION_RESTRICTED_PATHS.some((restricted) => restricted.test(path))
}

test.group('Hygiène — lectures refusées pendant une impersonation (#1141)', () => {
  test('chaque lecture à effet de bord existe et est refusée', ({ assert }) => {
    const routes = new Map(getRoutes().map((route) => [route.name, route.pattern]))

    for (const [name, reason] of Object.entries(RESTRICTED_ROUTES)) {
      const pattern = routes.get(name)
      assert.isDefined(pattern, `route ${name} introuvable (renommée ?) — ${reason}`)
      assert.isTrue(
        isRestricted(pattern!),
        `${name} (${pattern}) n'est plus couverte par IMPERSONATION_RESTRICTED_PATHS — ${reason}`
      )
    }
  })

  test('chaque lecture passée en revue existe et reste ouverte', ({ assert }) => {
    const routes = new Map(getRoutes().map((route) => [route.name, route.pattern]))

    for (const name of Object.keys(REVIEWED_READ_ONLY_ROUTES)) {
      const pattern = routes.get(name)
      assert.isDefined(pattern, `route ${name} introuvable : la retirer de la liste`)
      assert.isFalse(isRestricted(pattern!), `${name} (${pattern}) est refusée sans raison`)
    }
  })

  test('toute lecture qui ressemble à un export ou à un lien d’e-mail est classée', ({
    assert,
  }) => {
    const reviewed = new Set([
      ...Object.keys(RESTRICTED_ROUTES),
      ...Object.keys(REVIEWED_READ_ONLY_ROUTES),
    ])
    const unclassified = getRoutes()
      .filter((route) => SUSPICIOUS_PATH.test(route.pattern) && !reviewed.has(route.name))
      .map((route) => `${route.pattern} (${route.name || 'sans nom'})`)

    assert.deepEqual(
      unclassified,
      [],
      'Nouvelle route GET à classer pour l’impersonation en lecture seule : si sa visite écrit ' +
        '(audit, job, appel externe, session) ou exporte en masse, l’ajouter à ' +
        'IMPERSONATION_RESTRICTED_PATHS et à RESTRICTED_ROUTES ; sinon à REVIEWED_READ_ONLY_ROUTES.'
    )
  })
})
