import { TagLimitReachedError, TagNameTakenError, TagNotFoundError } from '#exceptions/tag_errors'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import { TAGGABLE_COLUMNS, TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { cleanTagName, defaultTagColor, normalizeTagName } from '#shared/helpers/tag'
import type { TaggableEntity, TaggableTarget, TagPayload, TagSummary } from '#shared/types/tag'
import { toTagSummary } from '#transformers/tag_transformer'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

const UNIQUE_VIOLATION = '23505'

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === UNIQUE_VIOLATION
}

/**
 * Catalogue de tags d'une organisation (#1157). Chaque lecture et chaque
 * écriture est scopée par organisation : un tag d'une autre organisation est
 * introuvable, jamais modifiable.
 */
@inject()
export default class TagService {
  /** Le catalogue, trié par nom, avec le nombre d'objets qui portent chaque tag. */
  async list(organizationId: number): Promise<Tag[]> {
    return Tag.query()
      .select('id', 'organization_id', 'name', 'normalized_name', 'color')
      .where('organizationId', organizationId)
      .withCount('taggings')
      .orderBy('normalizedName', 'asc')
  }

  async find(organizationId: number, tagId: number): Promise<Tag> {
    const tag = await Tag.query().where('id', tagId).where('organizationId', organizationId).first()
    if (!tag) throw new TagNotFoundError()
    return tag
  }

  async create(organizationId: number, payload: TagPayload): Promise<Tag> {
    await this.#assertBelowLimit(organizationId, 1)
    const name = cleanTagName(payload.name)
    await this.#assertNameAvailable(organizationId, name)
    try {
      return await Tag.create({
        organizationId,
        name,
        normalizedName: normalizeTagName(name),
        color: payload.color,
      })
    } catch (error) {
      if (isUniqueViolation(error)) throw new TagNameTakenError(name)
      throw error
    }
  }

  /** Renommer ou recolorer : les objets tagués suivent, le lien ne change pas. */
  async update(organizationId: number, tagId: number, payload: TagPayload): Promise<Tag> {
    const tag = await this.find(organizationId, tagId)
    const name = cleanTagName(payload.name)
    await this.#assertNameAvailable(organizationId, name, tag.id)
    tag.merge({ name, normalizedName: normalizeTagName(name), color: payload.color })
    try {
      await tag.save()
    } catch (error) {
      if (isUniqueViolation(error)) throw new TagNameTakenError(name)
      throw error
    }
    return tag
  }

  /** Supprimer un tag le retire de tous les objets (cascade sur `taggings`). */
  async delete(organizationId: number, tagId: number): Promise<void> {
    const tag = await this.find(organizationId, tagId)
    await tag.delete()
  }

  /**
   * Résout une saisie libre (champ de tags d'une fiche) en tags du catalogue :
   * un nom connu, à la casse et aux accents près, reprend le tag existant ; un
   * nom inconnu crée le tag, avec une couleur tirée de son nom. Les doublons de
   * la saisie sont fusionnés, l'ordre de la saisie conservé.
   */
  async findOrCreateByNames(
    organizationId: number,
    rawNames: readonly string[],
    trx?: TransactionClientContract
  ): Promise<Tag[]> {
    const wanted = new Map<string, string>()
    for (const raw of rawNames) {
      const name = cleanTagName(raw)
      if (name === '') continue
      const key = normalizeTagName(name)
      if (!wanted.has(key)) wanted.set(key, name)
    }
    if (wanted.size === 0) return []

    const existing = await Tag.query({ client: trx })
      .where('organizationId', organizationId)
      .whereIn('normalizedName', [...wanted.keys()])
    const byKey = new Map(existing.map((tag) => [tag.normalizedName, tag]))

    const missing = [...wanted.entries()].filter(([key]) => !byKey.has(key))
    if (missing.length > 0) {
      await this.#assertBelowLimit(organizationId, missing.length, trx)
      // Deux saisies concurrentes du même nouveau nom : la seconde retombe
      // sur le tag créé par la première au lieu d'échouer.
      await Tag.query({ client: trx })
        .knexQuery.insert(
          missing.map(([key, name]) => ({
            organization_id: organizationId,
            name,
            normalized_name: key,
            color: defaultTagColor(name),
            created_at: new Date(),
            updated_at: new Date(),
          }))
        )
        .onConflict(['organization_id', 'normalized_name'])
        .ignore()
      const created = await Tag.query({ client: trx })
        .where('organizationId', organizationId)
        .whereIn(
          'normalizedName',
          missing.map(([key]) => key)
        )
      for (const tag of created) byKey.set(tag.normalizedName, tag)
    }

    return [...wanted.keys()].map((key) => byKey.get(key)!).filter(Boolean)
  }

  /** Le catalogue réduit aux pastilles, pour l'autocomplétion d'un champ de tags. */
  async options(organizationId: number): Promise<TagSummary[]> {
    const tags = await Tag.query()
      .select('id', 'name', 'color')
      .where('organizationId', organizationId)
      .orderBy('normalizedName', 'asc')
    return tags.map((tag) => toTagSummary(tag))
  }

  /**
   * Remplace les tags d'un objet par la saisie (#1163) : les noms inconnus
   * créent leur tag, les liens retirés sont supprimés, les autres restent.
   * L'appelant garantit que l'objet appartient à l'organisation.
   */
  async syncTags(
    organizationId: number,
    target: TaggableTarget,
    rawNames: readonly string[],
    trx?: TransactionClientContract
  ): Promise<TagSummary[]> {
    const column = TAGGABLE_COLUMNS[target.entity]
    const tags = await this.findOrCreateByNames(organizationId, rawNames, trx)
    const wantedIds = tags.map((tag) => tag.id)

    const removal = Tagging.query({ client: trx }).where(column, target.id)
    if (wantedIds.length > 0) removal.whereNotIn('tagId', wantedIds)
    await removal.delete()

    if (wantedIds.length > 0) {
      await (trx ?? db)
        .table('taggings')
        .insert(
          wantedIds.map((tagId) => ({ tag_id: tagId, [column]: target.id, created_at: new Date() }))
        )
        .onConflict(['tag_id', column])
        .ignore()
    }
    return tags.map((tag) => toTagSummary(tag))
  }

  /**
   * Les tags de toute une liste d'objets en une requête (#1163), triés par
   * nom ; un objet sans tag n'a pas d'entrée.
   */
  async tagsFor(
    entity: TaggableEntity,
    ids: readonly number[]
  ): Promise<Map<number, TagSummary[]>> {
    const result = new Map<number, TagSummary[]>()
    if (ids.length === 0) return result
    const column = TAGGABLE_COLUMNS[entity]
    const rows = await db
      .from('taggings')
      .join('tags', 'tags.id', 'taggings.tag_id')
      .whereIn(`taggings.${column}`, [...ids])
      .orderBy('tags.normalized_name', 'asc')
      .select(`taggings.${column} as target_id`, 'tags.id', 'tags.name', 'tags.color')
    for (const row of rows) {
      const targetId = Number(row.target_id)
      const list = result.get(targetId) ?? []
      list.push({ id: Number(row.id), name: String(row.name), color: row.color })
      result.set(targetId, list)
    }
    return result
  }

  async #assertNameAvailable(organizationId: number, name: string, exceptId?: number) {
    const query = Tag.query()
      .where('organizationId', organizationId)
      .where('normalizedName', normalizeTagName(name))
    if (exceptId !== undefined) query.whereNot('id', exceptId)
    if (await query.first()) throw new TagNameTakenError(name)
  }

  async #assertBelowLimit(
    organizationId: number,
    adding: number,
    trx?: TransactionClientContract
  ): Promise<void> {
    const rows = await Tag.query({ client: trx })
      .where('organizationId', organizationId)
      .count('* as total')
    const total = Number(rows[0].$extras.total)
    if (total + adding > TAGS_PER_ORGANIZATION_LIMIT) {
      throw new TagLimitReachedError(TAGS_PER_ORGANIZATION_LIMIT)
    }
  }
}
