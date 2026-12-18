import type { AdminContactMessageAction, PlatformAdminActionType } from '../types/admin.js'
import type { ContactMessageStatus } from '../types/contact.js'

/**
 * Traitement d'un message de contact au back-office plateforme (#1136).
 * Partagé : le serveur applique `contactMessageActionEffect`, la fiche ne
 * propose que les actions qui changent quelque chose.
 */

/** Effet d'une action : le statut visé et l'entrée du journal des actions admin. */
export interface ContactMessageActionEffect {
  status: ContactMessageStatus
  journal: PlatformAdminActionType
}

const ACTION_EFFECTS: Record<AdminContactMessageAction, ContactMessageActionEffect> = {
  handle: { status: 'handled', journal: 'contactMessageHandled' },
  reopen: { status: 'new', journal: 'contactMessageReopened' },
  archive: { status: 'archived', journal: 'contactMessageArchived' },
}

/** Statut visé et entrée du journal d'une action. */
export function contactMessageActionEffect(
  action: AdminContactMessageAction
): ContactMessageActionEffect {
  return ACTION_EFFECTS[action]
}

/** Actions proposées pour un statut : toutes, sauf celle qui y mène déjà. */
export function availableContactMessageActions(
  status: ContactMessageStatus
): AdminContactMessageAction[] {
  return (Object.keys(ACTION_EFFECTS) as AdminContactMessageAction[]).filter(
    (action) => ACTION_EFFECTS[action].status !== status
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
