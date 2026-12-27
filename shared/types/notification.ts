import type { FleetDigestPreferences } from './fleet_digest.js'

export interface JsonObject {
  [key: string]: JsonValue
}
export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[]

// Tous les types actuels ET futurs — extensible par design
export type NotificationType =
  | 'quota.ai_tokens'
  | 'quota.storage'
  | 'member.joined'
  | 'member.removed'
  | 'member.role_changed'
  | 'plan.downgraded'
  | 'plan.upgraded'
  | 'plan.free_period_ending'
  | 'module.deactivated'
  | 'maintenance.overdue'
  | 'maintenance.due_soon'
  | 'maintenance.assigned'
  | 'document.expiring_soon'
  | 'document.expired'
  | 'safety_equipment.expiring_soon'
  | 'safety_equipment.expired'
  | 'crew_certification.expiring_soon'
  | 'crew_certification.expired'
  | 'crew.assigned'
  | 'crew.assignment_reminder'
  | 'invitation.accepted'
  | 'ai.suggestions_ready'
  | 'boat.status_changed'
  | 'boat.available_again'
  | 'reservation.deposit_due'
  | 'reservation.balance_due'
  | 'reservation.requested'
  | 'reservation.created'
  | 'reservation.confirmed'
  | 'reservation.cancelled'
  | 'reservation.starts_tomorrow'
  | 'incident.created'
  | 'incident.resolved'
  | 'invoice.paid'
  | 'invoice.paid_online'
  | 'invoice.overdue'
  | 'invoice.reminder_sent'
  | 'invoice.reminder_skipped'
  // Portail propriétaire (#890) : demandes et accords côté équipe, vie du
  // bateau côté propriétaire.
  | 'owner.request_created'
  | 'owner.approval_decided'
  | 'owner.approval_requested'
  | 'owner.maintenance_done'
  | 'owner.incident_created'
  | 'owner.document_expiring'
  | 'owner.invoice_sent'
  | 'instrument.alert_opened'
  | 'instrument.alert_cleared'
  | 'export.ready'
  | 'export.failed'
  | 'import.completed'
  | 'import.failed'
  | (string & {}) // extensible pour les futurs types sans casser le type

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error'

export type NotificationForFront = {
  id: number
  type: NotificationType
  severity: NotificationSeverity
  title: string
  body: string | null
  actionUrl: string | null
  metadata: JsonObject | null
  readAt: string | null
  isRead: boolean
  createdAt: string
}

export type NotificationsSharedProps = {
  unreadCount: number
  recent: NotificationForFront[]
}

export interface NotificationsPage {
  data: NotificationForFront[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

export interface CreateNotificationParams {
  userId: number
  organizationId: number
  type: NotificationType
  severity?: NotificationSeverity
  title: string
  body?: string | null
  actionUrl?: string | null
  metadata?: Record<string, unknown> | null
}

/**
 * Familles de notifications (#888) : l'unité des préférences. Chaque type
 * appartient à une famille (`notificationFamilyOf`).
 */
export type NotificationFamily = 'fleet' | 'rental' | 'billing' | 'team' | 'ai'

/**
 * Ce qu'un lien de désinscription coupe (#1317). `deadlines` : les rappels
 * d'échéance, qui ne sont pas des notifications ; `allEmails` : l'e-mail de
 * toutes les familles, depuis le résumé quotidien qui les mélange.
 */
export type EmailUnsubscribeTarget = NotificationFamily | 'deadlines' | 'allEmails'

/** Rappels d'échéance par e-mail dans `/settings/notifications` (#1317). */
export interface DeadlineReminderPreferences {
  enabled: boolean
  /** Ils ne partent qu'aux admins d'une organisation. */
  available: boolean
}

/** Canaux de livraison d'une notification (#888). */
export type NotificationChannel = 'inApp' | 'push' | 'email'

export type NotificationChannelPreferences = Record<NotificationChannel, boolean>

export type NotificationPreferenceMatrix = Record<
  NotificationFamily,
  NotificationChannelPreferences
>

/** Prop `preferences` de `/settings/notifications` (#888). */
export interface NotificationPreferencesProps {
  families: NotificationPreferenceMatrix
  quietHours: boolean
  emailDigest: boolean
  timezone: string
  /** Rapports de flotte par e-mail (#871). */
  fleetDigests: FleetDigestPreferences
  /** Conseils et relances par e-mail (#1318). */
  lifecycleEmails: boolean
  /** Tâches, documents et certifications à échéance (#1317). */
  deadlineReminders: DeadlineReminderPreferences
}

export interface UpdateNotificationPreferencesPayload {
  families: NotificationPreferenceMatrix
  quietHours: boolean
  emailDigest: boolean
  timezone: string
  /** Absents quand le rapport n'est pas proposé à l'utilisateur (#871). */
  weeklyDigest?: boolean
  monthlyReport?: boolean
  lifecycleEmails?: boolean
  /** Absent quand le rappel n'est pas proposé à l'utilisateur (#1317). */
  deadlineReminders?: boolean
}

/** Une ligne du résumé quotidien des e-mails (#888). */
export interface NotificationDigestEntry {
  title: string
  body: string | null
  actionUrl: string | null
}
