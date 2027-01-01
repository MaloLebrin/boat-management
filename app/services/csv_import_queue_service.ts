import {
  BoatImportConflictError,
  ImportRequesterNotAllowedError,
  ImportRequesterUnavailableError,
} from '#exceptions/csv_errors'
import { FeatureUnavailableError } from '#exceptions/feature_flag_errors'
import { QuotaExceededError } from '#exceptions/quota_errors'
import Boat from '#models/boat'
import Organization from '#models/organization'
import PendingImport from '#models/pending_import'
import User from '#models/user'
import { runImport } from '#services/csv_import_service'
import FeatureFlagService from '#services/feature_flag_service'
import NotificationService from '#services/notification_service'
import QueueDedupService from '#services/queue_dedup_service'
import QuotaService from '#services/quota_service'
import { CSV_IMPORT_FAILED_RETENTION_DAYS } from '#shared/constants/csv_import'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { ImportFailureReason } from '#shared/types/csv'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { I18n } from '@adonisjs/i18n'
import i18nManager from '@adonisjs/i18n/services/main'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

interface ImportOutcome {
  user: User | null
  organizationId: number
  subject: string
  pending: PendingImport
  rowCount: number
  error: Error | null
  i18n: I18n
}

/** Code gardé en base : le message, lui, peut citer une ligne du fichier (#1365). */
export function importFailureReason(error: unknown): ImportFailureReason {
  if (error instanceof ImportRequesterUnavailableError) return 'requesterUnavailable'
  if (error instanceof ImportRequesterNotAllowedError) return 'requesterNotAllowed'
  if (error instanceof QuotaExceededError) return 'planLimit'
  if (error instanceof FeatureUnavailableError) return 'featureDisabled'
  if (error instanceof BoatImportConflictError) return 'conflict'
  return 'unexpected'
}

/**
 * Import CSV en arrière-plan (#934).
 *
 * Les lignes validées sont déjà en base depuis le `preview` (#774,
 * `pending_imports.rows`) : la mise en file ne stocke aucun fichier, elle
 * passe l'attente à `queued` et confie son identifiant au job
 * `ProcessCsvImport`. Le job joue le même `runImport` que le chemin
 * synchrone — une seule transaction, rollback global — puis notifie le
 * demandeur.
 */
@inject()
export default class CsvImportQueueService {
  constructor(
    private dedupService: QueueDedupService,
    private notificationService: NotificationService,
    private quotaService: QuotaService,
    private featureFlagService: FeatureFlagService
  ) {}

  async queue(pending: PendingImport, organizationId: number): Promise<void> {
    pending.merge({ status: 'queued', queuedAt: DateTime.now() })
    await pending.save()

    try {
      await this.#dispatch(pending.id, organizationId)
    } catch (error) {
      // Rien n'est parti : l'attente redevient confirmable plutôt que de
      // rester `queued` sans job derrière.
      await PendingImport.query()
        .where('id', pending.id)
        .update({ status: 'awaiting_confirmation', queuedAt: null })
      throw error
    }
  }

  /**
   * Reprogramme une attente déjà repassée `queued` par le support (#1365),
   * **hors transaction** : un worker rapide lirait sinon l'ancien état. La clé
   * du premier passage est libérée, sinon la déduplication l'écarterait.
   */
  async requeue(pendingImportId: number, organizationId: number): Promise<void> {
    const { default: ProcessCsvImport } = await import('#jobs/process_csv_import')
    await this.dedupService.release(ProcessCsvImport.dedupKey({ organizationId, pendingImportId }))
    await this.#dispatch(pendingImportId, organizationId)
  }

  async #dispatch(pendingImportId: number, organizationId: number): Promise<void> {
    // Import dynamique : le job dépend de ce service, un import statique
    // ferait un cycle résolu avant la décoration `@inject()` du job.
    const { default: ProcessCsvImport } = await import('#jobs/process_csv_import')
    const key = ProcessCsvImport.dedupKey({ organizationId, pendingImportId })
    await this.dedupService.enqueueUnique({
      key,
      jobName: ProcessCsvImport.name,
      queue: 'imports',
      payload: { pendingImportId, dedupKey: key },
      dispatch: async (payload) => {
        await ProcessCsvImport.dispatch(payload)
      },
    })
  }

  /**
   * L'utilisateur a-t-il un import en file ? Avec `queuedAfter`, seulement
   * s'il y a été mis après cette date — ce qui écarte une attente restée
   * `queued` faute de worker (voir `CSV_IMPORT_QUEUED_STALE_HOURS`).
   */
  async hasQueued(userId: number, queuedAfter?: DateTime): Promise<boolean> {
    const query = PendingImport.query()
      .select('id')
      .where('userId', userId)
      .where('status', 'queued')
    if (queuedAfter) query.where('queuedAt', '>', queuedAfter.toJSDate())
    return (await query.first()) !== null
  }

  /**
   * Exécute un import mis en file (appelé par le job). Une attente absente
   * ou qui n'est pas `queued` est ignorée — annulée entre-temps, ou déjà
   * traitée. Un échec est notifié, l'attente gardée `failed` avec son code pour
   * le support (#1365), puis l'erreur est rendue au job.
   *
   * L'attente reste verrouillée du début à la fin, et les lignes sont validées
   * **avec** sa suppression : une seconde livraison du même job (worker tombé,
   * relance du support) ne trouve rien à importer.
   */
  async process(pendingImportId: number): Promise<Error | null> {
    const outcome = await db.transaction((trx) => this.#run(pendingImportId, trx))
    if (outcome === null) return null

    const { user, organizationId, subject, pending, rowCount, error, i18n } = outcome
    if (user) {
      const result = error ? 'failed' : 'completed'
      await this.#notify(user, organizationId, subject, pending, rowCount, result, i18n)
    }
    return error
  }

  /** `null` : rien à importer, rien à notifier. */
  async #run(
    pendingImportId: number,
    trx: TransactionClientContract
  ): Promise<ImportOutcome | null> {
    const pending = await PendingImport.query({ client: trx })
      .where('id', pendingImportId)
      .where('status', 'queued')
      .forUpdate()
      .skipLocked()
      .first()
    if (!pending) return null

    const user = await User.find(pending.userId)
    const i18n = i18nManager.locale(toAppLocale(user?.locale))
    const rowCount = pending.rows.length
    // La suppression définitive du bateau emporte l'attente (`ON DELETE
    // CASCADE`). Mis à la corbeille, il la laisse : l'import ne peut plus
    // aboutir, mais c'est une course perdue, pas un échec à notifier.
    // Un import de flotte (#872) n'a pas de bateau : il s'écrit sur
    // l'organisation du demandeur.
    const boat = pending.boatId === null ? null : await Boat.find(pending.boatId)
    if (pending.boatId !== null && !boat) {
      await this.#markFailed(pending, 'boatUnavailable')
      return null
    }
    // L'organisation de l'aperçu fait foi (#872) — jamais celle que le
    // demandeur aurait rejointe depuis.
    const organizationId =
      pending.organizationId ?? boat?.organizationId ?? user?.organizationId ?? null
    if (organizationId === null) {
      await pending.delete()
      return null
    }
    const subject = boat?.name ?? i18n.t(`settings.import.types.${pending.type}`)
    const outcome = { user, organizationId, subject, pending, rowCount, i18n }

    try {
      if (!user) throw new ImportRequesterUnavailableError('import requester no longer exists')
      if (user.organizationId !== organizationId) {
        throw new ImportRequesterUnavailableError(
          'import requester changed organization since the preview'
        )
      }
      await this.assertAllowed(pending, user, organizationId)

      // Point de sauvegarde : une erreur SQL, audit compris, laisse la
      // transaction du verrou utilisable pour garder l'échec.
      await trx.transaction((savepoint) =>
        runImport(
          pending.type,
          { organizationId, userId: user.id, boatId: boat?.id ?? null },
          pending.rows,
          i18n,
          savepoint
        )
      )
    } catch (error) {
      logger.error({ err: error, pendingImportId }, 'ProcessCsvImport: import failed')
      pending.organizationId = organizationId
      await this.#markFailed(pending, importFailureReason(error))
      return { ...outcome, error: error as Error }
    }

    await pending.delete()
    return { ...outcome, error: null }
  }

  /**
   * Droits du demandeur, plan, plafond de bateaux et flag `csvImport` (#1104) :
   * ils ont pu changer depuis le `confirm`. Revérifiés par le job, et avant une relance du support.
   */
  async assertAllowed(
    pending: Pick<PendingImport, 'type' | 'rows'>,
    user: User,
    organizationId: number
  ): Promise<void> {
    if (user.isSuspended || !(await user.hasPermission(organizationId, 'import.run'))) {
      throw new ImportRequesterNotAllowedError('import requester may no longer run imports')
    }
    const org = await Organization.find(organizationId)
    await this.quotaService.assertCanImport(org, pending.type)
    if (pending.type === 'boats') {
      await this.quotaService.assertCanAddBoats(org, pending.rows.length)
    }
    await this.featureFlagService.assertEnabled('csvImport', organizationId)
  }

  async #markFailed(pending: PendingImport, reason: ImportFailureReason): Promise<void> {
    pending.merge({ status: 'failed', failedAt: DateTime.now(), failureReason: reason })
    await pending.save()
  }

  /** Purge quotidienne des imports en échec (job `PurgeFailedImports`, #1365). */
  async purgeFailed(now: DateTime = DateTime.now()): Promise<number> {
    const before = now.minus({ days: CSV_IMPORT_FAILED_RETENTION_DAYS })
    const deleted = await PendingImport.query()
      .where('status', 'failed')
      .where('failedAt', '<=', before.toJSDate())
      .delete()
    return Number(Array.isArray(deleted) ? deleted[0] : deleted)
  }

  async #notify(
    user: User,
    organizationId: number,
    subject: string,
    pending: PendingImport,
    rowCount: number,
    outcome: 'completed' | 'failed',
    i18n: I18n
  ): Promise<void> {
    const params = { count: String(rowCount), boat: subject }
    await this.notificationService.create({
      userId: user.id,
      organizationId,
      type: outcome === 'completed' ? 'import.completed' : 'import.failed',
      severity: outcome === 'completed' ? 'success' : 'error',
      title: i18n.t(`notifications.messages.import.${outcome}.title`, params),
      body: i18n.t(`notifications.messages.import.${outcome}.body`, params),
      actionUrl: '/settings/import',
      metadata: { type: pending.type, boatId: pending.boatId, rowCount },
    })
  }
}
