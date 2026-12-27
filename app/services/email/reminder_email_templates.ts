import edge from 'edge.js'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import { APP_NAME } from '#shared/constants/brand'
import { toAppLocale } from '#shared/helpers/locale_path'
import { bilingualCopy, joinLocales } from '#services/email/bilingual_copy'
import { EMPTY_DATE, formatDateLong } from '#shared/helpers/date_format'
import type { BrandingEmailParams } from '#shared/types/branding'
import type {
  EmailCalloutTone,
  EmailTableCell,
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

/** Même date dans les deux langues : la française, l'anglaise en dessous. */
function dateCell(date: string | null, tone: EmailCalloutTone): EmailTableCell {
  if (!date) return { text: EMPTY_DATE }
  return { text: formatDateLong(date, 'fr'), detail: formatDateLong(date, 'en'), tone }
}

/** Version texte d'un tableau : une ligne par entrée, dates dans les deux langues. */
function textLines(rows: EmailTableCell[][]): string[] {
  const cellText = ({ text, detail }: EmailTableCell) => (detail ? `${text} / ${detail}` : text)
  return rows.map((row) => `- ${row.map(cellText).join(' — ')}`)
}

export async function renderReminderInactiveAccount(
  params: ReminderInactiveAccountEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('inactiveAccount', {
    name: params.name ?? params.to,
    ctaUrl: `${env.get('APP_URL')}/boats`,
    signature: appNameOf(params),
    values: () => ({ orgName: params.orgName }),
  })
  const html = await edge.render('emails/reminder_inactive_account', {
    ...view,
    branding: params.branding,
  })

  const correlationId = `reminder-inactive-account:${params.to}:${params.orgName}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderReminderIncompleteBoats(
  params: ReminderIncompleteBoatsEmailParams
): Promise<RenderedEmail> {
  const ctaUrl = `${env.get('APP_URL')}/boats`
  const { subject, text, view } = bilingualCopy('incompleteBoats', {
    name: params.name ?? params.to,
    ctaUrl,
    signature: appNameOf(params),
    textLines: params.boats.map((boat) => `- ${boat.name}`),
  })
  const html = await edge.render('emails/reminder_incomplete_boats', {
    ...view,
    rows: completionRows('incompleteBoats', params.boats, ctaUrl),
    branding: params.branding,
  })

  const correlationId = `reminder-incomplete-boats:${params.to}:${params.boats.map((b) => b.id).join('-')}`
  return { to: params.to, subject, text, html, correlationId }
}

export async function renderReminderIncompletePorts(
  params: ReminderIncompletePortsEmailParams
): Promise<RenderedEmail> {
  const ctaUrl = `${env.get('APP_URL')}/ports`
  const { subject, text, view } = bilingualCopy('incompletePorts', {
    name: params.name ?? params.to,
    ctaUrl,
    signature: appNameOf(params),
    textLines: params.ports.map((port) => `- ${port.name}`),
  })
  const html = await edge.render('emails/reminder_incomplete_ports', {
    ...view,
    rows: completionRows('incompletePorts', params.ports, ctaUrl),
    branding: params.branding,
  })

  const correlationId = `reminder-incomplete-ports:${params.to}:${params.ports.map((p) => p.id).join('-')}`
  return { to: params.to, subject, text, html, correlationId }
}

/** Fiches à compléter : le nom, puis un lien direct vers la fiche. */
function completionRows(
  key: 'incompleteBoats' | 'incompletePorts',
  items: { id: number; name: string }[],
  baseUrl: string
): EmailTableCell[][] {
  const action = joinLocales((i18n) => i18n.t(`emails.${key}.action`))
  return items.map((item) => [
    { text: item.name, strong: true },
    { text: action, href: `${baseUrl}/${item.id}`, align: 'right' },
  ])
}

/** Adressé au compte, sans organisation : garde la marque FleetAi (#1285). */
export async function renderReminderInactiveLogin(
  params: ReminderInactiveLoginEmailParams
): Promise<RenderedEmail> {
  const { subject, text, view } = bilingualCopy('inactiveLogin', {
    name: params.name ?? params.to,
    ctaUrl: `${env.get('APP_URL')}/dashboard`,
    signature: APP_NAME,
  })
  const html = await edge.render('emails/reminder_inactive_login', view)

  const correlationId = `reminder-inactive-login:${params.to}`
  return { to: params.to, subject, text, html, correlationId }
}

/**
 * Les trois rappels de tâches (retard, moteur, inspection) partagent leur
 * gabarit : seuls les textes, le ton de l'échéance et le préfixe de
 * corrélation changent (`TaskReminderCopy`).
 */
async function renderTaskReminder(
  params: ReminderTasksEmailParams,
  copy: TaskReminderCopy
): Promise<RenderedEmail> {
  const rows: EmailTableCell[][] = params.tasks.map((task) => [
    { text: task.title, strong: true },
    { text: task.boatName },
    dateCell(task.dueAt, copy.dueTone),
  ])
  const { subject, text, view } = bilingualCopy(`tasks.${copy.key}`, {
    name: params.name ?? params.to,
    ctaUrl: `${env.get('APP_URL')}/maintenance`,
    signature: appNameOf(params),
    textLines: textLines(rows),
  })
  const html = await edge.render('emails/reminder_tasks', {
    branding: params.branding,
    ...view,
    columns: ['task', 'boat', 'dueAt'].map((column) =>
      joinLocales((i18n) => i18n.t(`emails.tasks.columns.${column}`))
    ),
    rows,
  })

  const taskIds = params.tasks.map((t) => t.id).join('-')
  const correlationId = `${copy.correlationPrefix}:${params.to}:${taskIds}`
  return { to: params.to, subject, text, html, correlationId }
}

export function renderReminderOverdueTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    key: 'overdue',
    dueTone: 'danger',
    correlationPrefix: 'reminder-overdue-tasks',
  })
}

export function renderReminderEngineTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    key: 'engine',
    dueTone: 'warning',
    correlationPrefix: 'reminder-engine-tasks',
  })
}

export function renderReminderBoatCheckTasks(
  params: ReminderTasksEmailParams
): Promise<RenderedEmail> {
  return renderTaskReminder(params, {
    key: 'boatCheck',
    dueTone: 'warning',
    correlationPrefix: 'reminder-boat-check-tasks',
  })
}

export async function renderReminderDocumentExpiry(
  params: ReminderDocumentExpiryEmailParams
): Promise<RenderedEmail> {
  const rows: EmailTableCell[][] = params.documents.map((doc) => [
    { text: doc.boatName, strong: true },
    {
      text:
        doc.customTypeLabel ||
        joinLocales((i18n) => i18n.t(`boats.adminDocs.types.${doc.documentType}`)),
    },
    dateCell(doc.expiresAt, params.daysLabel === '7' ? 'danger' : 'warning'),
  ])
  const { subject, text, view } = bilingualCopy(`documentExpiry.days${params.daysLabel}`, {
    name: params.name ?? params.to,
    ctaUrl: `${env.get('APP_URL')}/boats`,
    signature: appNameOf(params),
    textLines: textLines(rows),
  })
  const html = await edge.render('emails/reminder_document_expiry', {
    branding: params.branding,
    ...view,
    columns: ['boat', 'document', 'expiresAt'].map((column) =>
      joinLocales((i18n) => i18n.t(`emails.documentExpiry.columns.${column}`))
    ),
    rows,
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
    branding: params.branding,
    lang: i18n.locale,
    greeting: i18n.t('crew.emails.reminder.greeting', { name: displayName }),
    title: i18n.t('emails.crewCertification.title'),
    intro,
    columns: ['member', 'certification', 'expiresAt'].map((column) =>
      i18n.t(`crew.emails.reminder.columns.${column}`)
    ),
    rows: rows.map((row): EmailTableCell[] => [
      { text: row.crewMemberName, strong: true },
      { text: row.type },
      { text: row.expiresAt, detail: row.delay, tone: 'warning' },
    ]),
    ctaUrl: `${env.get('APP_URL')}/crew`,
    ctaLabel: i18n.t('crew.emails.reminder.cta'),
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
