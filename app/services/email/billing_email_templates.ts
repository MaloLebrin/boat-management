import edge from 'edge.js'
import { DateTime } from 'luxon'
import env from '#start/env'
import type {
  ModuleDeactivatedEmailParams,
  PlanDowngradeEmailParams,
  QuotaWarningEmailParams,
  RenderedEmail,
} from '#shared/types/email'

/**
 * Gabarits des e-mails d'abonnement (#1067) : seuils de stockage et de tokens
 * IA, changement de plan, module retiré. Rendu seul — la mise en file passe
 * par `EmailQueueService`.
 */

export async function renderStorageQuotaWarning(
  params: QuotaWarningEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject =
    params.percent >= 100
      ? 'Limite de stockage atteinte — FleetAi / Storage limit reached — FleetAi'
      : `Stockage a ${params.percent}% — FleetAi / Storage at ${params.percent}% — FleetAi`

  const text =
    params.percent >= 100
      ? `Bonjour ${displayName},\n\nVotre organisation ${params.orgName} a atteint sa limite de stockage. Vous ne pouvez plus ajouter de fichiers.\n\nHello ${displayName},\n\nYour organisation ${params.orgName} has reached its storage limit. You cannot upload new files.\n\n${env.get('APP_URL')}/settings/billing`
      : `Bonjour ${displayName},\n\nVotre organisation ${params.orgName} a atteint ${params.percent}% de sa limite de stockage.\n\nHello ${displayName},\n\nYour organisation ${params.orgName} has reached ${params.percent}% of its storage limit.\n\n${env.get('APP_URL')}/settings/billing`

  const html = await edge.render('emails/storage_quota_warning', {
    displayName,
    percent: params.percent,
    orgName: params.orgName,
    appUrl: env.get('APP_URL'),
    branding: params.branding ?? null,
  })

  const correlationId = `storage-quota-warning:${params.correlationSuffix}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderAiTokenQuotaWarning(
  params: QuotaWarningEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject =
    params.percent >= 100
      ? 'Limite tokens IA atteinte — FleetAi / AI token limit reached — FleetAi'
      : `Tokens IA à ${params.percent}% — FleetAi / AI tokens at ${params.percent}% — FleetAi`

  const text =
    params.percent >= 100
      ? `Bonjour ${displayName},\n\nVotre organisation ${params.orgName} a atteint sa limite mensuelle de tokens IA. Les fonctionnalités IA sont indisponibles jusqu'au 1er du mois prochain.\n\nHello ${displayName},\n\nYour organisation ${params.orgName} has reached its monthly AI token limit. AI features are unavailable until the 1st of next month.\n\n${env.get('APP_URL')}/settings/billing`
      : `Bonjour ${displayName},\n\nVotre organisation ${params.orgName} a consommé ${params.percent}% de sa limite mensuelle de tokens IA.\n\nHello ${displayName},\n\nYour organisation ${params.orgName} has used ${params.percent}% of its monthly AI token limit.\n\n${env.get('APP_URL')}/settings/billing`

  const html = await edge.render('emails/ai_token_quota_warning', {
    displayName,
    percent: params.percent,
    orgName: params.orgName,
    appUrl: env.get('APP_URL'),
    branding: params.branding ?? null,
  })

  const correlationId = `ai-token-quota-warning:${params.correlationSuffix}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderPlanDowngrade(
  params: PlanDowngradeEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject = `Changement de plan — ${params.orgName} / Plan changed — ${params.orgName}`
  const text =
    `Bonjour ${displayName},\n\nLe plan de votre organisation ${params.orgName} a été modifié de ${params.fromPlan} vers ${params.toPlan}. Si votre usage dépasse les limites du nouveau plan, les nouveaux uploads et ajouts seront bloqués jusqu'à ce que vous réduisiez votre usage.\n\n` +
    `Hello ${displayName},\n\nYour organisation ${params.orgName} has been moved from ${params.fromPlan} to ${params.toPlan}. If your current usage exceeds the new plan limits, new uploads and additions will be blocked until you reduce your usage.\n\n${env.get('APP_URL')}/settings/billing`

  const html = await edge.render('emails/plan_downgrade', {
    displayName,
    orgName: params.orgName,
    fromPlan: params.fromPlan,
    toPlan: params.toPlan,
    appUrl: env.get('APP_URL'),
    branding: params.branding ?? null,
  })

  const yearMonth = DateTime.now().toFormat('yyyy-MM')
  const correlationId = `plan-downgrade:${params.orgId}:${params.fromPlan}:${params.toPlan}:${yearMonth}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderModuleDeactivated(
  params: ModuleDeactivatedEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject = `Module désactivé — ${params.moduleName} / Module deactivated — ${params.moduleName}`
  const text =
    `Bonjour ${displayName},\n\nLe module ${params.moduleName} a été retiré de l'abonnement de ${params.orgName}. Vos données restent consultables en lecture seule ; la création et l'édition sont désormais bloquées.\n\n` +
    `Hello ${displayName},\n\nThe ${params.moduleName} module has been removed from ${params.orgName}'s subscription. Your data stays available in read-only mode; creating and editing are now disabled.\n\n${env.get('APP_URL')}/settings/billing`

  const html = await edge.render('emails/module_deactivated', {
    displayName,
    orgName: params.orgName,
    moduleName: params.moduleName,
    appUrl: env.get('APP_URL'),
    branding: params.branding ?? null,
  })

  const yearMonth = DateTime.now().toFormat('yyyy-MM')
  const correlationId = `module-deactivated:${params.orgId}:${params.module}:${yearMonth}`
  return { to: params.to, subject, text, html, correlationId }
}
