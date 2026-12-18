import type { AdminContactMessageAction } from '../types/admin.js'
import type { ContactMessageStatus } from '../types/contact.js'

/**
 * Traitement d'un message de contact au back-office plateforme (#1136).
 * Partagé : le serveur applique `contactMessageActionTarget`, la fiche ne
 * propose que les actions qui changent quelque chose.
 */

const ACTION_TARGETS: Record<AdminContactMessageAction, ContactMessageStatus> = {
  handle: 'handled',
  reopen: 'new',
  archive: 'archived',
}

/** Statut auquel mène une action. */
export function contactMessageActionTarget(
  action: AdminContactMessageAction
): ContactMessageStatus {
  return ACTION_TARGETS[action]
}

/** Actions proposées pour un statut : toutes, sauf celle qui y mène déjà. */
export function availableContactMessageActions(
  status: ContactMessageStatus
): AdminContactMessageAction[] {
  return (Object.keys(ACTION_TARGETS) as AdminContactMessageAction[]).filter(
    (action) => ACTION_TARGETS[action] !== status
  )
}

/**
 * Lien `mailto:` de réponse, adresse et objet pré-remplis : la réponse part du
 * client mail de l'admin, jamais de l'app. L'adresse est encodée pour qu'un
 * `?` ou un `&` saisi dans le formulaire public n'ajoute pas de paramètre ;
 * l'`@` reste en clair, que certains clients mail ne décodent pas.
 */
export function contactReplyMailto(email: string, subject: string): string {
  const address = encodeURIComponent(email).replaceAll('%40', '@')
  return `mailto:${address}?subject=${encodeURIComponent(subject)}`
}
