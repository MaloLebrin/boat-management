import Notification from '#models/notification'
import NotificationPreference from '#models/notification_preference'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_NOTIFICATION_TIMEZONE,
  NOTIFICATION_FAMILIES,
  isEmailUnsubscribeTarget,
  notificationFamilyOf,
} from '#shared/constants/notifications'
import type { OrgRole } from '#shared/types/organization'
import type { FleetDigestKind, FleetDigestPreferences } from '#shared/types/fleet_digest'
import { fleetDigestEnabled, isFleetDigestEligible } from '#shared/helpers/fleet_digest'
import type {
  DeadlineReminderPreferences,
  EmailUnsubscribeTarget,
  NotificationChannelPreferences,
  NotificationPreferenceMatrix,
  NotificationPreferencesProps,
  NotificationType,
  UpdateNotificationPreferencesPayload,
} from '#shared/types/notification'
import env from '#start/env'
import encryption from '@adonisjs/core/services/encryption'
import db from '@adonisjs/lucid/services/db'
import { IANAZone } from 'luxon'

const UNSUBSCRIBE_PURPOSE = 'notification_unsubscribe'
const FLEET_DIGEST_UNSUBSCRIBE_PURPOSE = 'fleet_digest_unsubscribe'
const LIFECYCLE_UNSUBSCRIBE_PURPOSE = 'lifecycle_unsubscribe'

/**
 * Préférences de notifications (#888) : la matrice familles × canaux d'un
 * utilisateur, ses défauts de rôle, et les réglages transverses (heures
 * calmes, résumé quotidien). Lue par `NotificationService.create()` avant
 * chaque canal.
 */
export default class NotificationPreferenceService {
  /**
   * Défauts du rôle tenu dans l'organisation de la notification. Sans
   * adhésion connue, rien n'est filtré (défauts admin) : c'est l'émetteur qui
   * a choisi son destinataire.
   */
  async #roleIn(userId: number, organizationId: number | null): Promise<OrgRole> {
    if (organizationId === null) return 'admin'
    const membership = await OrganizationMembership.query()
      .select('role')
      .where('userId', userId)
      .where('organizationId', organizationId)
      .first()
    return membership?.role ?? 'admin'
  }

  #merge(role: OrgRole, rows: NotificationPreference[]): NotificationPreferenceMatrix {
    const defaults = DEFAULT_NOTIFICATION_PREFERENCES[role]
    const matrix = {} as NotificationPreferenceMatrix
    for (const family of NOTIFICATION_FAMILIES) {
      const row = rows.find((r) => r.family === family)
      matrix[family] = row
        ? { inApp: row.inApp, push: row.push, email: row.email }
        : { ...defaults[family] }
    }
    return matrix
  }

  async matrixFor(
    userId: number,
    organizationId: number | null
  ): Promise<NotificationPreferenceMatrix> {
    const [role, rows] = await Promise.all([
      this.#roleIn(userId, organizationId),
      NotificationPreference.query().where('userId', userId),
    ])
    return this.#merge(role, rows)
  }

  /** Canaux ouverts pour un type donné, préférence de la famille comprise. */
  async channelsFor(
    userId: number,
    organizationId: number,
    type: NotificationType
  ): Promise<NotificationChannelPreferences> {
    const family = notificationFamilyOf(type)
    const [row, role] = await Promise.all([
      NotificationPreference.query().where('userId', userId).where('family', family).first(),
      this.#roleIn(userId, organizationId),
    ])
    if (row) return { inApp: row.inApp, push: row.push, email: row.email }
    return { ...DEFAULT_NOTIFICATION_PREFERENCES[role][family] }
  }

  /**
   * `canViewReports` : le plan de l'organisation ouvre `/reports` — sans lui,
   * le rapport mensuel n'est jamais envoyé, la case n'est pas proposée.
   */
  async settingsFor(user: User, canViewReports: boolean): Promise<NotificationPreferencesProps> {
    const [role, deadlineReminders] = await Promise.all([
      this.#roleIn(user.id, user.organizationId),
      this.#deadlineReminders(user),
    ])
    return {
      families: await this.matrixFor(user.id, user.organizationId),
      quietHours: user.notificationQuietHours,
      emailDigest: user.notificationEmailDigest,
      timezone: user.notificationTimezone,
      fleetDigests: this.#fleetDigests(user, role, canViewReports),
      lifecycleEmails: user.lifecycleEmails,
      deadlineReminders,
    }
  }

  /**
   * Rappels d'échéance (#1317) : ils partent aux admins de chaque organisation,
   * pas seulement de l'organisation active. La case suit donc toute adhésion admin.
   */
  async #deadlineReminders(user: User): Promise<DeadlineReminderPreferences> {
    const adminMembership = await OrganizationMembership.query()
      .select('id')
      .where('userId', user.id)
      .where('role', 'admin')
      .first()
    return { enabled: user.deadlineReminderEmail, available: adminMembership !== null }
  }

  /** Rapports de flotte par e-mail (#871) : préférence effective et disponibilité. */
  #fleetDigests(user: User, role: OrgRole, canViewReports: boolean): FleetDigestPreferences {
    return {
      weekly: fleetDigestEnabled('weekly', role, user.weeklyDigestEmail),
      monthly: fleetDigestEnabled('monthly', role, user.monthlyReportEmail),
      weeklyAvailable: isFleetDigestEligible('weekly', role),
      monthlyAvailable: canViewReports && isFleetDigestEligible('monthly', role),
    }
  }

  /** Enregistre toute la matrice : chaque famille reçoit sa ligne. */
  async update(user: User, payload: UpdateNotificationPreferencesPayload): Promise<void> {
    await db.transaction(async (trx) => {
      await NotificationPreference.updateOrCreateMany(
        ['userId', 'family'],
        NOTIFICATION_FAMILIES.map((family) => ({
          userId: user.id,
          family,
          ...payload.families[family],
        })),
        { client: trx }
      )
      user.useTransaction(trx)
      user.notificationQuietHours = payload.quietHours
      user.notificationEmailDigest = payload.emailDigest
      // Un rapport absent du formulaire (rôle non éligible) garde son réglage.
      if (payload.weeklyDigest !== undefined) user.weeklyDigestEmail = payload.weeklyDigest
      if (payload.monthlyReport !== undefined) user.monthlyReportEmail = payload.monthlyReport
      if (payload.lifecycleEmails !== undefined) user.lifecycleEmails = payload.lifecycleEmails
      if (payload.deadlineReminders !== undefined) {
        user.deadlineReminderEmail = payload.deadlineReminders
      }
      user.notificationTimezone = IANAZone.isValidZone(payload.timezone)
        ? payload.timezone
        : DEFAULT_NOTIFICATION_TIMEZONE
      await user.save()
    })
  }

  /**
   * Jeton de désinscription en un clic (#888) : (utilisateur, cible) signés
   * par le `MessageVerifier` de l'app, sans expiration. Indépendant du routeur,
   * il se fabrique aussi depuis un job de file.
   */
  unsubscribeToken(userId: number, target: EmailUnsubscribeTarget): string {
    return encryption.getMessageVerifier().sign({ userId, target }, undefined, UNSUBSCRIBE_PURPOSE)
  }

  /** Lien absolu de désinscription, pour le pied et l'en-tête d'un e-mail. */
  unsubscribeUrl(userId: number, target: EmailUnsubscribeTarget): string {
    return `${env.get('APP_URL')}/notifications/unsubscribe/${this.unsubscribeToken(userId, target)}`
  }

  /**
   * Destinataire d'un jeton valide : un compte non anonymisé et une cible
   * connue. Les jetons d'avant #1317 portent `family` au lieu de `target` : ils
   * n'expirent pas, les e-mails déjà reçus doivent rester désinscriptibles.
   */
  async resolveUnsubscribeToken(
    token: string
  ): Promise<{ user: User; target: EmailUnsubscribeTarget } | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ userId?: unknown; target?: unknown; family?: unknown }>(token, UNSUBSCRIBE_PURPOSE)
    const target = payload?.target ?? payload?.family
    if (!payload || typeof payload.userId !== 'number' || !isEmailUnsubscribeTarget(target)) {
      return null
    }
    const user = await User.query().where('id', payload.userId).whereNull('anonymizedAt').first()
    return user ? { user, target } : null
  }

  /** Désinscription en un clic depuis un e-mail : une famille, les échéances, ou tout. */
  async unsubscribeEmail(user: User, target: EmailUnsubscribeTarget): Promise<void> {
    if (target === 'allEmails') return this.#unsubscribeAllFamilies(user)
    if (target === 'deadlines') {
      user.deadlineReminderEmail = false
      await user.save()
      return
    }
    // Les deux autres canaux gardent leur valeur (posée ou par défaut).
    const matrix = await this.matrixFor(user.id, user.organizationId)
    await NotificationPreference.updateOrCreate(
      { userId: user.id, family: target },
      { ...matrix[target], email: false }
    )
  }

  /**
   * Depuis le résumé quotidien (#1317). Couper le seul résumé ferait repartir
   * un e-mail par notification : c'est l'e-mail de chaque famille qui s'arrête,
   * et ce qui attendait le prochain résumé n'est plus envoyé.
   */
  async #unsubscribeAllFamilies(user: User): Promise<void> {
    const matrix = await this.matrixFor(user.id, user.organizationId)
    await db.transaction(async (trx) => {
      await NotificationPreference.updateOrCreateMany(
        ['userId', 'family'],
        NOTIFICATION_FAMILIES.map((family) => ({
          userId: user.id,
          family,
          ...matrix[family],
          email: false,
        })),
        { client: trx }
      )
      await Notification.query({ client: trx })
        .where('userId', user.id)
        .where('emailDigestPending', true)
        .update({ emailDigestPending: false })
    })
  }

  /**
   * Désinscription en un clic d'un rapport de flotte (#871) : même mécanique
   * que les familles, avec son propre `purpose` — un jeton de famille ne
   * désabonne jamais d'un rapport, et inversement.
   */
  fleetDigestUnsubscribeToken(userId: number, kind: FleetDigestKind): string {
    return encryption
      .getMessageVerifier()
      .sign({ userId, kind }, undefined, FLEET_DIGEST_UNSUBSCRIBE_PURPOSE)
  }

  async resolveFleetDigestUnsubscribeToken(
    token: string
  ): Promise<{ user: User; kind: FleetDigestKind } | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ userId?: unknown; kind?: unknown }>(token, FLEET_DIGEST_UNSUBSCRIBE_PURPOSE)
    if (
      !payload ||
      typeof payload.userId !== 'number' ||
      (payload.kind !== 'weekly' && payload.kind !== 'monthly')
    ) {
      return null
    }
    const user = await User.query().where('id', payload.userId).whereNull('anonymizedAt').first()
    return user ? { user, kind: payload.kind } : null
  }

  async unsubscribeFleetDigest(user: User, kind: FleetDigestKind): Promise<void> {
    if (kind === 'weekly') user.weeklyDigestEmail = false
    else user.monthlyReportEmail = false
    await user.save()
  }

  /**
   * Désinscription des conseils et relances (#1318) : même mécanique, avec son
   * propre `purpose`. Le jeton ne porte que l'utilisateur.
   */
  lifecycleUnsubscribeToken(userId: number): string {
    return encryption
      .getMessageVerifier()
      .sign({ userId }, undefined, LIFECYCLE_UNSUBSCRIBE_PURPOSE)
  }

  /** Lien absolu, partagé par les relances et les rappels de fiches incomplètes (#1317). */
  lifecycleUnsubscribeUrl(userId: number): string {
    return `${env.get('APP_URL')}/emails/lifecycle/unsubscribe/${this.lifecycleUnsubscribeToken(userId)}`
  }

  async resolveLifecycleUnsubscribeToken(token: string): Promise<User | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ userId?: unknown }>(token, LIFECYCLE_UNSUBSCRIBE_PURPOSE)
    if (!payload || typeof payload.userId !== 'number') return null
    return User.query().where('id', payload.userId).whereNull('anonymizedAt').first()
  }

  async unsubscribeLifecycle(user: User): Promise<void> {
    user.lifecycleEmails = false
    await user.save()
  }
}
