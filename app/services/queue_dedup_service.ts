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

  /** `true` si cette clé est déjà réservée, quel que soit son statut. */
  async isClaimed(key: string): Promise<boolean> {
    const row = await QueueDedupKey.query().where('key', key).select('key').first()
    return row !== null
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

  /**
   * Réserve l'exécution d'une clé, en une instruction (#1068) : `pending` ou
   * `failed` (un retry) passent `running`. `false` si la clé n'existe pas, est
   * déjà `completed`, ou est `running` depuis moins de `staleAfterMinutes` —
   * deux livraisons simultanées du même job ne s'exécutent donc pas deux fois.
   * Au-delà de ce délai, une clé `running` est celle d'un worker tombé en
   * cours de route : elle se reprend.
   */
  async claimRun(key: string, staleAfterMinutes: number): Promise<boolean> {
    const now = DateTime.now()
    const staleBefore = now.minus({ minutes: staleAfterMinutes }).toSQL()!
    const claimed = await db
      .from(QueueDedupKey.table)
      .where('key', key)
      .where((query) => {
        query
          .whereIn('status', [QUEUE_DEDUP_KEY_STATUSES.PENDING, QUEUE_DEDUP_KEY_STATUSES.FAILED])
          .orWhere((running) => {
            running
              .where('status', QUEUE_DEDUP_KEY_STATUSES.RUNNING)
              .where('updated_at', '<', staleBefore)
          })
      })
      .update({
        status: QUEUE_DEDUP_KEY_STATUSES.RUNNING,
        last_error: null,
        updated_at: now.toSQL(),
      })
      .returning('key')

    return claimed.length > 0
  }

  /**
   * Remet en file une clé `failed` (#1068) : un relancement manuel du même
   * travail le même jour doit pouvoir reprendre ce qui a échoué. La clé
   * repasse `pending` avant le dispatch ; si le dispatch échoue, elle redevient
   * `failed` avec cette nouvelle erreur.
   */
  async requeueFailed<TPayload>(options: {
    key: string
    payload: TPayload
    dispatch: (payload: TPayload) => Promise<unknown>
  }): Promise<boolean> {
    const reclaimed = await db
      .from(QueueDedupKey.table)
      .where('key', options.key)
      .where('status', QUEUE_DEDUP_KEY_STATUSES.FAILED)
      .update({
        status: QUEUE_DEDUP_KEY_STATUSES.PENDING,
        last_error: null,
        updated_at: DateTime.now().toSQL(),
      })
      .returning('key')
    if (reclaimed.length === 0) return false

    try {
      await options.dispatch(options.payload)
    } catch (error) {
      await this.markFailed(options.key, error instanceof Error ? error : new Error(String(error)))
      throw error
    }
    return true
  }

  /**
   * Supprime les clés réglées (`completed`, `failed`) dont le préfixe
   * correspond et qui n'ont pas bougé depuis `olderThanDays` jours. Les clés
   * datées (`<job>:org:<id>:<jour>`) ne servent plus une fois leur jour passé.
   */
  async purgeSettled(keyPrefix: string, olderThanDays: number): Promise<number> {
    const cutoff = DateTime.now().minus({ days: olderThanDays }).toSQL()!
    const deleted = await db
      .from(QueueDedupKey.table)
      .where('key', 'like', `${keyPrefix}%`)
      .whereIn('status', [QUEUE_DEDUP_KEY_STATUSES.COMPLETED, QUEUE_DEDUP_KEY_STATUSES.FAILED])
      .where('updated_at', '<', cutoff)
      .delete()
    return Number(deleted)
  }

  /**
   * Libère une clé, quel que soit son statut, pour reprogrammer le même travail
   * (#1365). À l'appelant de s'assurer qu'aucun job ne le porte encore.
   */
  async release(key: string): Promise<void> {
    await QueueDedupKey.query().where('key', key).delete()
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
      updatedAt: DateTime.now(),
    })
  }

  async markFailed(key: string, error: Error) {
    await QueueDedupKey.query().where('key', key).update({
      status: QUEUE_DEDUP_KEY_STATUSES.FAILED,
      lastError: error.message,
      updatedAt: DateTime.now(),
    })
  }
}
