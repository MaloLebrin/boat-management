import {
  AdminCatalogDuplicateError,
  AdminCatalogEntryNotFoundError,
  AdminCatalogInvalidNameError,
  AdminCatalogInvalidPeriodError,
  AdminCatalogParentNotFoundError,
  AdminCatalogTooManyAliasesError,
  AdminCatalogUnchangedError,
} from '#exceptions/platform_admin_errors'
import BoatBrand from '#models/boat_brand'
import BoatModel from '#models/boat_model'
import EngineBrand from '#models/engine_brand'
import EngineModel from '#models/engine_model'
import EnginePartReference from '#models/engine_part_reference'
import EquipmentBrand from '#models/equipment_brand'
import EquipmentModel from '#models/equipment_model'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { ADMIN_CATALOG_ALIASES_MAX, ADMIN_CATALOG_FIELDS } from '#shared/constants/admin_catalog'
import { normalizeCatalogText, slugifyCatalogName } from '#shared/helpers/boat_catalog'
import { isPgIntegerId } from '#shared/helpers/query'
import type { PlatformAdminActor } from '#shared/types/admin'
import type {
  AdminCatalogField,
  AdminCatalogInput,
  AdminCatalogValue,
  AdminCatalogValues,
  AdminSharedCatalogKind,
} from '#shared/types/admin_catalog'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import { DateTime } from 'luxon'

/** Taille de la colonne `slug` d'une marque ; celle d'un modèle est plus large. */
const SLUG_MAX_LENGTH = 120

const UNIQUE_VIOLATION = '23505'

interface WritableCatalog {
  model: LucidModel
  /** Attribut qui nomme l'entrée. */
  nameAttribute: 'name' | 'reference'
  parent: { model: LucidModel; attribute: string } | null
}

/** Les écritures passent par les modèles : leurs hooks vident le cache du catalogue. */
const CATALOGS: Record<AdminSharedCatalogKind, WritableCatalog> = {
  'boat-brands': { model: BoatBrand, nameAttribute: 'name', parent: null },
  'boat-models': {
    model: BoatModel,
    nameAttribute: 'name',
    parent: { model: BoatBrand, attribute: 'boatBrandId' },
  },
  'engine-brands': { model: EngineBrand, nameAttribute: 'name', parent: null },
  'engine-models': {
    model: EngineModel,
    nameAttribute: 'name',
    parent: { model: EngineBrand, attribute: 'engineBrandId' },
  },
  'engine-part-references': {
    model: EnginePartReference,
    nameAttribute: 'reference',
    parent: { model: EngineModel, attribute: 'engineModelId' },
  },
  'equipment-brands': { model: EquipmentBrand, nameAttribute: 'name', parent: null },
  'equipment-models': {
    model: EquipmentModel,
    nameAttribute: 'name',
    parent: { model: EquipmentBrand, attribute: 'equipmentBrandId' },
  },
}

/** Couples début / fin dont l'ordre est contrôlé. */
const PERIODS = [
  ['foundedYear', 'discontinuedYear'],
  ['productionStartYear', 'productionEndYear'],
] as const

/**
 * Ajout et correction d'une entrée des catalogues partagés (#1362). Une entrée
 * écrite ici porte `adminEditedAt` : les seeders, joués à chaque déploiement,
 * ne la réécrivent plus. Le slug et le parent sont figés à la création.
 */
@inject()
export default class AdminCatalogWriteService {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  /** Valeurs du formulaire de correction. */
  async values(kind: AdminSharedCatalogKind, id: number): Promise<AdminCatalogValues> {
    const row = isPgIntegerId(id) ? await CATALOGS[kind].model.find(id) : null
    if (!row) throw new AdminCatalogEntryNotFoundError()
    return this.#read(kind, row)
  }

  /** Crée l'entrée et rend son nom. */
  async create(
    kind: AdminSharedCatalogKind,
    input: AdminCatalogInput,
    actor: PlatformAdminActor
  ): Promise<string> {
    const { model: Model, nameAttribute, parent } = CATALOGS[kind]
    const name = String(input.values[nameAttribute])
    this.#assertPeriods(input.values)

    try {
      await db.transaction(async (trx) => {
        const row = new Model().useTransaction(trx)

        if (parent) {
          const parentRow = await parent.model
            .query({ client: trx })
            .where('id', input.parentId ?? 0)
            .first()
          if (!parentRow) throw new AdminCatalogParentNotFoundError()
          row.merge({ [parent.attribute]: input.parentId })
        }

        if (nameAttribute === 'name') {
          const slug = slugifyCatalogName(name).slice(0, SLUG_MAX_LENGTH).replace(/-+$/, '')
          if (!slug) throw new AdminCatalogInvalidNameError()
          await this.#assertAvailable(trx, kind, input.parentId ?? null, null, [
            slug,
            name,
            ...this.#aliases(input.values),
          ])
          row.merge({ slug })
        }

        row.merge({
          ...this.#toAttributes(ADMIN_CATALOG_FIELDS[kind], input.values),
          adminEditedAt: DateTime.now(),
        })
        await row.save()

        await this.platformAdminActionService.record(
          actor,
          {
            action: 'catalogEntryCreated',
            targetType: 'catalogEntry',
            targetId: String(row.$primaryKeyValue),
            organizationId: null,
            metadata: { before: null, after: name, catalog: kind },
          },
          trx
        )
      })
    } catch (error) {
      // Seconde référence pour la même pièce, ou slug déjà pris.
      if (isUniqueViolation(error)) throw new AdminCatalogDuplicateError(name)
      throw error
    }
    return name
  }

  /**
   * Un nom remplacé devient un alias : les saisies déjà enregistrées chez les
   * clients restent rapprochées de l'entrée. Leur texte n'est pas réécrit.
   */
  async update(
    kind: AdminSharedCatalogKind,
    id: number,
    values: AdminCatalogValues,
    actor: PlatformAdminActor
  ): Promise<void> {
    if (!isPgIntegerId(id)) throw new AdminCatalogEntryNotFoundError()
    const { model, nameAttribute, parent } = CATALOGS[kind]

    await db.transaction(async (trx) => {
      const row = await model.query({ client: trx }).where('id', id).forUpdate().first()
      if (!row) throw new AdminCatalogEntryNotFoundError()

      const before = this.#read(kind, row)
      const after = { ...before, ...values }
      const beforeName = String(before[nameAttribute])
      const afterName = String(after[nameAttribute])

      if (nameAttribute === 'name') {
        if (!normalizeCatalogText(afterName)) throw new AdminCatalogInvalidNameError()
        this.#keepFormerName(beforeName, after)
        const known = new Set([beforeName, ...this.#aliases(before)].map(normalizeCatalogText))
        await this.#assertAvailable(
          trx,
          kind,
          parent ? Number(row.$attributes[parent.attribute]) : null,
          id,
          // Un doublon déjà en base ne bloque pas une correction sans rapport.
          [afterName, ...this.#aliases(after)].filter(
            (form) => !known.has(normalizeCatalogText(form))
          )
        )
      }

      const changed = ADMIN_CATALOG_FIELDS[kind].filter(
        (field) => !field.createOnly && !sameValue(before[field.name], after[field.name])
      )
      if (changed.length === 0) throw new AdminCatalogUnchangedError()
      this.#assertPeriods(after)

      row.merge({ ...this.#toAttributes(changed, after), adminEditedAt: DateTime.now() })
      await row.save()

      await this.platformAdminActionService.record(
        actor,
        {
          action: 'catalogEntryUpdated',
          targetType: 'catalogEntry',
          targetId: String(id),
          organizationId: null,
          metadata: {
            before: beforeName,
            after: afterName,
            catalog: kind,
            fields: changed.map((field) => field.name),
          },
        },
        trx
      )
    })
  }

  #keepFormerName(formerName: string, after: AdminCatalogValues): void {
    const former = normalizeCatalogText(formerName)
    const forms = [String(after.name), ...this.#aliases(after)].map(normalizeCatalogText)
    if (!former || forms.includes(former)) return
    const aliases = [...this.#aliases(after), formerName]
    // Au-delà, le formulaire refuserait toute correction suivante.
    if (aliases.length > ADMIN_CATALOG_ALIASES_MAX) throw new AdminCatalogTooManyAliasesError()
    after.aliases = aliases
  }

  /**
   * Aucune autre entrée — de la même marque, pour un modèle — ne porte un de ces
   * noms. Le verrou, tenu jusqu'au commit, fait se suivre deux écritures
   * simultanées du même référentiel : aucun index ne voit « Sea-Doo » et
   * « Seadoo » comme un doublon.
   */
  async #assertAvailable(
    trx: TransactionClientContract,
    kind: AdminSharedCatalogKind,
    parentId: number | null,
    ownId: number | null,
    forms: string[]
  ): Promise<void> {
    const wanted = new Set(forms.map(normalizeCatalogText).filter(Boolean))
    if (wanted.size === 0) return
    await trx.rawQuery('select pg_advisory_xact_lock(hashtext(?))', [`admin_catalog:${kind}`])

    const { model, parent } = CATALOGS[kind]
    const query = model.query({ client: trx }).select('id', 'slug', 'name', 'aliases')
    if (parent) query.where(parent.attribute, parentId ?? 0)
    if (ownId !== null) query.whereNot('id', ownId)

    for (const row of await query) {
      const { slug, name, aliases } = row.$attributes as {
        slug: string
        name: string
        aliases: string[] | null
      }
      if ([slug, name, ...(aliases ?? [])].some((form) => wanted.has(normalizeCatalogText(form)))) {
        throw new AdminCatalogDuplicateError(name)
      }
    }
  }

  #assertPeriods(values: AdminCatalogValues): void {
    for (const [start, end] of PERIODS) {
      const from = values[start]
      const to = values[end]
      if (typeof from === 'number' && typeof to === 'number' && to < from) {
        throw new AdminCatalogInvalidPeriodError()
      }
    }
  }

  #aliases(values: AdminCatalogValues): string[] {
    return Array.isArray(values.aliases) ? values.aliases : []
  }

  /** Attributs du modèle en valeurs de formulaire : dates en `YYYY-MM-DD`, décimaux en nombres. */
  #read(kind: AdminSharedCatalogKind, row: LucidRow): AdminCatalogValues {
    return Object.fromEntries(
      ADMIN_CATALOG_FIELDS[kind].map((field) => [field.name, this.#readValue(field, row)])
    )
  }

  #readValue(field: AdminCatalogField, row: LucidRow): AdminCatalogValue {
    const value: unknown = row.$attributes[field.name] ?? null
    if (field.type === 'aliases') return Array.isArray(value) ? value : []
    if (value === null) return null
    if (value instanceof DateTime) return value.toISODate()
    // PostgreSQL rend un `decimal` en chaîne.
    if (field.type === 'decimal') return Number(value)
    return value as AdminCatalogValue
  }

  #toAttributes(
    fields: readonly AdminCatalogField[],
    values: AdminCatalogValues
  ): Record<string, unknown> {
    return Object.fromEntries(
      fields
        .filter((field) => values[field.name] !== undefined)
        .map((field) => {
          const value = values[field.name]
          if (field.type === 'date' && typeof value === 'string') {
            return [field.name, DateTime.fromISO(value)]
          }
          if (field.type === 'aliases') {
            const aliases = [...new Set(this.#aliases(values))]
            return [field.name, aliases.length > 0 ? aliases : null]
          }
          return [field.name, value]
        })
    )
  }
}

/** L'ordre d'une liste (catégories, alias) ne porte pas de sens. */
function sameValue(before: AdminCatalogValue, after: AdminCatalogValue): boolean {
  const key = (value: AdminCatalogValue) =>
    JSON.stringify(Array.isArray(value) ? [...value].sort() : value)
  return key(before) === key(after)
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === UNIQUE_VIOLATION
}
