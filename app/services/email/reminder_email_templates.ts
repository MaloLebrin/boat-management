import edge from 'edge.js'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { APP_NAME } from '#shared/constants/brand'
import { toAppLocale } from '#shared/helpers/locale_path'
import { formatDateLong } from '#shared/helpers/date_format'
import type { BrandingEmailParams } from '#shared/types/branding'
import type {
  RenderedEmail,
  ReminderCrewCertificationExpiryEmailParams,
  ReminderDocumentExpiryEmailParams,
  ReminderInactiveAccountEmailParams,
  ReminderInactiveLoginEmailParams,
  ReminderIncompleteBoatsEmailParams,
  ReminderIncompletePortsEmailParams,
  ReminderTasksEmailParams,
  TaskReminderCopy,
} from '#shared/types/email'

/**
 * Gabarits des rappels (#1067) : compte inactif, données incomplètes, tâches
 * en retard ou à venir, documents et certifications à renouveler. Rendu
 * seul — la mise en file passe par `EmailQueueService`.
 */

/** Nom signé dans l'objet : celui de l'organisation en marque blanche (#1285). */
function appNameOf(params: { branding: BrandingEmailParams | null }): string {
  return params.branding?.appName ?? APP_NAME
}

export async function renderReminderInactiveAccount(
  params: ReminderInactiveAccountEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const appName = appNameOf(params)
  const subject = `Ajoutez votre premier bateau — ${appName} / Add your first boat — ${appName}`
  const text = `Bonjour ${displayName},\n\nVotre organisation ${params.orgName} n'a pas encore de bateau enregistre. Ajoutez votre flotte pour profiter de toutes les fonctionnalites.\n\nHello ${displayName},\n\nYour organisation ${params.orgName} has no boats yet. Add your fleet to unlock all features.\n\n${env.get('APP_URL')}/boats`

  const html = await edge.render('emails/reminder_inactive_account', {
    displayName,
    orgName: params.orgName,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const correlationId = `reminder-inactive-account:${params.to}:${params.orgName}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderReminderIncompleteBoats(
  params: ReminderIncompleteBoatsEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const appName = appNameOf(params)
  const subject = `Des bateaux incomplets dans votre flotte — ${appName} / Incomplete boats in your fleet — ${appName}`
  const boatNames = params.boats.map((b) => b.name).join(', ')
  const text = `Bonjour ${displayName},\n\nLes bateaux suivants manquent d'informations importantes : ${boatNames}.\n\nHello ${displayName},\n\nThe following boats are missing key information: ${boatNames}.\n\n${env.get('APP_URL')}/boats`

  const html = await edge.render('emails/reminder_incomplete_boats', {
    displayName,
    boats: params.boats,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const correlationId = `reminder-incomplete-boats:${params.to}:${params.boats.map((b) => b.id).join('-')}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderReminderIncompletePorts(
  params: ReminderIncompletePortsEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const appName = appNameOf(params)
  const subject = `Des ports incomplets dans votre compte — ${appName} / Incomplete ports in your account — ${appName}`
  const portNames = params.ports.map((p) => p.name).join(', ')
  const text = `Bonjour ${displayName},\n\nLes ports suivants manquent de ville ou de pays : ${portNames}.\n\nHello ${displayName},\n\nThe following ports are missing city or country: ${portNames}.\n\n${env.get('APP_URL')}/ports`

  const html = await edge.render('emails/reminder_incomplete_ports', {
    displayName,
    ports: params.ports,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const correlationId = `reminder-incomplete-ports:${params.to}:${params.ports.map((p) => p.id).join('-')}`
  return { to: params.to, subject, text, html, correlationId }
}

/** Adressé au compte, sans organisation : garde la marque FleetAi (#1285). */
export async function renderReminderInactiveLogin(
  params: ReminderInactiveLoginEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject = 'Votre flotte vous attend — FleetAi / Your fleet is waiting — FleetAi'
  const text = `Bonjour ${displayName},\n\nVous ne vous etes pas connecte depuis plus de 30 jours. Revenez gerer votre flotte sur FleetAi.\n\nHello ${displayName},\n\nYou haven't logged in for over 30 days. Come back to manage your fleet on FleetAi.\n\n${env.get('APP_URL')}/dashboard`

  const html = await edge.render('emails/reminder_inactive_login', {
    displayName,
    appUrl: env.get('APP_URL'),
  })

  const correlationId = `reminder-inactive-login:${params.to}`
  return { to: params.to, subject, text, html, correlationId }
}

/**
 * Les trois rappels de tâches (retard, moteur, inspection) partagent leur
 * forme : seuls le sujet, les deux phrases, le gabarit Edge et le préfixe de
 * corrélation changent (`TaskReminderCopy`).
 */
async function renderTaskReminder(
  params: ReminderTasksEmailParams,
  copy: TaskReminderCopy
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const taskTitles = params.tasks.map((t) => `${t.title} (${t.boatName})`).join(', ')
  const text = `Bonjour ${displayName},\n\n${copy.frIntro} : ${taskTitles}.\n\nHello ${displayName},\n\n${copy.enIntro}: ${taskTitles}.\n\n${env.get('APP_URL')}/maintenance`

  const html = await edge.render(copy.view, {
    displayName,
    tasks: params.tasks,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const taskIds = params.tasks.map((t) => t.id).join('-')
  const correlationId = `${copy.correlationPrefix}:${params.to}:${taskIds}`
  return { to: params.to, subject: copy.subject, text, html, correlationId }
}

export function renderReminderOverdueTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    subject: `Des taches de maintenance en retard — ${appNameOf(params)} / Overdue maintenance tasks — ${appNameOf(params)}`,
    frIntro: 'Les taches suivantes sont en retard',
    enIntro: 'The following tasks are overdue',
    view: 'emails/reminder_overdue_tasks',
    correlationPrefix: 'reminder-overdue-tasks',
  })
}

export function renderReminderEngineTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    subject: `Maintenance moteur a venir — ${appNameOf(params)} / Upcoming engine maintenance — ${appNameOf(params)}`,
    frIntro: 'Les taches moteur suivantes arrivent a echeance dans 30 jours',
    enIntro: 'The following engine tasks are due within 30 days',
    view: 'emails/reminder_engine_tasks',
    correlationPrefix: 'reminder-engine-tasks',
  })
}

export function renderReminderBoatCheckTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    subject: `Inspection bateau a venir — ${appNameOf(params)} / Upcoming boat inspection — ${appNameOf(params)}`,
    frIntro: 'Les inspections suivantes arrivent a echeance dans 30 jours',
    enIntro: 'The following boat inspections are due within 30 days',
    view: 'emails/reminder_boat_check_tasks',
    correlationPrefix: 'reminder-boat-check-tasks',
  })
}

export async function renderReminderDocumentExpiry(
  params: ReminderDocumentExpiryEmailParams
): Promise<RenderedEmail> {
  const displayName = params.name ?? params.to
  const subject =
    params.daysLabel === '7'
      ? 'Documents bateau urgents (7 j) / Boat documents expiring SOON (7 d)'
      : 'Documents bateau arrivant à expiration (30 j) / Boat documents expiring soon (30 d)'

  const text = `${displayName}, ${params.documents.length} document(s) expirent dans ${params.daysLabel} jours.`

  const html = await edge.render('emails/reminder_document_expiry', {
    displayName,
    documents: params.documents,
    daysLabel: params.daysLabel,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const correlationId = `doc-expiry:${params.to}:${params.daysLabel}:${DateTime.now().toISODate()}`
  return { to: params.to, subject, text, html, correlationId }
}

/**
 * Rappel des certifications d'équipage à renouveler (#882), rédigé dans la
 * langue de l'admin. Une ligne par certification, la plus urgente d'abord.
 */
export async function renderReminderCrewCertificationExpiry(
  params: ReminderCrewCertificationExpiryEmailParams
): Promise<RenderedEmail> {
  const i18n = i18nManager.locale(toAppLocale(params.locale))
  const displayName = params.name ?? params.to
  const count = String(params.certifications.length)
  const subject = i18n.t('crew.emails.reminder.subject', { count })
  const rows = params.certifications.map((cert) => ({
    crewMemberName: cert.crewMemberName,
    type: i18n.t(`common.navigationTitles.${cert.type}`),
    expiresAt: formatDateLong(cert.expiresAt, i18n.locale),
    delay: i18n.t('crew.emails.reminder.inDays', { days: String(cert.expiresInDays) }),
  }))
  const intro = i18n.t('crew.emails.reminder.intro', { count })
  const text = [
    i18n.t('crew.emails.reminder.greeting', { name: displayName }),
    intro,
    rows
      .map((row) => `- ${row.crewMemberName} — ${row.type} — ${row.expiresAt} (${row.delay})`)
      .join('\n'),
    `${env.get('APP_URL')}/crew`,
  ].join('\n\n')

  const html = await edge.render('emails/reminder_crew_certification_expiry', {
    i18n,
    displayName,
    intro,
    rows,
    appUrl: env.get('APP_URL'),
    branding: params.branding,
  })

  const ids = params.certifications.map((cert) => cert.certificationId).join(',')
  return {
    to: params.to,
    subject,
    text,
    html,
    correlationId: `crew-cert-expiry:${params.to}:${ids}:${DateTime.now().toISODate()}`,
  }
}
