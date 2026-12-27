import edge from 'edge.js'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { bilingualCopy } from '#services/email/bilingual_copy'
import { APP_NAME } from '#shared/constants/brand'
import { toAppLocale } from '#shared/helpers/locale_path'
import { formatDateLong } from '#shared/helpers/date_format'
import type {
  FreePeriodEndingEmailParams,
  ModuleDeactivatedEmailParams,
  PlanDowngradeEmailParams,
  QuotaWarningEmailParams,
  RenderedEmail,
} from '#shared/types/email'

/**
 * Gabarits des e-mails d'abonnement (#1067) : seuils de stockage et de tokens
 * IA, changement de plan, module retiré. Rendu seul — la mise en file passe
 * par `EmailQueueService`.
 *
 * L'abonnement lie l'organisation à FleetAi : ces e-mails gardent la marque
 * FleetAi, même en marque blanche (#1285).
 */

const billingUrl = () => `${env.get('APP_URL')}/settings/billing`

/** Textes d'un seuil de quota : `near` avant la limite, `reached` une fois atteinte. */
function quotaCopy(key: 'storageQuota' | 'aiTokenQuota', params: QuotaWarningEmailParams) {
  return bilingualCopy(`${key}.${params.percent >= 100 ? 'reached' : 'near'}`, {
    name: params.name ?? params.to,
    ctaUrl: billingUrl(),
    signature: APP_NAME,
    values: () => ({ orgName: params.orgName, percent: String(params.percent) }),
  })
}

export async function renderStorageQuotaWarning(
  params: QuotaWarningEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = quotaCopy('storageQuota', params)
  const html = await edge.render('emails/storage_quota_warning', view)

  const correlationId = `storage-quota-warning:${params.correlationSuffix}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderAiTokenQuotaWarning(
  params: QuotaWarningEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = quotaCopy('aiTokenQuota', params)
  const html = await edge.render('emails/ai_token_quota_warning', view)

  const correlationId = `ai-token-quota-warning:${params.correlationSuffix}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderPlanDowngrade(
  params: PlanDowngradeEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('planDowngrade', {
    name: params.name ?? params.to,
    ctaUrl: billingUrl(),
    signature: APP_NAME,
    values: (i18n) => ({
      orgName: params.orgName,
      fromPlan: i18n.t(`settings.billing.planName.${params.fromPlan}`),
      toPlan: i18n.t(`settings.billing.planName.${params.toPlan}`),
    }),
  })
  const html = await edge.render('emails/plan_downgrade', view)

  const yearMonth = DateTime.now().toFormat('yyyy-MM')
  const correlationId = `plan-downgrade:${params.orgId}:${params.fromPlan}:${params.toPlan}:${yearMonth}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderModuleDeactivated(
  params: ModuleDeactivatedEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('moduleDeactivated', {
    name: params.name ?? params.to,
    ctaUrl: billingUrl(),
    signature: APP_NAME,
    values: (i18n) => ({
      orgName: params.orgName,
      moduleName: i18n.t(`notifications.messages.module.names.${params.module}`),
    }),
  })
  const html = await edge.render('emails/module_deactivated', view)

  const yearMonth = DateTime.now().toFormat('yyyy-MM')
  const correlationId = `module-deactivated:${params.orgId}:${params.module}:${yearMonth}`
  return { to: params.to, subject, text, html, correlationId }
}

/**
 * Rappel J-7 de la fin d'une période offerte sans moyen de paiement (#1144),
 * dans la langue du destinataire. Une clé par abonnement **et** par fin de
 * période : la file ne déduplique que le même rappel, pas la période suivante.
 */
export async function renderFreePeriodEnding(
  params: FreePeriodEndingEmailParams
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const displayName = params.name ?? params.to
  const date = formatDateLong(params.endsAt, i18n.locale)
  const values = { name: displayName, orgName: params.orgName, date }
  const copy = {
    greeting: i18n.t('notifications.email.freePeriodEnding.greeting', values),
    intro: i18n.t('notifications.email.freePeriodEnding.intro', values),
    consequence: i18n.t('notifications.email.freePeriodEnding.consequence', values),
    cta: i18n.t('notifications.email.freePeriodEnding.cta'),
  }
  const url = billingUrl()

  const html = await edge.render('emails/free_period_ending', {
    ...copy,
    lang: i18n.locale,
    billingUrl: url,
  })

  return {
    to: params.to,
    subject: i18n.t('notifications.email.freePeriodEnding.subject', values),
    text: [copy.greeting, copy.intro, copy.consequence, url].join('\n\n'),
    html,
    correlationId: `free-period-ending:${params.subscriptionId}:${params.endsAt}:${params.to}`,
  }
}
