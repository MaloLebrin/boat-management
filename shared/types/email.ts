import type { DateTime } from 'luxon'
import type { I18n } from '@adonisjs/i18n'
import type { AppLocale } from '#shared/helpers/locale_path'
import type { ReminderBoatItem, ReminderPortItem, ReminderTaskItem } from '#shared/types/reminder'
import type { ReminderDocumentItem } from '#shared/types/boat_document'
import type { PlanModule, PlanTier } from '#shared/types/plan'
import type { BrandingEmailParams } from '#shared/types/branding'
import type { CrewCertificationAlert } from '#shared/types/crew'
import type { TwoFactorEvent } from '#shared/types/two_factor'
import type { DeviceInfo } from '#shared/types/user_session'
import type { NotificationDigestEntry } from '#shared/types/notification'
import type {
  FleetDigestSectionView,
  MonthlyFleetReport,
  WeeklyFleetDigest,
} from '#shared/types/fleet_digest'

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
  /** Désinscription en un clic des messageries (`SendEmailPayload`). */
  listUnsubscribeUrl?: string
}

/** Ton d'un encart ou d'une cellule, sur la palette de l'application. */
export type EmailCalloutTone = 'info' | 'success' | 'warning' | 'danger'

/** Couleurs du bandeau et du bouton, celles de l'organisation en marque blanche. */
export interface EmailBrandColors {
  header: string
  headerInk: string
  rule: string
  button: string
  buttonInk: string
}

/** Cellule du fragment `emails/_data_table`. */
export interface EmailTableCell {
  text: string
  /** Précision sous le texte, en plus petit. */
  detail?: string | null
  href?: string | null
  align?: 'left' | 'right'
  strong?: boolean
  tone?: EmailCalloutTone
}

/** Une langue d'un e-mail bilingue. */
export interface EmailCopy {
  lang: AppLocale
  subject: string
  greeting: string | null
  title: string
  paragraphs: string[]
  alert: string | null
  note: string | null
  cta: string
}

export interface BilingualCopyOptions {
  ctaUrl: string
  /** Nom salué en tête ; absent, l'e-mail commence par son titre. */
  name?: string
  /** Valeurs interpolées, résolues dans chaque langue. */
  values?: (i18n: I18n) => Record<string, string>
  /** Nom signé une fois en fin d'objet. */
  signature?: string
  /** Données listées dans la version texte. */
  textLines?: string[]
}

/** E-mail bilingue : objet, version texte et variables des fragments Edge. */
export interface BilingualEmailCopy {
  subject: string
  text: string
  view: {
    copies: EmailCopy[]
    preheader: string
    ctaUrl: string
    ctaLabel: string
  }
}

/** Aperçu de `/dev/mails` : le HTML d'un e-mail, dans la marque demandée. */
export type EmailPreview = (branding: BrandingEmailParams | null) => Promise<string>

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

/**
 * E-mail récurrent dont le destinataire se désinscrit (#1317). Obligatoire,
 * pour qu'un appelant ne puisse pas l'oublier.
 */
interface Unsubscribable {
  unsubscribeUrl: string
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

export interface ReminderIncompleteBoatsEmailParams
  extends NamedRecipient, Branded, Unsubscribable {
  boats: ReminderBoatItem[]
}

export interface ReminderIncompletePortsEmailParams
  extends NamedRecipient, Branded, Unsubscribable {
  ports: ReminderPortItem[]
}

/** Tâches en retard, maintenance moteur, inspections bateau : même forme. */
export interface ReminderTasksEmailParams extends NamedRecipient, Branded, Unsubscribable {
  tasks: ReminderTaskItem[]
}

export interface ReminderDocumentExpiryEmailParams extends NamedRecipient, Branded, Unsubscribable {
  documents: ReminderDocumentItem[]
  daysLabel: '30' | '7'
}

export interface ReminderCrewCertificationExpiryEmailParams
  extends NamedRecipient, Branded, Unsubscribable {
  locale: string | null
  certifications: CrewCertificationAlert[]
}

/** Ce qui distingue les trois rappels de tâches (retard, moteur, inspection). */
export interface TaskReminderCopy {
  /** Textes sous `emails.tasks.<key>`. */
  key: 'overdue' | 'engine' | 'boatCheck'
  dueTone: EmailCalloutTone
  correlationPrefix: string
}

// — Conseils et relances (#1318) —

/** Étapes après l'inscription, puis après une absence. */
export type OnboardingStep = 'd1' | 'd3' | 'd7'
export type InactivityStep = 'd14' | 'd30' | 'd60'

/** Fenêtre d'une étape, en jours civils : `from` inclus, `until` exclu. */
export interface LifecycleWindow<TStep extends string> {
  step: TStep
  from: number
  until: number
}

/** Textes sous `emails.lifecycle.<message>`. */
export type LifecycleMessage =
  | 'addBoat'
  | 'planMaintenance'
  | 'addBoatReminder'
  | 'inviteTeam'
  | 'inactive14'
  | 'inactive30'
  | 'inactive60'

export interface LifecycleEmailParams extends NamedRecipient, Branded {
  organizationId: number
  orgName: string
  locale: string | null
  message: LifecycleMessage
  /** Valeurs interpolées dans les textes, en plus de `orgName` et `appName`. */
  values: Record<string, string | number>
  /** Ce qui attend dans la flotte ; vide, l'e-mail reste court. */
  sections: FleetDigestSectionView[]
  /** Chemin interne ouvert par le bouton. */
  ctaPath: string
  unsubscribeUrl: string
  dedupKey: string
}

/** Résultat d'un passage : e-mails mis en file, par étape. */
export type LifecycleSentCounts<TStep extends string> = Record<TStep, number>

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

export interface NotificationDigestEmailParams extends NamedRecipient, Branded, Unsubscribable {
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
