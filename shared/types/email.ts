import type { DateTime } from 'luxon'
import type { AppLocale } from '#shared/helpers/locale_path'
import type { ReminderBoatItem, ReminderPortItem, ReminderTaskItem } from '#shared/types/reminder'
import type { ReminderDocumentItem } from '#shared/types/boat_document'
import type { PlanModule, PlanTier } from '#shared/types/plan'
import type { BrandingEmailParams } from '#shared/types/branding'
import type { CrewCertificationAlert } from '#shared/types/crew'
import type { TwoFactorEvent } from '#shared/types/two_factor'
import type { DeviceInfo } from '#shared/types/user_session'
import type { NotificationDigestEntry } from '#shared/types/notification'
import type { MonthlyFleetReport, WeeklyFleetDigest } from '#shared/types/fleet_digest'

/**
 * Types des e-mails mis en file par `EmailQueueService` (#1067) : les
 * gabarits par domaine (`app/services/email/*_email_templates.ts`) rendent un
 * `RenderedEmail`, la façade le met en file sur `emails`.
 */

/** E-mail rendu par un gabarit, prêt pour le job `SendEmail` (sans sa clé de dédup). */
export interface RenderedEmail {
  to: string
  subject: string
  text: string
  html: string
  correlationId: string
}

/** Destinataire nommé ; le nom manquant est remplacé par l'adresse. */
interface NamedRecipient {
  to: string
  name: string | null
}

/**
 * E-mail envoyé au nom d'une organisation : `BrandingService.toEmailParams()` de
 * **cette** organisation, `null` si son plan ne permet pas la marque blanche.
 * Obligatoire, pour qu'un appelant ne puisse pas l'oublier (#1285).
 */
interface Branded {
  branding: BrandingEmailParams | null
}

// — Compte et équipe —

export type WelcomeEmailParams = NamedRecipient

export interface PasswordResetEmailParams {
  to: string
  resetUrl: string
}

export interface EmailVerificationEmailParams {
  to: string
  verificationUrl: string
}

export interface TwoFactorChangedEmailParams extends NamedRecipient {
  locale: string | null
  event: TwoFactorEvent
}

export interface NewLoginEmailParams extends NamedRecipient {
  locale: string | null
  device: DeviceInfo
  ipAddress: string | null
}

export interface DeletionScheduledEmailParams extends NamedRecipient {
  kind: 'account' | 'organization'
  locale: string | null
  purgeAt: DateTime
  organizationName?: string
}

export interface InvitationEmailParams extends Branded {
  to: string
  /** Organisation qui invite : rien ne part depuis l'organisation démo. */
  organizationId: number
  inviterName: string | null
  orgName: string
  acceptUrl: string
  /**
   * Langue de l'e-mail (#1172) : choisie par l'admin plateforme qui invite le
   * responsable d'une organisation. Absente, l'e-mail part bilingue (EN + FR).
   */
  locale?: AppLocale | null
}

// — Rappels —

export interface ReminderInactiveAccountEmailParams extends NamedRecipient, Branded {
  orgName: string
}

export interface ReminderIncompleteBoatsEmailParams extends NamedRecipient, Branded {
  boats: ReminderBoatItem[]
}

export interface ReminderIncompletePortsEmailParams extends NamedRecipient, Branded {
  ports: ReminderPortItem[]
}

export interface ReminderInactiveLoginEmailParams extends NamedRecipient {
  lastLoginAt: string | null
}

/** Tâches en retard, maintenance moteur, inspections bateau : même forme. */
export interface ReminderTasksEmailParams extends NamedRecipient, Branded {
  tasks: ReminderTaskItem[]
}

export interface ReminderDocumentExpiryEmailParams extends NamedRecipient, Branded {
  documents: ReminderDocumentItem[]
  daysLabel: '30' | '7'
}

export interface ReminderCrewCertificationExpiryEmailParams extends NamedRecipient, Branded {
  locale: string | null
  certifications: CrewCertificationAlert[]
}

/**
 * Copie propre à chaque rappel de tâches (retard, moteur, inspection) : ils
 * partagent leur forme, seuls ces éléments changent.
 */
export interface TaskReminderCopy {
  subject: string
  frIntro: string
  enIntro: string
  view: string
  correlationPrefix: string
}

// — Abonnement et quotas —

/** Stockage ou tokens IA : seuil atteint (80 % ou 100 %). */
export interface QuotaWarningEmailParams extends NamedRecipient {
  percent: number
  orgName: string
  correlationSuffix: string
}

export interface PlanDowngradeEmailParams extends NamedRecipient {
  orgName: string
  orgId: number
  fromPlan: PlanTier
  toPlan: PlanTier
}

export interface ModuleDeactivatedEmailParams extends NamedRecipient {
  orgName: string
  orgId: number
  module: PlanModule
  moduleName: string
}

/** Rappel J-7 de la fin d'une période offerte sans moyen de paiement (#1144). */
export interface FreePeriodEndingEmailParams extends NamedRecipient {
  locale: string | null
  orgName: string
  subscriptionId: number
  /** Fin de la période offerte (ISO). */
  endsAt: string
}

// — Contact public —

export interface ContactMessageNotificationEmailParams {
  to: string
  messageId: string
  subjectLabel: string
  fullName: string
  email: string
  organization: string | null
  fleetSize: string | null
  message: string
  locale: string
}

export interface ContactMessageAckEmailParams {
  to: string
  messageId: string
  firstName: string
  message: string
  locale: string
}

// — Notifications —

export interface NotificationEmailParams extends NamedRecipient, Branded {
  notificationId: number
  locale: string | null
  title: string
  body: string | null
  actionUrl: string | null
  unsubscribeUrl: string | null
}

export interface NotificationDigestEmailParams extends NamedRecipient, Branded {
  userId: number
  locale: string | null
  date: string
  entries: NotificationDigestEntry[]
}

/** Pied des e-mails de notification : réglages et désinscription de la famille. */
export interface NotificationEmailFooter {
  text: string
  view: {
    manageUrl: string
    manageLabel: string
    unsubscribeUrl: string | null
    unsubscribeLabel: string
  }
}

// — Envois portés par leur propre job (PDF joint, clé horodatée) —

/** Job d'envoi dédié, tel que la façade le met en file. */
export interface DedicatedEmailJob<TPayload> {
  name: string
  dispatch(payload: TPayload): PromiseLike<unknown>
}

export interface InvoiceEmailParams {
  invoiceId: number
  organizationId: number
  to: string
  locale: string
}

export interface InvoiceReminderEmailParams extends InvoiceEmailParams {
  tier: number
  dedupKey: string
}

export interface RentalContractEmailParams {
  contractId: number
  organizationId: number
  to: string
  locale: string
}

export interface InspectionEmailParams {
  inspectionId: number
  organizationId: number
  to: string
  locale: string
}

// — Rapports de flotte —

export interface WeeklyFleetDigestEmailParams extends NamedRecipient {
  digest: WeeklyFleetDigest
  locale: string | null
  branding: BrandingEmailParams | null
  unsubscribeUrl: string | null
}

export interface MonthlyFleetReportEmailParams extends NamedRecipient {
  report: MonthlyFleetReport
  userId: number
  locale: string | null
}
