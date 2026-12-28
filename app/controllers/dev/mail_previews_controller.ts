import edge from 'edge.js'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import FleetDigestMailService from '#services/fleet_digest_mail_service'
import * as account from '#services/email/account_email_templates'
import * as billing from '#services/email/billing_email_templates'
import * as lifecycle from '#services/email/lifecycle_email_templates'
import * as notifications from '#services/email/notification_email_templates'
import * as publicForms from '#services/email/public_email_templates'
import * as reminders from '#services/email/reminder_email_templates'
import { formatDateLong } from '#shared/helpers/date_format'
import { formatCurrency } from '#shared/helpers/number_format'
import type { AppLocale } from '#shared/helpers/locale_path'
import type { BrandingEmailParams } from '#shared/types/branding'
import type { CrewCertificationAlert } from '#shared/types/crew'
import type { EmailPreview, LifecycleEmailParams } from '#shared/types/email'
import type { MonthlyFleetReport, WeeklyFleetDigest } from '#shared/types/fleet_digest'
import type { PublicBookingEmailParams } from '#shared/types/public_booking'

const RECIPIENT = { to: 'jean@example.com', name: 'Jean Dupont' }
const ORG_NAME = 'Yacht Club Bordeaux'

/** Marque blanche d'essai : couleur claire, pour vérifier l'encre du bouton. */
const WHITE_LABEL: BrandingEmailParams = {
  appName: 'Ponant Manager',
  primaryColor: '#7fd1ae',
  logoUrl: null,
}

const FAKE_TASKS = [
  { id: 1, title: 'Vidange moteur', boatName: 'Le Téméraire', dueAt: '2026-06-15' },
  { id: 2, title: 'Contrôle des extincteurs', boatName: 'Albatros II', dueAt: null },
]
const FAKE_BOATS = [
  { id: 1, name: 'Le Téméraire' },
  { id: 2, name: 'Albatros II' },
]
const FAKE_PORTS = [
  { id: 1, name: 'Port de La Rochelle' },
  { id: 2, name: 'Port Vieux-Boucau' },
]
const FAKE_COSTS: [string, number, number][] = [
  ['hull', 900, 1300],
  ['engine', 700, 900],
  ['safety', 250, 350],
  ['electrical', 200, 300],
  ['mooring', 150, 220],
]
const FAKE_CERTIFICATION: CrewCertificationAlert = {
  crewMemberId: 1,
  crewMemberName: 'Camille Martin',
  certificationId: 1,
  type: 'vhf',
  expiresAt: '2026-10-20',
  expiresInDays: 7,
  status: 'expiring_soon',
}
const FAKE_MESSAGE = 'Bonjour,\nNous gérons 12 voiliers à La Rochelle.'

// Rapports de flotte par e-mail (#871).
const ORGANIZATION = { id: 0, name: 'Yacht Club Bordeaux', currency: 'EUR' } as const

const PREVIEW_WEEKLY_DIGEST: WeeklyFleetDigest = {
  organization: ORGANIZATION,
  week: '2026-W42',
  upcoming: { from: '2026-10-12', to: '2026-10-18' },
  past: { from: '2026-10-05', to: '2026-10-11' },
  overdueTasks: {
    total: 7,
    items: [
      { id: 1, title: 'Vidange moteur', boatId: 1, boatName: 'Le Téméraire', dueAt: '2026-10-02' },
      {
        id: 2,
        title: 'Changer les anodes',
        boatId: 2,
        boatName: 'Albatros II',
        dueAt: '2026-10-08',
      },
    ],
  },
  upcomingTasks: {
    total: 1,
    items: [
      {
        id: 3,
        title: 'Révision du gréement',
        boatId: 1,
        boatName: 'Le Téméraire',
        dueAt: '2026-10-15',
      },
    ],
  },
  openIncidents: {
    total: 1,
    items: [
      {
        id: 4,
        boatId: 2,
        boatName: 'Albatros II',
        type: 'collision',
        status: 'open',
        occurredAt: '2026-10-09',
      },
    ],
  },
  expiring: {
    total: 2,
    items: [
      {
        kind: 'document',
        id: 5,
        boatId: 1,
        boatName: 'Le Téméraire',
        type: 'insurance',
        customLabel: null,
        expiresAt: '2026-10-20',
        expired: false,
      },
      {
        kind: 'safety_equipment',
        id: 6,
        boatId: 2,
        boatName: 'Albatros II',
        type: 'flare',
        customLabel: null,
        expiresAt: '2026-10-01',
        expired: true,
      },
    ],
  },
  reservations: {
    total: 1,
    items: [
      {
        id: 7,
        boatId: 1,
        boatName: 'Le Téméraire',
        clientName: 'Camille Martin',
        startsAt: '2026-10-16',
        endsAt: '2026-10-18',
        status: 'confirmed',
      },
    ],
  },
  expenses: {
    maintenance: 420,
    fuel: 185.5,
    documents: 0,
    port: 90,
    equipment: 0,
    entries: 0,
    total: 695.5,
  },
  overdueInvoices: {
    total: 1,
    items: [
      {
        id: 8,
        number: 'F-2026-0042',
        clientName: 'Camille Martin',
        total: 1250,
        dueAt: '2026-10-01',
      },
    ],
  },
}

const PREVIEW_MONTHLY_REPORT: MonthlyFleetReport = {
  organization: ORGANIZATION,
  month: '2026-09',
  period: { preset: 'month', from: '2026-09-01', to: '2026-09-30', days: 30 },
  costs: {
    maintenance: 1840,
    fuel: 620,
    documents: 0,
    port: 450,
    equipment: 310,
    entries: 75,
    total: 3295,
  },
  previousCosts: 2710,
  topCategories: [
    { category: 'maintenance', amount: 1840 },
    { category: 'fuel', amount: 620 },
    { category: 'port', amount: 450 },
  ],
  engineHours: 64.5,
  distanceNm: 412,
  maintenance: { planned: 6, completed: 5, performed: 9 },
  rental: { revenue: 8400, rentalDays: 31, occupancyRate: 52 },
  boats: [
    {
      boatId: 1,
      boatName: 'Le Téméraire',
      costs: 2100,
      engineHours: 40,
      rentalRevenue: 5200,
      occupancyRate: 60,
    },
    {
      boatId: 2,
      boatName: 'Albatros II',
      costs: 1195,
      engineHours: 24.5,
      rentalRevenue: 3200,
      occupancyRate: 43,
    },
  ],
}

async function html(rendered: Promise<{ html: string }>): Promise<string> {
  const email = await rendered
  return email.html
}
const appUrl = () => env.get('APP_URL')
const unsubscribeUrl = () => `${appUrl()}/notifications/unsubscribe/preview`

function simulatorPreviews(locale: AppLocale): Record<string, EmailPreview> {
  const i18n = i18nManager.locale(locale)
  const money = (amount: number) => formatCurrency(amount, locale, { fractionDigits: 0 })
  const links = {
    signupUrl: `${appUrl()}/signup`,
    unsubscribeUrl: `${appUrl()}/${locale}/simulator/unsubscribe/preview`,
  }
  const totals = { min: money(2200), max: money(3070) }
  const tips = ['1', '2', '3'].map((n) => ({
    title: i18n.t(`marketing.emails.nurturingD3.tips.${n}.title`),
    body: i18n.t(`marketing.emails.nurturingD3.tips.${n}.body`),
  }))
  return {
    [`simulator-report-${locale}`]: () =>
      edge.render('emails/simulator_report', {
        i18n,
        categories: FAKE_COSTS.map(([key, min, max]) => ({
          label: i18n.t(`marketing.emails.simulatorReport.categories.${key}`),
          minFormatted: money(min),
          maxFormatted: money(max),
        })),
        totalMinFormatted: totals.min,
        totalMaxFormatted: totals.max,
        confirmUrl: `${appUrl()}/${locale}/simulator/confirm/preview`,
        ...links,
      }),
    [`simulator-report-account-${locale}`]: () =>
      edge.render('emails/simulator_report', {
        i18n,
        categories: [],
        totalMinFormatted: totals.min,
        totalMaxFormatted: totals.max,
        ...links,
        hasAccount: true,
        unsubscribeUrl: null,
      }),
    [`nurturing-d3-${locale}`]: () => edge.render('emails/nurturing_d3', { i18n, tips, ...links }),
    [`nurturing-d7-${locale}`]: () =>
      edge.render('emails/nurturing_d7', {
        i18n,
        totalMin: totals.min,
        totalMax: totals.max,
        ...links,
      }),
  }
}

/** E-mails dont le rendu vit dans un job (PDF joint) : variables factices. */
function documentPreviews(): Record<string, EmailPreview> {
  const i18n = i18nManager.locale('fr')
  const reminder = {
    number: 'F-2026-0042',
    dueDate: '1 octobre 2026',
    amount: '1 250,00 €',
    orgName: ORG_NAME,
  }
  return {
    'invoice': (branding) =>
      edge.render('emails/invoice', {
        i18n,
        branding,
        invoiceNumber: reminder.number,
        kindLabel: i18n.t('invoices.email.kind.invoice'),
        KindLabel: i18n.t('invoices.email.kindTitle.invoice'),
        totalFormatted: reminder.amount,
        orgName: ORG_NAME,
        paymentUrl: 'https://fleetai.fr/pay/preview',
      }),
    'invoice-reminder': (branding) =>
      edge.render('emails/invoice_reminder', {
        i18n,
        branding,
        tier: 2,
        params: reminder,
        messageLines: ['Vous pouvez aussi régler par virement.'],
        penaltyLines: ['Pénalités de retard : trois fois le taux légal.'],
        paymentUrl: 'https://fleetai.fr/pay/preview',
      }),
    'rental-contract': (branding) =>
      edge.render('emails/rental_contract', {
        i18n,
        branding,
        boatName: 'Le Téméraire',
        orgName: ORG_NAME,
      }),
    'inspection': (branding) =>
      edge.render('emails/inspection', {
        i18n,
        branding,
        boatName: 'Le Téméraire',
        kind: 'départ',
        orgName: ORG_NAME,
      }),
  }
}

/** Un aperçu par e-mail, dans l'ordre de la liste. */
const PREVIEWS: Record<string, EmailPreview> = {
  'welcome': () => html(account.renderWelcome(RECIPIENT)),
  'email-verification': () =>
    html(
      account.renderEmailVerification({
        to: RECIPIENT.to,
        verificationUrl: 'https://fleetai.fr/verify-email?token=preview',
      })
    ),
  'password-reset': () =>
    html(
      account.renderPasswordReset({
        to: RECIPIENT.to,
        resetUrl: 'https://fleetai.fr/reset?token=preview',
      })
    ),
  'invitation': (branding) => html(account.renderInvitation(invitation(branding))),
  'invitation-owner-fr': () => html(account.renderInvitation(invitation(null, 'fr'))),
  'invitation-owner-en': () => html(account.renderInvitation(invitation(null, 'en'))),
  'two-factor': () =>
    html(account.renderTwoFactorChanged({ ...RECIPIENT, locale: 'fr', event: 'enabled' })),
  'new-login': () =>
    html(
      account.renderNewLogin({
        ...RECIPIENT,
        locale: 'fr',
        device: { browser: 'Firefox', os: 'macOS' },
        ipAddress: '203.0.113.7',
      })
    ),
  'deletion-account': () =>
    html(
      account.renderDeletionScheduled({
        ...RECIPIENT,
        kind: 'account',
        locale: 'fr',
        purgeAt: DateTime.fromISO('2026-11-01'),
      })
    ),
  'storage-quota-80': () => html(billing.renderStorageQuotaWarning(quota(80))),
  'storage-quota-100': () => html(billing.renderStorageQuotaWarning(quota(100))),
  'ai-token-quota-100': () => html(billing.renderAiTokenQuotaWarning(quota(100))),
  'plan-downgrade': () =>
    html(
      billing.renderPlanDowngrade({
        ...RECIPIENT,
        orgName: ORG_NAME,
        orgId: 0,
        fromPlan: 'enterprise',
        toPlan: 'pro',
      })
    ),
  'module-deactivated': () =>
    html(
      billing.renderModuleDeactivated({
        ...RECIPIENT,
        orgName: ORG_NAME,
        orgId: 0,
        module: 'charter',
        moduleName: 'Location',
      })
    ),
  'free-period-ending': () =>
    html(
      billing.renderFreePeriodEnding({
        ...RECIPIENT,
        locale: 'fr',
        orgName: ORG_NAME,
        subscriptionId: 0,
        endsAt: '2026-11-01',
      })
    ),
  'reminder-incomplete-boats': (branding) =>
    html(
      reminders.renderReminderIncompleteBoats({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        boats: FAKE_BOATS,
        branding,
      })
    ),
  'reminder-incomplete-ports': (branding) =>
    html(
      reminders.renderReminderIncompletePorts({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        ports: FAKE_PORTS,
        branding,
      })
    ),
  'reminder-overdue-tasks': (branding) =>
    html(
      reminders.renderReminderOverdueTasks({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        tasks: FAKE_TASKS,
        branding,
      })
    ),
  'reminder-engine-tasks': (branding) =>
    html(
      reminders.renderReminderEngineTasks({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        tasks: FAKE_TASKS,
        branding,
      })
    ),
  'reminder-boat-check-tasks': (branding) =>
    html(
      reminders.renderReminderBoatCheckTasks({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        tasks: FAKE_TASKS,
        branding,
      })
    ),
  'reminder-document-expiry': (branding) =>
    html(
      reminders.renderReminderDocumentExpiry({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        branding,
        daysLabel: '7',
        documents: [
          {
            id: 1,
            boatName: 'Le Téméraire',
            documentType: 'insurance',
            customTypeLabel: null,
            expiresAt: '2026-10-20',
            daysUntilExpiry: 5,
          },
        ],
      })
    ),
  'reminder-crew-certification': (branding) =>
    html(
      reminders.renderReminderCrewCertificationExpiry({
        ...RECIPIENT,
        unsubscribeUrl: unsubscribeUrl(),
        locale: 'fr',
        branding,
        certifications: [FAKE_CERTIFICATION],
      })
    ),
  'notification': (branding) =>
    html(
      notifications.renderNotification({
        ...RECIPIENT,
        notificationId: 0,
        locale: 'fr',
        branding,
        title: 'Vidange moteur en retard',
        body: 'Le Téméraire : échéance dépassée depuis 3 jours.',
        actionUrl: '/maintenance',
        unsubscribeUrl: unsubscribeUrl(),
      })
    ),
  'notification-digest': (branding) =>
    html(
      notifications.renderNotificationDigest({
        unsubscribeUrl: unsubscribeUrl(),
        ...RECIPIENT,
        userId: 0,
        locale: 'fr',
        branding,
        date: '2026-10-12',
        entries: [
          {
            title: 'Vidange moteur en retard',
            body: 'Le Téméraire : échéance dépassée depuis 3 jours.',
            actionUrl: '/maintenance',
          },
          { title: 'Nouvelle réservation', body: null, actionUrl: null },
        ],
      })
    ),
  'public-booking-alert': (branding) =>
    html(publicForms.renderPublicBooking(booking('alert', branding))),
  'public-booking-confirmed': (branding) =>
    html(publicForms.renderPublicBooking(booking('confirmed', branding))),
  'contact-ack': () =>
    html(
      publicForms.renderContactMessageAck({
        to: RECIPIENT.to,
        messageId: '0',
        firstName: 'Jean',
        message: FAKE_MESSAGE,
        locale: 'fr',
      })
    ),
  'contact-notification': () =>
    html(
      publicForms.renderContactMessageNotification({
        to: RECIPIENT.to,
        messageId: '0',
        subjectLabel: 'Démo',
        fullName: RECIPIENT.name,
        email: RECIPIENT.to,
        organization: ORG_NAME,
        fleetSize: '10-20',
        message: FAKE_MESSAGE,
        locale: 'fr',
      })
    ),
}

function invitation(branding: BrandingEmailParams | null, locale?: AppLocale) {
  return {
    to: 'responsable@example.com',
    organizationId: 0,
    inviterName: 'Marie Martin',
    orgName: ORG_NAME,
    acceptUrl: 'https://fleetai.fr/invitations/accept?token=preview',
    locale,
    branding,
  }
}

function quota(percent: number) {
  return { ...RECIPIENT, percent, orgName: ORG_NAME, correlationSuffix: 'preview' }
}

function booking(
  kind: 'alert' | 'confirmed',
  branding: BrandingEmailParams | null
): PublicBookingEmailParams {
  return {
    kind,
    to: RECIPIENT.to,
    locale: 'fr',
    branding,
    organizationId: 0,
    reservationId: 0,
    orgName: ORG_NAME,
    boatName: 'Le Téméraire',
    clientName: 'Camille Martin',
    clientEmail: 'camille@example.com',
    clientPhone: null,
    startsOn: '2026-10-16',
    endsOn: '2026-10-18',
    total: 640,
    currency: 'EUR',
    message: 'Arrivée prévue vers 10 h.',
    actionPath: '/reservations',
  }
}

@inject()
export default class MailPreviewsController {
  constructor(private fleetDigestMail: FleetDigestMailService) {}

  #previews(): Record<string, EmailPreview> {
    const digest = (locale: AppLocale, branding: BrandingEmailParams | null) => ({
      ...RECIPIENT,
      locale,
      branding,
      unsubscribeUrl: `${appUrl()}/reports/digest/unsubscribe/preview`,
    })
    const reports = Object.fromEntries(
      (['fr', 'en'] as const).flatMap((locale): [string, EmailPreview][] => [
        [
          `fleet-weekly-digest-${locale}`,
          (branding) =>
            html(
              this.fleetDigestMail.renderWeekly(PREVIEW_WEEKLY_DIGEST, digest(locale, branding))
            ),
        ],
        [
          `fleet-monthly-report-${locale}`,
          (branding) =>
            html(
              this.fleetDigestMail.renderMonthly(PREVIEW_MONTHLY_REPORT, digest(locale, branding))
            ),
        ],
      ])
    )
    return {
      ...PREVIEWS,
      ...documentPreviews(),
      ...reports,
      ...this.#lifecyclePreviews('fr'),
      ...this.#lifecyclePreviews('en'),
      ...simulatorPreviews('fr'),
      ...simulatorPreviews('en'),
    }
  }

  /** Conseils et relances (#1318) ; l'inactivité avec et sans contenu de flotte. */
  #lifecyclePreviews(locale: AppLocale): Record<string, EmailPreview> {
    const { overdueTasks, expiring, reservations } = PREVIEW_WEEKLY_DIGEST
    const sections = this.fleetDigestMail.attentionSections(
      { overdueTasks, expiring, reservations },
      locale
    )
    const preview =
      (message: LifecycleEmailParams['message'], ctaPath: string, withSections = false) =>
      (branding: BrandingEmailParams | null) =>
        html(
          lifecycle.renderLifecycle({
            ...RECIPIENT,
            locale,
            branding,
            organizationId: 0,
            orgName: ORG_NAME,
            message,
            values: {
              count: 1,
              boatName: 'Le Téméraire',
              date: formatDateLong('2026-09-28', locale),
            },
            sections: withSections ? sections : [],
            ctaPath,
            unsubscribeUrl: `${appUrl()}/emails/lifecycle/unsubscribe/preview`,
            dedupKey: 'preview',
          })
        )
    return {
      [`lifecycle-add-boat-${locale}`]: preview('addBoat', '/boats/new'),
      [`lifecycle-plan-maintenance-${locale}`]: preview('planMaintenance', '/boats/1'),
      [`lifecycle-add-boat-reminder-${locale}`]: preview('addBoatReminder', '/boats/new'),
      [`lifecycle-invite-team-${locale}`]: preview('inviteTeam', '/organization/members'),
      [`lifecycle-inactive-14-${locale}`]: preview('inactive14', '/dashboard', true),
      [`lifecycle-inactive-14-empty-${locale}`]: preview('inactive14', '/dashboard'),
      [`lifecycle-inactive-30-${locale}`]: preview('inactive30', '/dashboard', true),
      [`lifecycle-inactive-30-empty-${locale}`]: preview('inactive30', '/dashboard'),
      [`lifecycle-inactive-60-${locale}`]: preview('inactive60', '/dashboard', true),
      [`lifecycle-inactive-60-empty-${locale}`]: preview('inactive60', '/dashboard'),
    }
  }

  index({ response }: HttpContext) {
    const links = Object.keys(this.#previews())
      .map(
        (name) =>
          `<li><a href="/dev/mails/${name}">${name}</a> · <a href="/dev/mails/${name}?brand=1">marque blanche</a></li>`
      )
      .join('')

    return response.header('Content-Type', 'text/html').send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Dev — Aperçu des e-mails</title>
</head>
<body>
  <h1>Aperçu des e-mails</h1>
  <p>Développement uniquement. La marque blanche ne change que les e-mails d'organisation.</p>
  <ul>${links}</ul>
</body>
</html>`)
  }

  /** `?brand=1` : la même page avec la marque blanche d'essai. */
  async show({ params, request, response }: HttpContext) {
    const name = String(params.name)
    const previews = this.#previews()
    if (!Object.hasOwn(previews, name)) {
      return response.status(404).send('Aperçu introuvable.')
    }

    const branding = request.input('brand') ? WHITE_LABEL : null
    return response.header('Content-Type', 'text/html').send(await previews[name](branding))
  }
}
