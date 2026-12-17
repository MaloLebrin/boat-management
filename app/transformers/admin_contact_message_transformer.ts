import type ContactMessage from '#models/contact_message'
import type { AdminContactMessageDetail } from '#shared/types/admin'

/**
 * Fiche `/admin/contact-messages/:id` (#1125). Liste blanche de champs :
 * l'adresse IP n'en fait pas partie.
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
    createdAt: message.createdAt.toISO() ?? '',
  }
}
