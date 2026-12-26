import edge from 'edge.js'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { APP_NAME } from '#shared/constants/brand'
import { toAppLocale } from '#shared/helpers/locale_path'
import type {
  EmailTableCell,
  NotificationDigestEmailParams,
  NotificationEmailFooter,
  NotificationEmailParams,
  RenderedEmail,
} from '#shared/types/email'

/**
 * Gabarits des notifications livrées par e-mail (#888, #1067) : une
 * notification seule ou le résumé quotidien. Rendu seul — la mise en file
 * passe par `EmailQueueService`.
 */

function notificationFooter(
  i18n: ReturnType<typeof i18nManager.locale>,
  unsubscribeUrl: string | null
): NotificationEmailFooter {
  const manageUrl = `${env.get('APP_URL')}/settings/notifications`
  const manageLabel = i18n.t('notifications.email.manage')
  const unsubscribeLabel = i18n.t('notifications.email.unsubscribe')
  const text = [
    `${manageLabel}\n${manageUrl}`,
    unsubscribeUrl && `${unsubscribeLabel}\n${unsubscribeUrl}`,
  ]
    .filter(Boolean)
    .join('\n')
  return { text, view: { manageUrl, manageLabel, unsubscribeUrl, unsubscribeLabel } }
}

/**
 * Notification livrée par e-mail (#888), dans la langue du destinataire.
 * `actionUrl` est un chemin interne (validé à la création), rendu absolu ici.
 * Le pied porte le lien vers les réglages et la désinscription de la famille.
 */
export async function renderNotification(params: NotificationEmailParams): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const appUrl = env.get('APP_URL')
  const greeting = i18n.t('notifications.email.greeting', { name: params.name ?? params.to })
  const ctaUrl = params.actionUrl ? `${appUrl}${params.actionUrl}` : null
  const footer = notificationFooter(i18n, params.unsubscribeUrl)
  const text = [greeting, params.title, params.body, ctaUrl, footer.text]
    .filter((part): part is string => Boolean(part))
    .join('\n\n')

  const html = await edge.render('emails/notification', {
    lang: i18n.locale,
    greeting,
    title: params.title,
    body: params.body,
    ctaUrl,
    ctaLabel: i18n.t('notifications.email.cta', { appName: params.branding?.appName ?? APP_NAME }),
    ...footer.view,
    branding: params.branding,
  })

  return {
    to: params.to,
    subject: params.title,
    text,
    html,
    correlationId: `notification:${params.notificationId}`,
  }
}

/** Résumé quotidien des notifications mises en attente (#888). */
export async function renderNotificationDigest(
  params: NotificationDigestEmailParams
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const appUrl = env.get('APP_URL')
  const count = String(params.entries.length)
  const subject = i18n.t('notifications.email.digestSubject', {
    count,
    appName: params.branding?.appName ?? APP_NAME,
  })
  const greeting = i18n.t('notifications.email.greeting', { name: params.name ?? params.to })
  const heading = i18n.t('notifications.email.digestHeading', { count })
  const entries = params.entries.map((entry) => ({
    title: entry.title,
    body: entry.body,
    url: entry.actionUrl ? `${appUrl}${entry.actionUrl}` : null,
  }))
  const footer = notificationFooter(i18n, null)
  const text = [
    greeting,
    heading,
    ...entries.map((entry) =>
      [`- ${entry.title}`, entry.body, entry.url].filter(Boolean).join('\n  ')
    ),
    footer.text,
  ].join('\n\n')

  const html = await edge.render('emails/notification_digest', {
    lang: i18n.locale,
    greeting,
    heading,
    entries,
    rows: entries.map((entry): EmailTableCell[] => [
      { text: entry.title, detail: entry.body, href: entry.url, strong: true },
    ]),
    ...footer.view,
    branding: params.branding,
  })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `notification-digest:${params.userId}:${params.date}`,
  }
}
