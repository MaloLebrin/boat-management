import edge from 'edge.js'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { APP_NAME } from '#shared/constants/brand'
import { fleetSectionText } from '#shared/helpers/fleet_digest'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { LifecycleEmailParams, RenderedEmail } from '#shared/types/email'

/**
 * Conseils et relances (#1318), dans la langue du destinataire. Un seul gabarit
 * pour toutes les étapes : seuls les textes, le bouton et les sections de
 * flotte changent. Rendu seul — la mise en file passe par `EmailQueueService`.
 */
export async function renderLifecycle(params: LifecycleEmailParams): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const appUrl = env.get('APP_URL')
  const values = {
    ...params.values,
    orgName: params.orgName,
    appName: params.branding?.appName ?? APP_NAME,
    hasItems: params.sections.length > 0 ? 'yes' : 'no',
  }
  const t = (key: string) => i18n.t(`emails.lifecycle.${key}`, values)

  const view = {
    branding: params.branding,
    lang: i18n.locale,
    greeting: i18n.t('emails.layout.greeting', { name: params.name ?? params.to }),
    title: t(`${params.message}.title`),
    paragraphs: t(`${params.message}.body`).split('\n\n'),
    sections: params.sections,
    ctaUrl: `${appUrl}${params.ctaPath}`,
    ctaLabel: t(`${params.message}.cta`),
    reason: t('footer.reason'),
    manageUrl: `${appUrl}/settings/notifications`,
    manageLabel: t('footer.manage'),
    unsubscribeUrl: params.unsubscribeUrl,
    unsubscribeLabel: t('footer.unsubscribe'),
  }

  const text = [
    view.greeting,
    view.title,
    ...view.paragraphs,
    ...params.sections.map(fleetSectionText),
    `${view.ctaLabel}\n${view.ctaUrl}`,
    `${view.reason}\n${view.manageLabel}\n${view.manageUrl}\n${view.unsubscribeLabel}\n${view.unsubscribeUrl}`,
  ].join('\n\n')

  return {
    to: params.to,
    subject: t(`${params.message}.subject`),
    text,
    html: await edge.render('emails/lifecycle', view),
    correlationId: params.dedupKey,
    listUnsubscribeUrl: params.unsubscribeUrl,
  }
}
