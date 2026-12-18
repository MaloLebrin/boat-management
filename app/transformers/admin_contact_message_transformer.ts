import type ContactMessage from '#models/contact_message'
import type { AdminContactMessageDetail } from '#shared/types/admin'

/**
 * Fiche `/admin/contact-messages/:id` (#1125). Liste blanche de champs :
 * l'adresse IP n'en fait pas partie. `handler` doit être préchargé (#1136).
 */
export function toAdminContactMessageDetail(message: ContactMessage): AdminContactMessageDetail {
  return {
    id: message.id,
    subject: message.subject,
    firstName: message.firstName,
    lastName: message.lastName,
    email: message.email,
    organization: message.organization,
    fleetSize: message.fleetSize,
    message: message.message,
    locale: message.locale,
    status: message.status,
    handledAt: message.handledAt?.toISO() ?? null,
    // `null` aussi quand le compte de l'admin a été supprimé (`ON DELETE SET NULL`).
    handledByEmail: message.handler?.email ?? null,
    createdAt: message.createdAt.toISO() ?? '',
  }
}
