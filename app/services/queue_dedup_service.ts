import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { createHash } from 'node:crypto'

export type EnqueueUniqueResult = { enqueued: true; key: string } | { enqueued: false; key: string }

@inject()
export default class QueueDedupService {
  /**
   * Réserve la clé, puis dispatch le job — dans cet ordre, et **hors
   * transaction** (#1060).
   *
   * Le dispatch part sur une autre connexion (Redis ou la file en base) : fait
   * dans la transaction qui crée la clé, un worker rapide exécutait
   * `markRunning` / `markCompleted` avant le commit. Ces mises à jour ne
   * touchaient aucune ligne et la clé restait `pending` pour toujours. La clé
   * est donc commitée d'abord ; si le dispatch échoue, elle est libérée pour
   * que le même travail puisse être reprogrammé.
   *
   * Limite connue : un arrêt du processus entre le commit de la clé et le
   * dispatch laisse une clé `pending` sans job. Elle n'est pas reprise
   * automatiquement — une clé `pending` ancienne est aussi l'état normal d'un
   * job différé (`dispatch().in(delay)`), les deux ne se distinguent pas.
   */
  async enqueueUnique<TPayload>(options: {
    key: string
    jobName: string
    queue: string
    payload: TPayload
    dispatch: (payload: TPayload) => Promise<unknown>
  }): Promise<EnqueueUniqueResult> {
    const payloadHash = createHash('sha256').update(JSON.stringify(options.payload)).digest('hex')

    const claimed = await this.claim({ ...options, payloadHash })
    if (!claimed) return { enqueued: false, key: options.key }

    try {
      await options.dispatch(options.payload)
    } catch (error) {
      // La libération ne doit pas masquer l'erreur du dispatch : si elle
      // échoue à son tour, c'est l'erreur d'origine qui remonte.
      try {
        await QueueDedupKey.query().where('key', options.key).delete()
      } catch (releaseError) {
        logger.error(
          { err: releaseError, key: options.key },
          'QueueDedupService.enqueueUnique: dispatch failed and its key could not be released'
        )
      }
      throw error
    }

    return { enqueued: true, key: options.key }
  }

  /**
   * Réserve la clé. `false` si elle existait déjà.
   *
   * `ON CONFLICT DO NOTHING ... RETURNING key` plutôt qu'un `INSERT` dont on
   * rattrape la violation d'unicité : PostgreSQL tranche en une instruction,
   * sans erreur — donc sans point de sauvegarde pour s'en remettre (même
   * motif que `StripeWebhookService.claim`).
   */
  private async claim(options: {
    key: string
    jobName: string
    queue: string
    payloadHash: string
  }): Promise<boolean> {
    const now = DateTime.now().toSQL()
    const inserted = await db
      .insertQuery()
      .table(QueueDedupKey.table)
      .insert({
        key: options.key,
        job_name: options.jobName,
        queue: options.queue,
        status: QUEUE_DEDUP_KEY_STATUSES.PENDING,
        payload_hash: options.payloadHash,
        created_at: now,
        updated_at: now,
      })
      .onConflict('key')
      .ignore()
      .returning('key')

    return inserted.length > 0
  }

  /** `true` si le travail de cette clé est déjà allé au bout. */
  async isCompleted(key: string): Promise<boolean> {
    const row = await QueueDedupKey.query()
      .where('key', key)
      .where('status', QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
      .select('key')
      .first()

    return row !== null
  }

  async markRunning(key: string) {
    await QueueDedupKey.query()
      .where('key', key)
      .update({ status: QUEUE_DEDUP_KEY_STATUSES.RUNNING, lastError: null })
  }

  async markCompleted(key: string) {
    await QueueDedupKey.query().where('key', key).update({
      status: QUEUE_DEDUP_KEY_STATUSES.COMPLETED,
      completedAt: DateTime.now(),
      lastError: null,
    })
  }

  async markFailed(key: string, error: Error) {
    await QueueDedupKey.query().where('key', key).update({
      status: QUEUE_DEDUP_KEY_STATUSES.FAILED,
      lastError: error.message,
    })
  }
}
