import db from '@adonisjs/lucid/services/db'
import type { LucidModel, ModelAttributes } from '@adonisjs/lucid/types/model'
import type { DateTime } from 'luxon'

/** Modèle d'un catalogue partagé, corrigeable depuis `/admin/catalogs`. */
type CatalogModel = LucidModel & {
  new (): InstanceType<LucidModel> & { id: number; adminEditedAt: DateTime | null }
}

/**
 * `updateOrCreate` des seeders de catalogue, **sauf** pour une entrée écrite
 * depuis le back-office (#1362) : elle est rendue telle quelle. Les seeders
 * tournent à chaque déploiement, ils effaceraient sinon la correction.
 *
 * Même verrou que `updateOrCreate` : une correction en cours pendant le
 * déploiement est attendue, pas écrasée.
 */
export async function upsertCatalogRow<T extends CatalogModel>(
  model: T,
  keys: Partial<ModelAttributes<InstanceType<T>>>,
  values: Partial<ModelAttributes<InstanceType<T>>>
): Promise<InstanceType<T>> {
  return db.transaction(async (trx) => {
    const existing = await model.query({ client: trx }).where(keys).forUpdate().first()
    if (existing?.adminEditedAt) return existing

    const row = existing ?? new model().useTransaction(trx).merge(keys)
    await row.merge(values).save()
    return row as InstanceType<T>
  })
}
