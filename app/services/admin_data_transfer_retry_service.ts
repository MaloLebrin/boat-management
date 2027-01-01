import { AdminDataTransferNotRetryableError } from '#exceptions/admin_data_transfer_errors'
import Boat from '#models/boat'
import DataExport from '#models/data_export'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import PendingImport from '#models/pending_import'
import User from '#models/user'
import AdminDataTransferService, {
  dataTransferStalledBefore,
} from '#services/admin_data_transfer_service'
import CsvImportQueueService, { importFailureReason } from '#services/csv_import_queue_service'
import CsvImportReplayGuardService from '#services/csv_import_replay_guard_service'
import DataExportService from '#services/data_export_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import QuotaService from '#services/quota_service'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { EXPORT_CAPABILITIES, EXPORT_RETENTION_DAYS } from '#shared/constants/exports'
import { isPgIntegerId } from '#shared/helpers/query'
import type {
  AdminDataTransferKind,
  AdminRetryableDataTransferState,
  PlatformAdminActor,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

const TABLES: Record<AdminDataTransferKind, string> = {
  import: 'pending_imports',
  export: 'data_exports',
}

/**
 * Relance d'un import CSV ou d'un export depuis le support (#1365), en échec ou
 * bloqué sans job derrière lui.
 *
 * 1. La ligne est verrouillée et son état relu : le job tient le même verrou
 *    pendant tout le traitement, une relance ne le double donc jamais.
 * 2. Elle repasse en file, avec son entrée au journal, dans la transaction.
 * 3. Le job part **après** le commit, sinon un worker rapide lirait l'ancien
 *    état et ne ferait rien. S'il ne part pas, l'état précédent est rétabli ;
 *    l'entrée du journal, elle, garde la trace de la tentative.
 *
 * Un import qui attend la confirmation du client n'est pas en échec : le
 * support ne le valide jamais à sa place.
 */
@inject()
export default class AdminDataTransferRetryService {
  constructor(
    private transferService: AdminDataTransferService,
    private importQueueService: CsvImportQueueService,
    private replayGuardService: CsvImportReplayGuardService,
    private dataExportService: DataExportService,
    private quotaService: QuotaService,
    private platformAdminActionService: PlatformAdminActionService
  ) {}

  async retryImport(id: number, actor: PlatformAdminActor): Promise<void> {
    const { organizationId, previous } = await db.transaction(async (trx) => {
      const pending = isPgIntegerId(id)
        ? await PendingImport.query({ client: trx })
            .where('id', id)
            .forUpdate()
            .skipLocked()
            .first()
        : null
      if (!pending) return this.#refuseMissing('import', id, trx)

      const state = await this.#retryableState('import', id, pending.status, pending.queuedAt, trx)
      const organization = await this.#assertImportable(pending)

      const before = {
        status: pending.status,
        queuedAt: pending.queuedAt?.toJSDate() ?? null,
        failedAt: pending.failedAt?.toJSDate() ?? null,
        failureReason: pending.failureReason,
      }
      pending.merge({
        status: 'queued',
        queuedAt: DateTime.now(),
        failedAt: null,
        failureReason: null,
      })
      await pending.save()
      await this.#record(actor, 'import', id, organization, state, trx)
      return { organizationId: organization, previous: before }
    })

    try {
      await this.importQueueService.requeue(id, organizationId)
    } catch (error) {
      await PendingImport.query().where('id', id).where('status', 'queued').update(previous)
      this.#refuseUnqueued('import', id, error)
    }
    logger.info({ importId: id, adminUserId: actor.userId }, 'platform admin: import retried')
  }

  async retryExport(id: number, actor: PlatformAdminActor): Promise<void> {
    const { dataExport, previous } = await db.transaction(async (trx) => {
      const locked = isPgIntegerId(id)
        ? await DataExport.query({ client: trx })
            .select('id', 'organizationId', 'userId', 'type', 'status', 'error')
            .select('expiresAt', 'createdAt', 'updatedAt')
            .where('id', id)
            .forUpdate()
            .skipLocked()
            .first()
        : null
      if (!locked) return this.#refuseMissing('export', id, trx)
      if (locked.expiresAt <= DateTime.now()) {
        throw new AdminDataTransferNotRetryableError('expired')
      }

      const state = await this.#retryableState('export', id, locked.status, locked.updatedAt, trx)
      await this.#assertNotDemo(locked.organizationId)
      await this.#assertExportable(locked)

      const before = {
        status: locked.status,
        error: locked.error,
        expiresAt: locked.expiresAt.toJSDate(),
        updatedAt: locked.updatedAt?.toJSDate() ?? null,
      }
      locked.merge({
        status: 'pending',
        error: null,
        expiresAt: DateTime.now().plus({ days: EXPORT_RETENTION_DAYS }),
      })
      await locked.save()
      await this.#record(actor, 'export', id, locked.organizationId, state, trx)
      return { dataExport: locked, previous: before }
    })

    try {
      await this.dataExportService.requeue(dataExport)
    } catch (error) {
      await DataExport.query().where('id', id).where('status', 'pending').update(previous)
      this.#refuseUnqueued('export', id, error)
    }
    logger.info({ exportId: id, adminUserId: actor.userId }, 'platform admin: export retried')
  }

  /** Ligne non rendue par le verrou : disparue, ou tenue par le job qui la traite. */
  async #refuseMissing(
    kind: AdminDataTransferKind,
    id: number,
    trx: TransactionClientContract
  ): Promise<never> {
    const exists = isPgIntegerId(id)
      ? await trx.from(TABLES[kind]).where('id', id).select('id').first()
      : null
    throw new AdminDataTransferNotRetryableError(exists ? 'running' : 'notFound')
  }

  #refuseUnqueued(kind: AdminDataTransferKind, id: number, error: unknown): never {
    logger.error({ err: error, kind, id }, 'platform admin: data transfer could not be queued')
    throw new AdminDataTransferNotRetryableError('queueUnavailable')
  }

  async #retryableState(
    kind: AdminDataTransferKind,
    id: number,
    status: PendingImport['status'] | DataExport['status'],
    queuedAt: DateTime | null,
    trx: TransactionClientContract
  ): Promise<AdminRetryableDataTransferState> {
    if (status === 'failed') return 'failed'
    const inQueue = status === 'queued' || status === 'pending'
    if (!inQueue || queuedAt === null || queuedAt >= dataTransferStalledBefore(DateTime.now())) {
      throw new AdminDataTransferNotRetryableError('stateChanged')
    }
    if (await this.transferService.hasLiveJob(kind, id, trx)) {
      throw new AdminDataTransferNotRetryableError('jobInQueue')
    }
    return 'stalled'
  }

  /**
   * Ce que le job refuserait de toute façon, vérifié avant de le lancer : le
   * client recevrait sinon un second avis d'échec. Rend l'organisation.
   */
  async #assertImportable(pending: PendingImport): Promise<number> {
    const user = await User.find(pending.userId)
    const boat = pending.boatId === null ? null : await Boat.find(pending.boatId)
    if (pending.boatId !== null && !boat) {
      throw new AdminDataTransferNotRetryableError('boatUnavailable')
    }
    const organizationId = pending.organizationId ?? boat?.organizationId ?? user?.organizationId
    if (!user || !organizationId || user.organizationId !== organizationId) {
      throw new AdminDataTransferNotRetryableError('requesterUnavailable')
    }
    await this.#assertNotDemo(organizationId)
    await this.#assertImportAllowed(pending, user, organizationId)
    if (await this.replayGuardService.isAlreadyImported(pending, organizationId)) {
      throw new AdminDataTransferNotRetryableError('alreadyImported')
    }
    return organizationId
  }

  /** Droits, plan ou flag : mêmes règles que le job, en refus plutôt qu'en nouvel échec. */
  async #assertImportAllowed(
    pending: PendingImport,
    user: User,
    organizationId: number
  ): Promise<void> {
    try {
      await this.importQueueService.assertAllowed(pending, user, organizationId)
    } catch (error) {
      const reason = importFailureReason(error)
      if (
        reason !== 'requesterNotAllowed' &&
        reason !== 'planLimit' &&
        reason !== 'featureDisabled'
      ) {
        throw error
      }
      throw new AdminDataTransferNotRetryableError(reason)
    }
  }

  /** La démo n'est pas listée : elle n'existe pas non plus pour la relance. */
  async #assertNotDemo(organizationId: number): Promise<void> {
    const organization = await Organization.query()
      .select('id')
      .where('id', organizationId)
      .whereNot('slug', DEMO_ORG_SLUG)
      .first()
    if (!organization) throw new AdminDataTransferNotRetryableError('notFound')
  }

  /**
   * Seul le demandeur peut télécharger l'export, depuis une page que le plan
   * ouvre : sans lui, sans ses droits ou sans ce plan, le fichier ne servirait
   * à personne. Mêmes gardes que la demande d'export.
   */
  async #assertExportable(
    dataExport: Pick<DataExport, 'userId' | 'organizationId' | 'type'>
  ): Promise<void> {
    const { userId, organizationId, type } = dataExport
    const user = userId === null ? null : await User.find(userId)
    const membership =
      user === null
        ? null
        : await OrganizationMembership.query()
            .select('id')
            .where('userId', user.id)
            .where('organizationId', organizationId)
            .first()
    if (!user || !membership) {
      throw new AdminDataTransferNotRetryableError('requesterUnavailable')
    }
    if (
      user.isSuspended ||
      !(await user.hasPermission(organizationId, EXPORT_CAPABILITIES[type]))
    ) {
      throw new AdminDataTransferNotRetryableError('requesterNotAllowed')
    }
    if (!this.quotaService.canExport(await Organization.find(organizationId))) {
      throw new AdminDataTransferNotRetryableError('planLimit')
    }
  }

  async #record(
    actor: PlatformAdminActor,
    kind: AdminDataTransferKind,
    id: number,
    organizationId: number,
    before: AdminRetryableDataTransferState,
    trx: TransactionClientContract
  ): Promise<void> {
    await this.platformAdminActionService.record(
      actor,
      {
        action: kind === 'import' ? 'dataImportRetried' : 'dataExportRetried',
        targetType: kind === 'import' ? 'dataImport' : 'dataExport',
        targetId: String(id),
        organizationId,
        metadata: { before, after: 'queued' },
      },
      trx
    )
  }
}
