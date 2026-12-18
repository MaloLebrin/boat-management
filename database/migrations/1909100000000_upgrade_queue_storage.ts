import { BaseSchema } from '@adonisjs/lucid/schema'
import QueueStorageService from '#services/queue_storage_service'

/**
 * Stockage de la queue au format de `@boringnode/queue` 0.10 (#1165) : dates
 * de `queue_schedules` en epoch ms, déduplication sur `queue_jobs`. Détail
 * dans `QueueStorageService`. Passe par le `migrator`, donc avant le
 * démarrage des nouveaux workers. Sur une base neuve, ne fait rien.
 *
 * Le service ouvre ses propres transactions : pas de transaction Lucid autour.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    await new QueueStorageService().upgrade(this.db.getWriteClient())
  }

  /**
   * Volontairement vide : la conversion n'a pas d'inverse dans la librairie,
   * et `@adonisjs/queue` 0.8 ne lit que ce format. Revenir en 0.6 après cette
   * migration passe par la restauration d'un dump (`docs/dev/runbook.md`, § 7).
   */
  async down() {}
}
