import Subscription from '#models/subscription'
import User from '#models/user'
import { BrandingService } from '#services/branding_service'
import EmailQueueService from '#services/email_queue_service'
import NotificationAudienceService from '#services/notification_audience_service'
import NotificationPreferenceService from '#services/notification_preference_service'
import NotificationService from '#services/notification_service'
import { subscriptionFreePeriodEnd } from '#transformers/subscription_transformer'
import { formatDateLong } from '#shared/helpers/date_format'
import { FREE_PERIOD_REMINDER_DAYS } from '#shared/helpers/free_period'
import { toAppLocale } from '#shared/helpers/locale_path'
import type {
  FreePeriodReminderCandidate,
  FreePeriodReminderRunResult,
} from '#shared/types/billing'
import type { NotificationType } from '#shared/types/notification'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const NOTIFICATION_TYPE: NotificationType = 'plan.free_period_ending'

/**
 * Rappel J-7 de la fin d'une période offerte sans moyen de paiement (#1144).
 *
 * À la fin de la remise, Stripe facture ; sans carte, la facture échoue,
 * l'abonnement passe en `past_due` puis Stripe l'annule après ses relances, et
 * `customer.subscription.deleted` ramène l'organisation au plan gratuit. Ce
 * rappel prévient les personnes qui gèrent la facturation avant que ça arrive.
 *
 * **Une seule fois par période offerte** : `free_period_reminded_for` reçoit la
 * fin de la période rappelée, par une écriture conditionnelle qui tranche entre
 * deux passages concurrents. Une nouvelle période (autre date de fin) rouvre le
 * rappel. Le rappel est réservé **avant** l'envoi : un échec d'envoi perd ce
 * rappel-là plutôt que d'en envoyer deux.
 */
@inject()
export default class FreePeriodReminderService {
  constructor(
    private audience: NotificationAudienceService,
    private notifications: NotificationService,
    private preferences: NotificationPreferenceService,
    private emailQueue: EmailQueueService,
    private branding: BrandingService
  ) {}

  async runDaily(now: DateTime = DateTime.now()): Promise<FreePeriodReminderRunResult> {
    const candidates = await this.dueCandidates(now)
    const result: FreePeriodReminderRunResult = { candidates: candidates.length, reminded: 0 }

    for (const candidate of candidates) {
      try {
        if (!(await this.claim(candidate))) continue
        await this.remind(candidate)
        result.reminded++
      } catch (error) {
        logger.error(
          { err: error, subscriptionId: candidate.subscriptionId },
          'Free period reminder failed'
        )
      }
    }
    return result
  }

  /**
   * Périodes offertes qui finissent dans les {@link FREE_PERIOD_REMINDER_DAYS}
   * jours, sans moyen de paiement ni rappel déjà envoyé. La fenêtre couvre
   * toute la semaine, pas le seul septième jour : un passage manqué (panne,
   * déploiement) rattrape le rappel le lendemain. Une fin d'abonnement déjà
   * programmée (`cancel_at_period_end`, suppression de l'organisation) n'a rien
   * à rappeler.
   */
  async dueCandidates(now: DateTime = DateTime.now()): Promise<FreePeriodReminderCandidate[]> {
    const rows = await Subscription.query()
      .select('id', 'organizationId', 'status', 'discountPercentOff', 'discountDuration')
      .select('discountEnd')
      .whereIn('status', ['active', 'trialing'])
      .where('discountPercentOff', '>=', 100)
      .where('discountDuration', 'repeating')
      .where('hasPaymentMethod', false)
      .where('cancelAtPeriodEnd', false)
      .where('discountEnd', '>', now.toSQL()!)
      .where('discountEnd', '<=', now.plus({ days: FREE_PERIOD_REMINDER_DAYS }).toSQL()!)
      .where((query) =>
        query
          .whereNull('freePeriodRemindedFor')
          .orWhereRaw('free_period_reminded_for <> discount_end')
      )
      .orderBy('id', 'asc')

    return rows.flatMap((sub) => {
      const endsAt = subscriptionFreePeriodEnd(sub, now.toJSDate())
      return endsAt ? [{ subscriptionId: sub.id, organizationId: sub.organizationId, endsAt }] : []
    })
  }

  /** Réserve le rappel de cette période ; `false` s'il est déjà parti. */
  private async claim(candidate: FreePeriodReminderCandidate): Promise<boolean> {
    const result = await db.rawQuery<{ rows: Array<{ id: number }> }>(
      `update subscriptions
          set free_period_reminded_for = discount_end, updated_at = now()
        where id = ?
          and has_payment_method = false
          and (free_period_reminded_for is null or free_period_reminded_for <> discount_end)
        returning id`,
      [candidate.subscriptionId]
    )
    return result.rows.length > 0
  }

  private async remind(candidate: FreePeriodReminderCandidate): Promise<void> {
    const sub = await Subscription.query()
      .select('id', 'organizationId')
      .where('id', candidate.subscriptionId)
      .preload('organization')
      .firstOrFail()
    const org = sub.organization
    const members = await this.audience.billingManagersOf(org.id)
    if (members.length === 0) return

    const users = await User.query()
      .select('id', 'email', 'fullName', 'locale')
      .whereIn(
        'id',
        members.map((m) => m.userId)
      )
    const branding = this.branding.toEmailParams(org)

    for (const user of users) {
      const i18n = i18nManager.locale(toAppLocale(user.locale))
      const values = { date: formatDateLong(candidate.endsAt, i18n.locale), orgName: org.name }

      await this.notifications.create({
        userId: user.id,
        organizationId: org.id,
        type: NOTIFICATION_TYPE,
        severity: 'warning',
        title: i18n.t('notifications.messages.plan.free_period_ending.title', values),
        body: i18n.t('notifications.messages.plan.free_period_ending.body', values),
        actionUrl: '/settings/billing',
        metadata: { subscriptionId: candidate.subscriptionId, endsAt: candidate.endsAt },
      })

      // Un seul e-mail par personne : si elle reçoit déjà les e-mails de la
      // famille « facturation » (#888), la notification vient de partir par
      // ce canal (tout de suite ou dans son résumé). Sinon, l'avis part quand
      // même : perdre son plan faute de carte ne peut pas dépendre d'une case
      // qui n'est jamais cochée d'office.
      const channels = await this.preferences.channelsFor(user.id, org.id, NOTIFICATION_TYPE)
      if (channels.email) continue

      await this.emailQueue.sendFreePeriodEnding({
        to: user.email,
        name: user.fullName,
        locale: user.locale,
        orgName: org.name,
        subscriptionId: candidate.subscriptionId,
        endsAt: candidate.endsAt,
        branding,
      })
    }
  }
}
