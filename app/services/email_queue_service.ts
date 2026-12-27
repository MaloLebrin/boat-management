import { inject } from '@adonisjs/core'
import SendEmail, { type SendEmailPayload } from '#jobs/send_email'
import QueueDedupService, { type EnqueueUniqueResult } from '#services/queue_dedup_service'
import DemoMailGuardService from '#services/demo_mail_guard_service'
import FleetDigestMailService from '#services/fleet_digest_mail_service'
import * as account from '#services/email/account_email_templates'
import * as lifecycle from '#services/email/lifecycle_email_templates'
import * as reminders from '#services/email/reminder_email_templates'
import * as billing from '#services/email/billing_email_templates'
import * as publicForms from '#services/email/public_email_templates'
import * as notifications from '#services/email/notification_email_templates'
import type { PublicBookingEmailParams } from '#shared/types/public_booking'
import type { SendMonthlyFleetReportPayload } from '#shared/types/fleet_digest'
import type {
  ContactMessageAckEmailParams,
  ContactMessageNotificationEmailParams,
  DedicatedEmailJob,
  FreePeriodEndingEmailParams,
  DeletionScheduledEmailParams,
  EmailVerificationEmailParams,
  InspectionEmailParams,
  InvitationEmailParams,
  InvoiceEmailParams,
  InvoiceReminderEmailParams,
  LifecycleEmailParams,
  ModuleDeactivatedEmailParams,
  MonthlyFleetReportEmailParams,
  NewLoginEmailParams,
  NotificationDigestEmailParams,
  NotificationEmailParams,
  PasswordResetEmailParams,
  PlanDowngradeEmailParams,
  QuotaWarningEmailParams,
  RenderedEmail,
  ReminderCrewCertificationExpiryEmailParams,
  ReminderDocumentExpiryEmailParams,
  ReminderIncompleteBoatsEmailParams,
  ReminderIncompletePortsEmailParams,
  ReminderTasksEmailParams,
  RentalContractEmailParams,
  TwoFactorChangedEmailParams,
  WeeklyFleetDigestEmailParams,
  WelcomeEmailParams,
} from '#shared/types/email'

/**
 * Façade de mise en file des e-mails (#1067). Le rendu vit dans un module de
 * gabarits par domaine (`app/services/email/*_email_templates.ts`) ; ce
 * service ne fait que pousser le résultat dans la file `emails`, avec sa clé
 * de déduplication. Les envois qui ont leur propre job (facture, relance,
 * contrat, état des lieux, rapport mensuel) y sont dispatchés directement.
 *
 * Tout envoi passe par `DemoMailGuardService` : rien ne part vers le compte
 * démo, ni depuis l'organisation démo (l'`organizationId` des envois émis au
 * nom d'une organisation).
 */
@inject()
export default class EmailQueueService {
  constructor(
    private dedup: QueueDedupService,
    private fleetDigestMail: FleetDigestMailService,
    private demoGuard: DemoMailGuardService
  ) {}

  /**
   * Toute notification `SendEmail` passe ici : clé de déduplication dérivée
   * du payload (`correlationId` sinon empreinte sujet + texte), file
   * `emails`, dispatch du job. Les envois qui ont leur propre job (facture,
   * contrat de location) gardent leur clé horodatée et passent par
   * `#enqueueJob`. `dedupKey` remplace la clé dérivée quand l'unicité porte
   * sur la personne et non sur son adresse (relances, #1318).
   */
  async #enqueue(
    partialPayload: Omit<SendEmailPayload, 'dedupKey'>,
    organizationId?: number,
    dedupKey?: string
  ): Promise<EnqueueUniqueResult> {
    const key = dedupKey ?? SendEmail.dedupKey(partialPayload)
    if (!(await this.demoGuard.allows({ to: partialPayload.to, organizationId }))) {
      return { enqueued: false, key }
    }

    const payload: SendEmailPayload = { ...partialPayload, dedupKey: key }

    return this.dedup.enqueueUnique({
      key,
      jobName: SendEmail.name,
      queue: 'emails',
      payload,
      dispatch: async (p) => {
        await SendEmail.dispatch(p)
      },
    })
  }

  async #send(rendering: Promise<RenderedEmail>, organizationId?: number): Promise<void> {
    const rendered = await rendering
    await this.#enqueue(rendered, organizationId)
  }

  /** Envoi porté par son propre job ; la clé est celle du payload. */
  async #enqueueJob<TPayload extends { dedupKey: string; to: string }>(
    job: DedicatedEmailJob<TPayload>,
    payload: TPayload,
    organizationId: number
  ): Promise<EnqueueUniqueResult> {
    if (!(await this.demoGuard.allows({ to: payload.to, organizationId }))) {
      return { enqueued: false, key: payload.dedupKey }
    }
    return this.dedup.enqueueUnique({
      key: payload.dedupKey,
      jobName: job.name,
      queue: 'emails',
      payload,
      dispatch: async (p) => {
        await job.dispatch(p)
      },
    })
  }

  // — Compte et équipe —

  sendWelcome(params: WelcomeEmailParams) {
    return this.#send(account.renderWelcome(params))
  }

  sendPasswordReset(params: PasswordResetEmailParams) {
    return this.#send(account.renderPasswordReset(params))
  }

  sendEmailVerification(params: EmailVerificationEmailParams) {
    return this.#send(account.renderEmailVerification(params))
  }

  sendTwoFactorChanged(params: TwoFactorChangedEmailParams) {
    return this.#send(account.renderTwoFactorChanged(params))
  }

  sendNewLogin(params: NewLoginEmailParams) {
    return this.#send(account.renderNewLogin(params))
  }

  sendDeletionScheduled(params: DeletionScheduledEmailParams) {
    return this.#send(account.renderDeletionScheduled(params))
  }

  sendInvitation(params: InvitationEmailParams) {
    return this.#send(account.renderInvitation(params), params.organizationId)
  }

  // — Rappels —

  sendReminderIncompleteBoats(params: ReminderIncompleteBoatsEmailParams) {
    return this.#send(reminders.renderReminderIncompleteBoats(params))
  }

  sendReminderIncompletePorts(params: ReminderIncompletePortsEmailParams) {
    return this.#send(reminders.renderReminderIncompletePorts(params))
  }

  sendReminderOverdueTasks(params: ReminderTasksEmailParams) {
    return this.#send(reminders.renderReminderOverdueTasks(params))
  }

  sendReminderEngineTasks(params: ReminderTasksEmailParams) {
    return this.#send(reminders.renderReminderEngineTasks(params))
  }

  sendReminderBoatCheckTasks(params: ReminderTasksEmailParams) {
    return this.#send(reminders.renderReminderBoatCheckTasks(params))
  }

  sendReminderDocumentExpiry(params: ReminderDocumentExpiryEmailParams) {
    return this.#send(reminders.renderReminderDocumentExpiry(params))
  }

  sendReminderCrewCertificationExpiry(params: ReminderCrewCertificationExpiryEmailParams) {
    return this.#send(reminders.renderReminderCrewCertificationExpiry(params))
  }

  // — Conseils et relances —

  /** Une étape des séries de `LifecycleEmailService` (#1318), une fois par clé. */
  async sendLifecycle(params: LifecycleEmailParams): Promise<EnqueueUniqueResult> {
    const rendered = await lifecycle.renderLifecycle(params)
    return this.#enqueue(rendered, params.organizationId, params.dedupKey)
  }

  // — Abonnement et quotas —

  sendStorageQuotaWarning(params: QuotaWarningEmailParams) {
    return this.#send(billing.renderStorageQuotaWarning(params))
  }

  sendAiTokenQuotaWarning(params: QuotaWarningEmailParams) {
    return this.#send(billing.renderAiTokenQuotaWarning(params))
  }

  sendPlanDowngradeNotification(params: PlanDowngradeEmailParams) {
    return this.#send(billing.renderPlanDowngrade(params))
  }

  sendModuleDeactivatedNotification(params: ModuleDeactivatedEmailParams) {
    return this.#send(billing.renderModuleDeactivated(params))
  }

  sendFreePeriodEnding(params: FreePeriodEndingEmailParams) {
    return this.#send(billing.renderFreePeriodEnding(params))
  }

  // — Formulaires publics —

  sendContactMessageNotification(params: ContactMessageNotificationEmailParams) {
    return this.#send(publicForms.renderContactMessageNotification(params))
  }

  sendContactMessageAck(params: ContactMessageAckEmailParams) {
    return this.#send(publicForms.renderContactMessageAck(params))
  }

  sendPublicBookingEmail(params: PublicBookingEmailParams) {
    return this.#send(publicForms.renderPublicBooking(params), params.organizationId)
  }

  // — Notifications —

  sendNotification(params: NotificationEmailParams) {
    return this.#send(notifications.renderNotification(params))
  }

  sendNotificationDigest(params: NotificationDigestEmailParams) {
    return this.#send(notifications.renderNotificationDigest(params))
  }

  // — Envois portés par leur propre job —

  async sendInvoice(params: InvoiceEmailParams): Promise<void> {
    // Use a unique key per send to allow resends (includes timestamp component)
    const dedupKey = `invoice:${params.organizationId}:${params.invoiceId}:${Date.now()}`

    const payload = {
      invoiceId: params.invoiceId,
      organizationId: params.organizationId,
      to: params.to,
      locale: params.locale,
      dedupKey,
    }

    const { default: SendInvoiceEmail } = await import('#jobs/send_invoice_email')
    await this.#enqueueJob(SendInvoiceEmail, payload, params.organizationId)
  }

  /**
   * Relance d'une facture en retard (#878). La clé est fournie par l'appelant :
   * `invoice_reminder:<id>:<palier>` pour le job quotidien (un palier ne part
   * qu'une fois), horodatée pour une relance manuelle.
   */
  async sendInvoiceReminder(params: InvoiceReminderEmailParams) {
    const payload = {
      invoiceId: params.invoiceId,
      organizationId: params.organizationId,
      to: params.to,
      locale: params.locale,
      tier: params.tier,
      dedupKey: params.dedupKey,
    }

    const { default: SendInvoiceReminderEmail } = await import('#jobs/send_invoice_reminder_email')
    return this.#enqueueJob(SendInvoiceReminderEmail, payload, params.organizationId)
  }

  async sendRentalContract(params: RentalContractEmailParams): Promise<void> {
    // Use a unique key per send to allow resends (includes timestamp component)
    const dedupKey = `rental-contract:${params.organizationId}:${params.contractId}:${Date.now()}`

    const payload = {
      contractId: params.contractId,
      organizationId: params.organizationId,
      to: params.to,
      locale: params.locale,
      dedupKey,
    }

    const { default: SendRentalContractEmail } = await import('#jobs/send_rental_contract_email')
    await this.#enqueueJob(SendRentalContractEmail, payload, params.organizationId)
  }

  /** PDF d'état des lieux signé envoyé au client (#889) — renvoi possible. */
  async sendInspection(params: InspectionEmailParams): Promise<void> {
    const dedupKey = `inspection:${params.organizationId}:${params.inspectionId}:${Date.now()}`

    const payload = { ...params, dedupKey }

    const { default: SendInspectionEmail } = await import('#jobs/send_inspection_email')
    await this.#enqueueJob(SendInspectionEmail, payload, params.organizationId)
  }

  // — Rapports de flotte —

  /**
   * Synthèse hebdomadaire de flotte (#871), déjà taillée au rôle du
   * destinataire. La clé (destinataire, organisation, semaine ISO) empêche
   * un second envoi si le cron repasse dans la semaine.
   */
  async sendWeeklyFleetDigest(params: WeeklyFleetDigestEmailParams): Promise<void> {
    const { subject, text, html } = await this.fleetDigestMail.renderWeekly(params.digest, params)
    await this.#enqueue(
      {
        to: params.to,
        subject,
        text,
        html,
        correlationId: `fleet-digest:weekly:${params.digest.organization.id}:${params.digest.week}`,
        listUnsubscribeUrl: params.unsubscribeUrl ?? undefined,
      },
      params.digest.organization.id
    )
  }

  /**
   * Rapport mensuel de flotte (#871) : son propre job, qui rend l'e-mail et
   * génère le PDF joint à l'exécution. Une clé par (organisation, mois,
   * destinataire) : un rapport ne part qu'une fois.
   */
  async sendMonthlyFleetReport(
    params: MonthlyFleetReportEmailParams
  ): Promise<EnqueueUniqueResult> {
    const dedupKey = `fleet-report:monthly:${params.report.organization.id}:${params.report.month}:${params.userId}`
    const payload: SendMonthlyFleetReportPayload = { ...params, dedupKey }

    const { default: SendMonthlyFleetReportEmail } =
      await import('#jobs/send_monthly_fleet_report_email')
    return this.#enqueueJob(SendMonthlyFleetReportEmail, payload, params.report.organization.id)
  }
}
