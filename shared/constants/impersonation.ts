/**
 * Impersonation en lecture seule d'un compte par un admin plateforme (#1141).
 * Voir `docs/domain/auth-acl.md`, section « Impersonation ».
 */

/** Durée maximale d'une impersonation : passé ce délai, retour à la session admin. */
export const IMPERSONATION_DURATION_MINUTES = 30

/**
 * Clé de la session **de l'admin** qui porte l'impersonation en cours. La
 * session reste celle de l'admin (estampille, registre des appareils,
 * remember-me) : l'utilisateur visé n'est substitué qu'en mémoire, le temps
 * d'une requête, par `ImpersonationMiddleware`.
 */
export const IMPERSONATION_SESSION_KEY = 'platformImpersonation'

/** Sortie de l'impersonation : seule écriture admise pendant celle-ci, avec la déconnexion. */
export const ADMIN_IMPERSONATION_PATH = '/admin/impersonation'

/**
 * Lectures (`GET`) refusées pendant une impersonation, **par nom de route** :
 * leur simple visite écrit au nom du compte (ligne `audit_logs` d'un export,
 * job d'export, appel Stripe, vérification d'adresse, jeton d'invitation en
 * session) ou fait sortir les données en masse. Le refus renvoie au tableau
 * de bord avec un message.
 *
 * On compare la route **résolue** par le routeur, jamais l'URL : celui-ci
 * accepte des variantes d'écriture (slash final…) qu'un motif de chemin
 * laisserait passer.
 *
 * Les écrans qui montrent un secret restent ouverts mais le masquent (secret
 * TOTP en cours d'enrôlement, jeton Signal K, flux iCal, lien de paiement) ;
 * les clés IA BYOK, codes de secours et jetons d'API ne sont jamais servis.
 */
export const IMPERSONATION_RESTRICTED_ROUTES: readonly string[] = [
  // Exports : ligne d'audit, job en file, données en masse.
  'settings.account.export',
  'invoices.export',
  'invoices.export.fec',
  'reservations.export',
  'clients.exportCsv',
  'clients.export',
  'reports.export',
  'maintenance.history.csv',
  'exports.download',
  // Export du back-office, consigné au journal des actions admin (#1335).
  'admin.simulatorLeads.export',
  // Paiements en ligne : appels Stripe qui créent ou mettent à jour le compte Connect.
  'settings.billing.onlinePayments.refresh',
  'settings.billing.onlinePayments.return',
  // Liens d'e-mail : vérification d'adresse, invitation.
  'email_verification.confirm',
  'invitations.show',
]

/**
 * Remplace le jeton d'une URL secrète (flux iCal, lien de paiement) pendant une
 * impersonation : l'écran garde sa forme, le jeton ne part pas au navigateur.
 */
export const IMPERSONATION_MASKED_TOKEN = '••••••••'
