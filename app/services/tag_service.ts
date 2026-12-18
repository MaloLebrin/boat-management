import { TagLimitReachedError, TagNameTakenError, TagNotFoundError } from '#exceptions/tag_errors'
import Tag from '#models/tag'
import { TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { cleanTagName, defaultTagColor, normalizeTagName } from '#shared/helpers/tag'
import type { TagPayload } from '#shared/types/tag'
import { inject } from '@adonisjs/core'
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
