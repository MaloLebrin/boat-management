import type { I18n } from '@adonisjs/i18n'
import env from '#start/env'
import { joinLocales } from '#services/email/bilingual_copy'
import type { NotificationEmailFooter } from '#shared/types/email'

/**
 * Pied des e-mails récurrents (#888, #1317) : lien vers les réglages et
 * désinscription en un clic. Dans la langue donnée ; sans elle, l'e-mail est
 * bilingue et ses libellés aussi.
 */
export function emailFooter(
  i18n: I18n | null,
  unsubscribeUrl: string | null,
  unsubscribeKey = 'notifications.email.unsubscribe'
): NotificationEmailFooter {
  const label = (key: string) => (i18n ? i18n.t(key) : joinLocales((locale) => locale.t(key)))
  const manageUrl = `${env.get('APP_URL')}/settings/notifications`
  const manageLabel = label('notifications.email.manage')
  const unsubscribeLabel = label(unsubscribeKey)
  const text = [
    `${manageLabel}\n${manageUrl}`,
    unsubscribeUrl && `${unsubscribeLabel}\n${unsubscribeUrl}`,
  ]
    .filter(Boolean)
    .join('\n')
  return { text, view: { manageUrl, manageLabel, unsubscribeUrl, unsubscribeLabel } }
}

/** Pied d'un rappel (#1317), bilingue sauf langue donnée. */
export function reminderFooter(
  unsubscribeUrl: string,
  i18n: I18n | null = null
): NotificationEmailFooter {
  return emailFooter(i18n, unsubscribeUrl, 'notifications.email.unsubscribeReminders')
}
