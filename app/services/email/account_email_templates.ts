import edge from 'edge.js'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { EMAIL_VERIFICATION_TOKEN_TTL_HOURS } from '#shared/constants/email_verification'
import { APP_NAME } from '#shared/constants/brand'
import { bilingualCopy } from '#services/email/bilingual_copy'
import { toAppLocale, type AppLocale } from '#shared/helpers/locale_path'
import { formatDateLong } from '#shared/helpers/date_format'
import type {
  DeletionScheduledEmailParams,
  EmailVerificationEmailParams,
  InvitationEmailParams,
  NewLoginEmailParams,
  PasswordResetEmailParams,
  RenderedEmail,
  TwoFactorChangedEmailParams,
  WelcomeEmailParams,
} from '#shared/types/email'

/**
 * Gabarits des e-mails de compte et d'équipe (#1067) : inscription, mot de
 * passe, vérification d'adresse, sécurité du compte, suppression, invitation.
 * Rendu seul — la mise en file passe par `EmailQueueService`.
 */

export async function renderWelcome(params: WelcomeEmailParams): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('welcome', {
    name: params.name || params.to,
    ctaUrl: `${env.get('APP_URL')}/dashboard`,
  })
  const html = await edge.render('emails/welcome', view)

  return { to: params.to, subject, text, html, correlationId: `welcome:${params.to}` }
}

export async function renderPasswordReset(
  params: PasswordResetEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('passwordReset', { ctaUrl: params.resetUrl })
  const html = await edge.render('emails/password_reset', view)

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `password-reset:${params.to}:${Date.now()}`,
  }
}

/**
 * Lien de vérification d'adresse (#768).
 *
 * `correlationId` horodaté, comme la réinitialisation de mot de passe : un
 * renvoi demandé par l'utilisateur doit repartir, pas être avalé par la
 * déduplication de la file.
 */
export async function renderEmailVerification(
  params: EmailVerificationEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('emailVerification', {
    ctaUrl: params.verificationUrl,
    values: () => ({ ttlHours: String(EMAIL_VERIFICATION_TOKEN_TTL_HOURS) }),
  })
  const html = await edge.render('emails/email_verification', view)

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `email-verification:${params.to}:${Date.now()}`,
  }
}

/**
 * Changement de double authentification (#884) : activation, désactivation,
 * code de secours utilisé, codes régénérés. Envoyé au titulaire du compte,
 * dans sa langue — si ce n'est pas lui qui a agi, c'est son signal d'alerte.
 * `correlationId` horodaté : deux changements successifs partent tous deux.
 */
export async function renderTwoFactorChanged(
  params: TwoFactorChangedEmailParams
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const displayName = params.name ?? params.to
  const subject = i18n.t(`auth.twoFactor.emails.subject.${params.event}`)
  const body = i18n.t(`auth.twoFactor.emails.body.${params.event}`)
  const notYou = i18n.t('auth.twoFactor.emails.notYou')
  const securityUrl = `${env.get('APP_URL')}/settings/me`
  const text = [
    i18n.t('auth.twoFactor.emails.greeting', { name: displayName }),
    body,
    notYou,
    securityUrl,
  ].join('\n\n')

  const html = await edge.render('emails/two_factor_changed', {
    i18n,
    displayName,
    body,
    notYou,
    securityUrl,
  })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `two-factor:${params.event}:${params.to}:${Date.now()}`,
  }
}

/**
 * Connexion depuis un appareil jamais vu sur le compte (#885). Désactivable
 * depuis `/settings/me` (`users.notify_new_login`).
 */
export async function renderNewLogin(params: NewLoginEmailParams): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const displayName = params.name ?? params.to
  const unknown = i18n.t('auth.newLogin.unknown')
  const device = i18n.t('auth.newLogin.device', {
    browser: params.device.browser ?? unknown,
    os: params.device.os ?? unknown,
  })
  const subject = i18n.t('auth.newLogin.subject')
  const body = i18n.t('auth.newLogin.body')
  const details = [
    `${i18n.t('auth.newLogin.deviceLabel')} ${device}`,
    `${i18n.t('auth.newLogin.ipLabel')} ${params.ipAddress ?? unknown}`,
    `${i18n.t('auth.newLogin.dateLabel')} ${formatDateLong(DateTime.now().toISO()!, i18n.locale)}`,
  ]
  const notYou = i18n.t('auth.newLogin.notYou')
  const securityUrl = `${env.get('APP_URL')}/settings/me`
  const text = [
    i18n.t('auth.newLogin.greeting', { name: displayName }),
    body,
    details.join('\n'),
    notYou,
    securityUrl,
  ].join('\n\n')

  const html = await edge.render('emails/new_login', {
    i18n,
    displayName,
    body,
    details,
    notYou,
    securityUrl,
  })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `new-login:${params.to}:${Date.now()}`,
  }
}

/**
 * Suppression en libre-service (#886) : confirmation d'une suppression de
 * compte (`account`) ou d'organisation (`organization`), avec la date de
 * purge et la marche à suivre pour l'annuler. Bilingue via `i18n`.
 */
export async function renderDeletionScheduled(
  params: DeletionScheduledEmailParams
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const displayName = params.name ?? params.to
  const prefix = `settings.danger.emails.${params.kind}`
  const values = {
    date: formatDateLong(params.purgeAt.toISO()!, i18n.locale),
    organization: params.organizationName ?? '',
  }
  const subject = i18n.t(`${prefix}.subject`, values)
  const greeting = i18n.t('settings.danger.emails.greeting', { name: displayName })
  const body = i18n.t(`${prefix}.body`, values)
  const undo = i18n.t(`${prefix}.undo`, values)
  const ctaUrl = `${env.get('APP_URL')}${params.kind === 'account' ? '/login' : '/settings/org'}`
  const ctaLabel = i18n.t(`${prefix}.cta`)
  const text = [greeting, body, undo, ctaUrl].join('\n\n')

  const html = await edge.render('emails/deletion_scheduled', {
    lang: i18n.locale,
    greeting,
    title: i18n.t(`emails.deletion.${params.kind}`),
    body,
    undo,
    ctaUrl,
    ctaLabel,
  })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `deletion-scheduled:${params.kind}:${params.to}:${params.purgeAt.toISODate()}`,
  }
}

/**
 * Invitation à rejoindre une organisation. Avec `locale` (responsable invité
 * depuis le back-office, #1172), l'e-mail part dans cette seule langue, au nom
 * de la plateforme ; sans, il reste bilingue et porte la marque de
 * l'organisation qui invite (#1285).
 */
export async function renderInvitation(params: InvitationEmailParams): Promise<RenderedEmail> {
  if (params.locale) return renderLocalizedInvitation(params, params.locale)

  const { subject, text, view } = bilingualCopy('invitation', {
    ctaUrl: params.acceptUrl,
    values: (i18n) => ({
      orgName: params.orgName,
      appName: params.branding?.appName ?? APP_NAME,
      inviterName: params.inviterName ?? i18n.t('emails.invitation.anonymousInviter'),
    }),
  })
  const html = await edge.render('emails/invitation', { ...view, branding: params.branding })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `invitation:${params.to}:${Date.now()}`,
  }
}

async function renderLocalizedInvitation(
  params: InvitationEmailParams,
  locale: AppLocale
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(locale)
  const values = { orgName: params.orgName, name: params.inviterName ?? '' }
  const subject = i18n.t('invitations.email.subject', values)
  const heading = i18n.t('invitations.email.heading')
  const body = i18n.t(
    params.inviterName ? 'invitations.email.invitedBy' : 'invitations.email.invitedAnonymous',
    values
  )
  const cta = i18n.t('invitations.email.cta')
  const expiry = i18n.t('invitations.email.expiry')
  const text = [heading, body, `${cta}\n${params.acceptUrl}`, expiry].join('\n\n')

  const html = await edge.render('emails/invitation_localized', {
    lang: i18n.locale,
    heading,
    body,
    cta,
    expiry,
    acceptUrl: params.acceptUrl,
  })

  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `invitation:${params.to}:${Date.now()}`,
  }
}
