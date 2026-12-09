import Boat from '#models/boat'
import Organization from '#models/organization'
import PendingImport from '#models/pending_import'
import User from '#models/user'
import { runImport } from '#services/csv_import_service'
import FeatureFlagService from '#services/feature_flag_service'
import NotificationService from '#services/notification_service'
import QueueDedupService from '#services/queue_dedup_service'
import QuotaService from '#services/quota_service'
import { toAppLocale } from '#shared/helpers/locale_path'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { I18n } from '@adonisjs/i18n'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'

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

    // Import dynamique : le job dépend de ce service, un import statique
    // ferait un cycle résolu avant la décoration `@inject()` du job.
    const { default: ProcessCsvImport } = await import('#jobs/process_csv_import')
    const key = ProcessCsvImport.dedupKey({ organizationId, pendingImportId: pending.id })

    try {
      await this.dedupService.enqueueUnique({
        key,
        jobName: ProcessCsvImport.name,
        queue: 'imports',
        payload: { pendingImportId: pending.id, dedupKey: key },
        dispatch: async (payload) => {
          await ProcessCsvImport.dispatch(payload)
        },
      })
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
   * traitée. Un échec est notifié, l'attente supprimée (la transaction a déjà
   * tout annulé : il reste à réimporter), puis l'erreur est rendue au job.
   */
  async process(pendingImportId: number): Promise<Error | null> {
    const pending = await PendingImport.find(pendingImportId)
    if (!pending || pending.status !== 'queued') return null

    const user = await User.find(pending.userId)
    const i18n = i18nManager.locale(toAppLocale(user?.locale))
    const rowCount = pending.rows.length
    // La suppression du bateau emporte l'attente (`ON DELETE CASCADE`) : un
    // bateau introuvable ici est une course perdue, pas un import à notifier.
    // Un import de flotte (#872) n'a pas de bateau : il s'écrit sur
    // l'organisation du demandeur.
    const boat = pending.boatId === null ? null : await Boat.find(pending.boatId)
    if (pending.boatId !== null && !boat) return null
    // L'organisation de l'aperçu fait foi (#872) — jamais celle que le
    // demandeur aurait rejointe depuis.
    const organizationId =
      pending.organizationId ?? boat?.organizationId ?? user?.organizationId ?? null
    if (organizationId === null) {
      await pending.delete()
      return null
    }
    const subject = boat?.name ?? i18n.t(`settings.import.types.${pending.type}`)

    try {
      if (!user) throw new Error('import requester no longer exists')
      if (user.organizationId !== organizationId) {
        throw new Error('import requester changed organization since the preview')
      }
      // Le plan a pu baisser pendant l'attente : il se revérifie ici comme
      // au `confirm`, plafond de bateaux compris.
      const org = await Organization.find(organizationId)
      await this.quotaService.assertCanImport(org, pending.type)
      if (pending.type === 'boats') await this.quotaService.assertCanAddBoats(org, rowCount)
      // Flag `csvImport` (#1104) : coupé pendant l'attente, l'import ne joue
      // pas — même sortie qu'un échec (attente supprimée, demandeur notifié).
      await this.featureFlagService.assertEnabled('csvImport', organizationId)

      await runImport(
        pending.type,
        { organizationId, userId: user.id, boatId: boat?.id ?? null },
        pending.rows,
        i18n
      )
      await pending.delete()
      await this.#notify(user, organizationId, subject, pending, rowCount, 'completed', i18n)
      return null
    } catch (error) {
      logger.error({ err: error, pendingImportId }, 'ProcessCsvImport: import failed')
      await pending.delete()
      if (user) await this.#notify(user, organizationId, subject, pending, rowCount, 'failed', i18n)
      return error as Error
    }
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
