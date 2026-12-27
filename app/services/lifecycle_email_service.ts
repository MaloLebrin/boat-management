import Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OrganizationInvitation from '#models/organization_invitation'
import User from '#models/user'
import { BrandingService } from '#services/branding_service'
import EmailQueueService from '#services/email_queue_service'
import FleetDigestMailService from '#services/fleet_digest_mail_service'
import FleetDigestService from '#services/fleet_digest_service'
import NotificationPreferenceService from '#services/notification_preference_service'
import QueueDedupService from '#services/queue_dedup_service'
import QuotaService from '#services/quota_service'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import { INACTIVITY_WINDOWS, ONBOARDING_WINDOWS } from '#shared/constants/email'
import { formatDateLong } from '#shared/helpers/date_format'
import { scopeFleetAttention } from '#shared/helpers/fleet_digest'
import { toAppLocale } from '#shared/helpers/locale_path'
import type {
  InactivityStep,
  LifecycleEmailParams,
  LifecycleMessage,
  LifecycleSentCounts,
  LifecycleWindow,
  OnboardingStep,
} from '#shared/types/email'
import type { OrgRole } from '#shared/types/organization'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/** Jour civil des étapes : celui du cron (08:00, heure de Paris). */
const TIMEZONE = 'Europe/Paris'

/**
 * Dernière activité : la connexion la plus récente ou la dernière requête d'une
 * session encore ouverte, à défaut l'inscription (`GREATEST` ignore les `NULL`).
 *
 * - La purge des sessions ne trompe pas ce calcul : une ligne disparaît 90 jours
 *   après sa dernière activité (`SESSION_RETENTION_DAYS`), quand la série est
 *   déjà finie.
 * - L'impersonation d'un admin plateforme n'y compte pas : elle n'écrit ni
 *   `last_login_at` ni ligne `user_sessions` pour le compte visé.
 */
const LAST_ACTIVITY_SQL = `GREATEST(
  users.created_at,
  users.last_login_at,
  (SELECT MAX(user_sessions.last_seen_at) FROM user_sessions WHERE user_sessions.user_id = users.id)
)`

/** Ce qui varie d'une étape à l'autre. */
type LifecycleContent = Pick<LifecycleEmailParams, 'message' | 'values' | 'sections' | 'ctaPath'>

const INACTIVITY_MESSAGES: Record<InactivityStep, LifecycleMessage> = {
  d14: 'inactive14',
  d30: 'inactive30',
  d60: 'inactive60',
}

/**
 * Conseils et relances par e-mail (#1318) : trois étapes après l'inscription,
 * trois après une absence. Ce service choisit les destinataires et l'étape ;
 * le rendu vit dans `email/lifecycle_email_templates.ts`.
 *
 * L'étape dépend du seul jour civil et sa clé de déduplication de la seule
 * personne : au plus un e-mail par jour, une fois par étape, quel que soit le
 * nombre d'organisations. L'organisation lue est la courante, celle que le
 * bouton de l'e-mail ouvrira.
 */
@inject()
export default class LifecycleEmailService {
  constructor(
    private emailQueue: EmailQueueService,
    private dedup: QueueDedupService,
    private brandingService: BrandingService,
    private preferences: NotificationPreferenceService,
    private quotaService: QuotaService,
    private fleetDigest: FleetDigestService,
    private fleetDigestMail: FleetDigestMailService
  ) {}

  /** Premiers pas des admins d'organisation, comptés depuis leur inscription. */
  async sendOnboarding(now = DateTime.now()): Promise<LifecycleSentCounts<OnboardingStep>> {
    const sent: LifecycleSentCounts<OnboardingStep> = { d1: 0, d3: 0, d7: 0 }
    const users = await this.#reachableUsers(ONBOARDING_WINDOWS, 'users.created_at', now)

    for (const user of users) {
      if (this.#roleOf(user) !== 'admin') continue
      const step = this.#stepFor(ONBOARDING_WINDOWS, user.createdAt, now)
      if (!step) continue
      const queued = await this.#send(user, `lifecycle:${user.id}:onboarding:${step}`, () =>
        this.#onboardingContent(step, user, now)
      )
      if (queued) sent[step]++
    }

    logger.info({ sent }, 'LifecycleEmailService.sendOnboarding: done')
    return sent
  }

  /**
   * Relances après une absence, tous rôles. La clé porte la date de la dernière
   * activité : un retour suivi d'une nouvelle absence relance la série.
   */
  async sendInactivity(now = DateTime.now()): Promise<LifecycleSentCounts<InactivityStep>> {
    const sent: LifecycleSentCounts<InactivityStep> = { d14: 0, d30: 0, d60: 0 }
    const users = await this.#reachableUsers(INACTIVITY_WINDOWS, LAST_ACTIVITY_SQL, now)

    for (const user of users) {
      const role = this.#roleOf(user)
      if (!role) continue
      const lastActivity = DateTime.fromJSDate(user.$extras.reference_at).setZone(TIMEZONE)
      const step = this.#stepFor(INACTIVITY_WINDOWS, lastActivity, now)
      if (!step) continue
      const key = `lifecycle:${user.id}:inactivity:${step}:${lastActivity.toISODate()}`
      const queued = await this.#send(user, key, () =>
        this.#inactivityContent(step, user, role, lastActivity, now)
      )
      if (queued) sent[step]++
    }

    logger.info({ sent }, 'LifecycleEmailService.sendInactivity: done')
    return sent
  }

  /**
   * Comptes joignables dont la date de référence tombe dans la série : actifs,
   * adresse vérifiée, abonnés, hors démo, sans suppression demandée — ni pour
   * eux, ni pour leur organisation.
   */
  async #reachableUsers(
    windows: readonly LifecycleWindow<string>[],
    referenceSql: string,
    now: DateTime
  ): Promise<User[]> {
    const today = now.setZone(TIMEZONE).startOf('day')
    const oldest = today.minus({ days: windows[windows.length - 1].until - 1 })
    const newest = today.minus({ days: windows[0].from - 1 })

    return User.query()
      .select('id', 'email', 'fullName', 'locale', 'organizationId', 'createdAt')
      .select(db.raw(`${referenceSql} AS reference_at`))
      .whereNull('anonymizedAt')
      .whereNull('suspendedAt')
      .whereNull('deletionRequestedAt')
      .whereNotNull('emailVerifiedAt')
      .where('lifecycleEmails', true)
      .whereNot('email', DEMO_EMAIL)
      .whereRaw(`${referenceSql} >= ?`, [oldest.toJSDate()])
      .whereRaw(`${referenceSql} < ?`, [newest.toJSDate()])
      .whereHas('organization', (query) =>
        query.whereNull('deletionRequestedAt').whereNot('slug', DEMO_ORG_SLUG)
      )
      .preload('organization')
      .preload('memberships', (query) => query.select('id', 'userId', 'organizationId', 'role'))
      .orderBy('id', 'asc')
  }

  /** Rôle dans l'organisation courante, `null` sans adhésion. */
  #roleOf(user: User): OrgRole | null {
    return user.memberships.find((m) => m.organizationId === user.organizationId)?.role ?? null
  }

  /** Étape du jour, en jours civils écoulés depuis `reference`. */
  #stepFor<TStep extends string>(
    windows: readonly LifecycleWindow<TStep>[],
    reference: DateTime,
    now: DateTime
  ): TStep | null {
    const today = now.setZone(TIMEZONE).startOf('day')
    const elapsed = today.diff(reference.setZone(TIMEZONE).startOf('day'), 'days').days
    return windows.find(({ from, until }) => elapsed >= from && elapsed < until)?.step ?? null
  }

  /**
   * Met l'étape en file, si elle n'est pas déjà partie et si elle a quelque
   * chose à dire. Un compte en échec ne prive pas les suivants : l'étape sera
   * retentée au passage du lendemain, dans sa fenêtre.
   */
  async #send(
    user: User,
    dedupKey: string,
    content: () => Promise<LifecycleContent | null>
  ): Promise<boolean> {
    try {
      if (await this.dedup.isClaimed(dedupKey)) return false
      const built = await content()
      if (!built) return false
      const { enqueued } = await this.emailQueue.sendLifecycle({
        ...built,
        to: user.email,
        name: user.fullName,
        locale: user.locale,
        organizationId: user.organization.id,
        orgName: user.organization.name,
        branding: this.brandingService.toEmailParams(user.organization),
        unsubscribeUrl: `${env.get('APP_URL')}/emails/lifecycle/unsubscribe/${this.preferences.lifecycleUnsubscribeToken(user.id)}`,
        dedupKey,
      })
      return enqueued
    } catch (error) {
      logger.error({ err: error, userId: user.id, dedupKey }, 'Lifecycle email failed')
      return false
    }
  }

  async #onboardingContent(
    step: OnboardingStep,
    user: User,
    now: DateTime
  ): Promise<LifecycleContent | null> {
    const org = user.organization
    const boats = await Boat.query()
      .where('organizationId', org.id)
      .select('id', 'name')
      .orderBy('id', 'asc')

    if (boats.length === 0) {
      if (step === 'd3') return null
      const message = step === 'd1' ? 'addBoat' : 'addBoatReminder'
      return { message, values: {}, sections: [], ctaPath: '/boats/new' }
    }

    if (step === 'd3') {
      const boatIds = boats.map((boat) => boat.id)
      const task = await BoatMaintenanceTask.query().whereIn('boatId', boatIds).select('id').first()
      if (task) return null
      return {
        message: 'planMaintenance',
        values: { count: boats.length, boatName: boats[0].name },
        sections: [],
        ctaPath: `/boats/${boats[0].id}?tab=maintenance`,
      }
    }

    if (step === 'd7' && (await this.#isAloneAndCanInvite(user, now))) {
      return { message: 'inviteTeam', values: {}, sections: [], ctaPath: '/organization/members' }
    }
    return null
  }

  /** Seul membre, plan qui admet une personne de plus, aucune invitation en cours. */
  async #isAloneAndCanInvite(user: User, now: DateTime): Promise<boolean> {
    const org = user.organization
    if ((await this.quotaService.countMembers(org)) !== 1) return false
    if (!(await this.quotaService.canAddMember(org))) return false
    const pending = await OrganizationInvitation.query()
      .where('organizationId', org.id)
      .where('status', 'pending')
      .where('expiresAt', '>', now.toSQL()!)
      .select('id')
      .first()
    return pending === null
  }

  async #inactivityContent(
    step: InactivityStep,
    user: User,
    role: OrgRole,
    lastActivity: DateTime,
    now: DateTime
  ): Promise<LifecycleContent> {
    const attention = await this.fleetDigest.buildAttention(user.organization, now)
    return {
      message: INACTIVITY_MESSAGES[step],
      values: { date: formatDateLong(lastActivity.toISODate()!, toAppLocale(user.locale)) },
      sections: this.fleetDigestMail.attentionSections(
        scopeFleetAttention(attention, role),
        user.locale
      ),
      ctaPath: '/dashboard',
    }
  }
}
