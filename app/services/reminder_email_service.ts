import Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import CrewCertification from '#models/crew_certification'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import Port from '#models/port'
import type User from '#models/user'
import EmailQueueService from '#services/email_queue_service'
import { BrandingService } from '#services/branding_service'
import BoatDocumentService from '#services/boat_document_service'
import NotificationPreferenceService from '#services/notification_preference_service'
import CrewService from '#services/crew_service'
import { CREW_CERT_ALERT_WINDOWS } from '#shared/helpers/crew_certification'
import type { CrewCertificationAlert } from '#shared/types/crew'
import type { ReminderBoatItem, ReminderPortItem, ReminderTaskItem } from '#shared/types/reminder'
import type { ReminderDocumentItem } from '#shared/types/boat_document'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'

@inject()
export default class ReminderEmailService {
  constructor(
    private emailQueueService: EmailQueueService,
    private brandingService: BrandingService,
    private documentService: BoatDocumentService,
    private preferences: NotificationPreferenceService
  ) {}

  async sendIncompleteBoatReminders(): Promise<void> {
    const boats = await Boat.query()
      .whereRaw(
        `(
          CASE WHEN type IS NULL THEN 1 ELSE 0 END
          + CASE WHEN registration_number IS NULL THEN 1 ELSE 0 END
          + CASE WHEN length_m IS NULL THEN 1 ELSE 0 END
          + CASE WHEN year_built IS NULL THEN 1 ELSE 0 END
          + CASE WHEN manufacturer IS NULL THEN 1 ELSE 0 END
          + CASE WHEN model IS NULL THEN 1 ELSE 0 END
        ) >= 3`
      )
      .select('id', 'name', 'organization_id')

    if (boats.length === 0) {
      logger.info('ReminderEmailService.sendIncompleteBoatReminders: no targets')
      return
    }

    const boatsByOrg = new Map<number, ReminderBoatItem[]>()
    for (const boat of boats) {
      const list = boatsByOrg.get(boat.organizationId) ?? []
      list.push({ id: boat.id, name: boat.name })
      boatsByOrg.set(boat.organizationId, list)
    }

    const orgMap = await this.orgMapForIds([...boatsByOrg.keys()])

    let sent = 0
    for (const [orgId, orgBoats] of boatsByOrg) {
      const org = orgMap.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'lifecycleEmails')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderIncompleteBoats({
          to: user.email,
          unsubscribeUrl: this.preferences.lifecycleUnsubscribeUrl(user.id),
          name: user.fullName,
          boats: orgBoats,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendIncompleteBoatReminders: done')
  }

  async sendIncompletePortReminders(): Promise<void> {
    const ports = await Port.query()
      .where((q) => {
        q.whereNull('city').orWhereNull('country')
      })
      .select('id', 'name', 'organization_id')

    if (ports.length === 0) {
      logger.info('ReminderEmailService.sendIncompletePortReminders: no targets')
      return
    }

    const portsByOrg = new Map<number, ReminderPortItem[]>()
    for (const port of ports) {
      const list = portsByOrg.get(port.organizationId) ?? []
      list.push({ id: port.id, name: port.name })
      portsByOrg.set(port.organizationId, list)
    }

    const orgMapForPorts = await this.orgMapForIds([...portsByOrg.keys()])

    let sent = 0
    for (const [orgId, orgPorts] of portsByOrg) {
      const org = orgMapForPorts.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'lifecycleEmails')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderIncompletePorts({
          to: user.email,
          unsubscribeUrl: this.preferences.lifecycleUnsubscribeUrl(user.id),
          name: user.fullName,
          ports: orgPorts,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendIncompletePortReminders: done')
  }

  async sendOverdueTaskReminders(): Promise<void> {
    const today = DateTime.now().startOf('day')

    const tasks = await BoatMaintenanceTask.query()
      .where('status', 'open')
      .whereNotNull('dueAt')
      .where('dueAt', '<', today.toISO())
      .select('id', 'title', 'due_at', 'boat_id')
      .whereHas('boat', (q) => q.whereNull('deletedAt'))
      .preload('boat', (q) => q.select('id', 'name', 'organization_id'))

    if (tasks.length === 0) {
      logger.info('ReminderEmailService.sendOverdueTaskReminders: no targets')
      return
    }

    const tasksByOrg = new Map<number, ReminderTaskItem[]>()
    for (const task of tasks) {
      const orgId = task.boat.organizationId
      const list = tasksByOrg.get(orgId) ?? []
      list.push({
        id: task.id,
        title: task.title,
        boatName: task.boat.name,
        dueAt: task.dueAt?.toISO() ?? null,
      })
      tasksByOrg.set(orgId, list)
    }

    const orgMapForOverdue = await this.orgMapForIds([...tasksByOrg.keys()])

    let sent = 0
    for (const [orgId, orgTasks] of tasksByOrg) {
      const org = orgMapForOverdue.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'deadlineReminderEmail')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderOverdueTasks({
          to: user.email,
          unsubscribeUrl: this.preferences.unsubscribeUrl(user.id, 'deadlines'),
          name: user.fullName,
          tasks: orgTasks,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendOverdueTaskReminders: done')
  }

  async sendEngineTaskReminders(): Promise<void> {
    const now = DateTime.now()
    const in30Days = now.plus({ days: 30 })

    const tasks = await BoatMaintenanceTask.query()
      .where('status', 'open')
      .where('subject', 'engine')
      .whereNotNull('dueAt')
      .where('dueAt', '>=', now.startOf('day').toISO())
      .where('dueAt', '<=', in30Days.endOf('day').toISO())
      .select('id', 'title', 'due_at', 'boat_id')
      .whereHas('boat', (q) => q.whereNull('deletedAt'))
      .preload('boat', (q) => q.select('id', 'name', 'organization_id'))

    if (tasks.length === 0) {
      logger.info('ReminderEmailService.sendEngineTaskReminders: no targets')
      return
    }

    const tasksByOrg = new Map<number, ReminderTaskItem[]>()
    for (const task of tasks) {
      const orgId = task.boat.organizationId
      const list = tasksByOrg.get(orgId) ?? []
      list.push({
        id: task.id,
        title: task.title,
        boatName: task.boat.name,
        dueAt: task.dueAt?.toISO() ?? null,
      })
      tasksByOrg.set(orgId, list)
    }

    const orgMapForEngine = await this.orgMapForIds([...tasksByOrg.keys()])

    let sent = 0
    for (const [orgId, orgTasks] of tasksByOrg) {
      const org = orgMapForEngine.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'deadlineReminderEmail')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderEngineTasks({
          to: user.email,
          unsubscribeUrl: this.preferences.unsubscribeUrl(user.id, 'deadlines'),
          name: user.fullName,
          tasks: orgTasks,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendEngineTaskReminders: done')
  }

  async sendBoatCheckReminders(): Promise<void> {
    const now = DateTime.now()
    const in30Days = now.plus({ days: 30 })

    const tasks = await BoatMaintenanceTask.query()
      .where('status', 'open')
      .where('subject', 'boat')
      .whereNotNull('dueAt')
      .where('dueAt', '>=', now.startOf('day').toISO())
      .where('dueAt', '<=', in30Days.endOf('day').toISO())
      .select('id', 'title', 'due_at', 'boat_id')
      .whereHas('boat', (q) => q.whereNull('deletedAt'))
      .preload('boat', (q) => q.select('id', 'name', 'organization_id'))

    if (tasks.length === 0) {
      logger.info('ReminderEmailService.sendBoatCheckReminders: no targets')
      return
    }

    const tasksByOrg = new Map<number, ReminderTaskItem[]>()
    for (const task of tasks) {
      const orgId = task.boat.organizationId
      const list = tasksByOrg.get(orgId) ?? []
      list.push({
        id: task.id,
        title: task.title,
        boatName: task.boat.name,
        dueAt: task.dueAt?.toISO() ?? null,
      })
      tasksByOrg.set(orgId, list)
    }

    const orgMapForBoatCheck = await this.orgMapForIds([...tasksByOrg.keys()])

    let sent = 0
    for (const [orgId, orgTasks] of tasksByOrg) {
      const org = orgMapForBoatCheck.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'deadlineReminderEmail')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderBoatCheckTasks({
          to: user.email,
          unsubscribeUrl: this.preferences.unsubscribeUrl(user.id, 'deadlines'),
          name: user.fullName,
          tasks: orgTasks,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendBoatCheckReminders: done')
  }

  async sendDocumentExpirationReminders(fromDaysAhead: number, toDaysAhead: 30 | 7): Promise<void> {
    const docs = await this.documentService.getExpiringDocuments(fromDaysAhead, toDaysAhead)

    if (docs.length === 0) {
      logger.info(
        `ReminderEmailService.sendDocumentExpirationReminders(${fromDaysAhead}–${toDaysAhead}): no targets`
      )
      return
    }

    const byOrg = new Map<number, typeof docs>()
    for (const doc of docs) {
      const orgId = doc.boat.organizationId
      const list = byOrg.get(orgId) ?? []
      list.push(doc)
      byOrg.set(orgId, list)
    }

    const orgMap = await this.orgMapForIds([...byOrg.keys()])
    let sent = 0

    for (const [orgId, orgDocs] of byOrg) {
      const org = orgMap.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'deadlineReminderEmail')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      const documents: ReminderDocumentItem[] = orgDocs.map((d) =>
        this.documentService.toReminderItem(d)
      )

      for (const user of admins) {
        await this.emailQueueService.sendReminderDocumentExpiry({
          to: user.email,
          unsubscribeUrl: this.preferences.unsubscribeUrl(user.id, 'deadlines'),
          name: user.fullName,
          documents,
          daysLabel: String(toDaysAhead) as '30' | '7',
          branding,
        })
        sent++
      }
    }

    logger.info(
      { sent },
      `ReminderEmailService.sendDocumentExpirationReminders(${fromDaysAhead}–${toDaysAhead}): done`
    )
  }

  /**
   * Certifications d'équipage qui atteignent aujourd'hui une fenêtre d'alerte
   * (#882) : expiration dans exactement 60, 30 ou 7 jours. Le job étant
   * quotidien, chaque certification donne au plus trois e-mails, sans table
   * d'historique. Un e-mail par admin, dans sa langue.
   */
  async sendCrewCertificationReminders(): Promise<void> {
    const today = DateTime.now().startOf('day')
    const dates = CREW_CERT_ALERT_WINDOWS.map((days) => today.plus({ days }).toISODate()!)

    const certifications = await CrewCertification.query()
      .select('id', 'crew_member_id', 'type', 'expires_at')
      .whereIn('expires_at', dates)
      .preload('crewMember', (q) => q.select('id', 'organization_id', 'first_name', 'last_name'))
      .orderBy('expires_at', 'asc')
      .orderBy('id', 'asc')

    if (certifications.length === 0) {
      logger.info('ReminderEmailService.sendCrewCertificationReminders: no targets')
      return
    }

    const byOrg = new Map<number, CrewCertificationAlert[]>()
    for (const cert of certifications) {
      const orgId = cert.crewMember.organizationId
      byOrg.set(orgId, [...(byOrg.get(orgId) ?? []), CrewService.toAlert(cert)])
    }

    const orgMap = await this.orgMapForIds([...byOrg.keys()])
    let sent = 0
    for (const [orgId, alerts] of byOrg) {
      const org = orgMap.get(orgId)
      const admins = await this.adminsToRemind(orgId, 'deadlineReminderEmail')
      const branding = org ? this.brandingService.toEmailParams(org) : null

      for (const user of admins) {
        await this.emailQueueService.sendReminderCrewCertificationExpiry({
          to: user.email,
          unsubscribeUrl: this.preferences.unsubscribeUrl(user.id, 'deadlines'),
          name: user.fullName,
          locale: user.locale,
          certifications: alerts,
          branding,
        })
        sent++
      }
    }

    logger.info({ sent }, 'ReminderEmailService.sendCrewCertificationReminders: done')
  }

  /**
   * Admins de l'organisation qui n'ont pas coupé ces rappels (#1317) : les
   * échéances ont leur réglage, les fiches incomplètes suivent « Conseils et
   * relances » (#1318).
   */
  private async adminsToRemind(
    organizationId: number,
    setting: 'deadlineReminderEmail' | 'lifecycleEmails'
  ): Promise<User[]> {
    const memberships = await OrganizationMembership.query()
      .where('organizationId', organizationId)
      .where('role', 'admin')
      .whereHas('user', (q) => q.where(setting, true))
      .preload('user')
    return memberships.map((membership) => membership.user)
  }

  private async orgMapForIds(ids: number[]): Promise<Map<number, Organization>> {
    const orgs = await Organization.query().whereIn('id', ids)
    return new Map(orgs.map((o) => [o.id, o]))
  }
}
