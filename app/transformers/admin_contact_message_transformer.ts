import type ContactMessage from '#models/contact_message'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AdminContactMessageDetail } from '#shared/types/admin'
import i18nManager from '@adonisjs/i18n/services/main'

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
    replySubject: replySubject(message),
    createdAt: message.createdAt.toISO() ?? '',
  }
}

/**
 * Objet de la réponse, dans la langue du formulaire de l'expéditeur et non
 * dans celle de l'admin : un expéditeur anglophone reçoit « Re: Demo — FleetAi ».
 * Une locale hors de l'app (donnée ancienne) retombe sur la locale par défaut.
 */
function replySubject(message: ContactMessage): string {
  const i18n = i18nManager.locale(toAppLocale(message.locale))
  return i18n.t('admin.contactMessages.show.replySubject', {
    subject: i18n.t(`admin.contactMessages.subjects.${message.subject}`),
  })
}
