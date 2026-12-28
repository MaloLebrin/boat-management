import BoatBattery from '#models/boat_battery'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatInstrumentDevice from '#models/boat_instrument_device'
import BoatRig from '#models/boat_rig'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatSail from '#models/boat_sail'
import BoatTank from '#models/boat_tank'
import InventoryItem from '#models/inventory_item'
import type User from '#models/user'
import BoatListService from '#services/boat_list_service'
import BoatOwnerService from '#services/boat_owner_service'
import ObjectTagService from '#services/object_tag_service'
import OrganizationModuleService from '#services/organization_module_service'
import { TAGGABLE_COLUMNS } from '#shared/constants/tags'
import { engineLabelWithStroke } from '#shared/helpers/engine_stroke'
import { instrumentDeviceName } from '#shared/helpers/instrument_inventory'
import { normalizeTagName, rankTagNames } from '#shared/helpers/tag'
import {
  ASSISTANT_TAG_SUGGESTIONS_MAX,
  ASSISTANT_TAGGED_OBJECTS_MAX,
  ASSISTANT_TOOL_RESULT_MAX_CHARS,
  type AssistantTaggedObject,
  type AssistantTaggedObjects,
  type AssistantTaggedObjectsError,
  type AssistantTaggedObjectsQuery,
  type AssistantToolPlanFlag,
} from '#shared/types/assistant_tools'
import type { Capability } from '#shared/types/permissions'
import type { TaggableEntity } from '#shared/types/tag'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { LucidModel } from '@adonisjs/lucid/types/model'

/** Longueur max d'un libellé ou d'un nom de bateau dans une ligne. */
const MAX_LABEL_LENGTH = 80

/** Périmètre d'une recherche, tiré du contexte authentifié. */
interface SearchScope {
  organizationId: number
  tagId: number
  boatIds: number[]
}

/** Première page d'une entité (`ASSISTANT_TAGGED_OBJECTS_MAX` lignes) et total. */
interface EntityMatches {
  total: number
  rows: { id: number; label: string; boatId: number | null }[]
}

interface EntityResolver {
  /** Rattachée à un bateau : bornée à `boatIds`, et filtrable par bateau. */
  onBoat: boolean
  /** Droit et plan exigés en plus de ceux de l'outil. */
  requires?: { capability: Capability; planFlag: AssistantToolPlanFlag }
  find(scope: SearchScope): Promise<EntityMatches>
}

/** Sous-requête : ids des objets d'une entité qui portent le tag. */
function taggedIds(entity: TaggableEntity, tagId: number) {
  const column = TAGGABLE_COLUMNS[entity]
  return db.from('taggings').where('tag_id', tagId).whereNotNull(column).select(column)
}

function engineLabel(engine: BoatEngine): string {
  const base = [engine.brand, engine.model].filter(Boolean).join(' ') || `#${engine.id}`
  return engineLabelWithStroke(base, engine)
}

/**
 * Équipement qui porte lui-même `boatId` (#1329) : seuls changent le modèle et
 * la colonne qui le nomme.
 */
function boatEquipment(
  entity: TaggableEntity,
  model: LucidModel,
  labelColumn: string
): EntityResolver {
  return {
    onBoat: true,
    async find({ tagId, boatIds }) {
      const page = await model
        .query()
        .select(['id', 'boatId', labelColumn])
        .whereIn('boatId', boatIds)
        .whereIn('id', taggedIds(entity, tagId))
        .orderBy('id', 'asc')
        .paginate(1, ASSISTANT_TAGGED_OBJECTS_MAX)
      return {
        total: page.total,
        rows: page.all().map((row) => ({
          id: Number(row.$getAttribute('id')),
          label: String(row.$getAttribute(labelColumn)),
          boatId: Number(row.$getAttribute('boatId')),
        })),
      }
    },
  }
}

/**
 * Résolution par entité. Le `Record` est exhaustif : une entité ajoutée à
 * `TAGGABLE_COLUMNS` sans résolution fait échouer le typecheck.
 */
const RESOLVERS: Record<TaggableEntity, EntityResolver> = {
  boatEngine: {
    onBoat: true,
    async find({ tagId, boatIds }) {
      const page = await BoatEngine.query()
        .select(['id', 'boatId', 'brand', 'model', 'strokeType', 'family', 'fuel', 'kind'])
        .whereIn('boatId', boatIds)
        .whereIn('id', taggedIds('boatEngine', tagId))
        .orderBy('id', 'asc')
        .paginate(1, ASSISTANT_TAGGED_OBJECTS_MAX)
      return {
        total: page.total,
        rows: page.all().map((engine) => ({
          id: engine.id,
          label: engineLabel(engine),
          boatId: engine.boatId,
        })),
      }
    },
  },
  boatEnginePart: {
    onBoat: true,
    async find({ tagId, boatIds }) {
      const page = await BoatEnginePart.query()
        .select(['id', 'boatEngineId', 'designation'])
        .whereIn('boatEngineId', db.from('boat_engines').whereIn('boat_id', boatIds).select('id'))
        .whereIn('id', taggedIds('boatEnginePart', tagId))
        .preload('engine', (q) =>
          q.select(['id', 'boatId', 'brand', 'model', 'strokeType', 'family', 'fuel', 'kind'])
        )
        .orderBy('id', 'asc')
        .paginate(1, ASSISTANT_TAGGED_OBJECTS_MAX)
      return {
        total: page.total,
        rows: page.all().map((part) => ({
          id: part.id,
          label: `${part.designation} (${engineLabel(part.engine)})`,
          boatId: part.engine.boatId,
        })),
      }
    },
  },
  inventoryItem: {
    onBoat: false,
    // Mêmes gardes que l'outil `inventory_status`.
    requires: { capability: 'inventory.view', planFlag: 'canManageInventory' },
    async find({ organizationId, tagId }) {
      const page = await InventoryItem.query()
        .select(['id', 'name'])
        .where('organizationId', organizationId)
        .whereIn('id', taggedIds('inventoryItem', tagId))
        .orderBy('name', 'asc')
        .orderBy('id', 'asc')
        .paginate(1, ASSISTANT_TAGGED_OBJECTS_MAX)
      return {
        total: page.total,
        rows: page.all().map((item) => ({ id: item.id, label: item.name, boatId: null })),
      }
    },
  },
  boatGenericEquipment: boatEquipment('boatGenericEquipment', BoatGenericEquipment, 'name'),
  boatSail: boatEquipment('boatSail', BoatSail, 'sailType'),
  boatBattery: boatEquipment('boatBattery', BoatBattery, 'name'),
  boatSafetyEquipment: boatEquipment('boatSafetyEquipment', BoatSafetyEquipment, 'equipmentType'),
  boatTank: boatEquipment('boatTank', BoatTank, 'name'),
  boatRig: boatEquipment('boatRig', BoatRig, 'rigType'),
  boatInstrumentDevice: {
    onBoat: true,
    // Même garde de plan que l'onglet Instruments, où ces appareils se lisent.
    requires: { capability: 'boats.view', planFlag: 'canConnectInstruments' },
    async find({ tagId, boatIds }) {
      const page = await BoatInstrumentDevice.query()
        .select(['id', 'sourceId', 'label', 'manufacturer', 'model'])
        .whereIn(
          'sourceId',
          db.from('boat_instrument_sources').whereIn('boat_id', boatIds).select('id')
        )
        .whereIn('id', taggedIds('boatInstrumentDevice', tagId))
        .preload('source', (q) => q.select(['id', 'boatId']))
        .orderBy('id', 'asc')
        .paginate(1, ASSISTANT_TAGGED_OBJECTS_MAX)
      return {
        total: page.total,
        rows: page.all().map((device) => ({
          id: device.id,
          label: instrumentDeviceName(device),
          boatId: device.source.boatId,
        })),
      }
    },
  },
}

const ENTITIES = Object.keys(RESOLVERS) as TaggableEntity[]

/** Une ligne de chaque type à tour de rôle : une troncature n'efface aucun type. */
function interleave<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((list) => list.length))
  return Array.from({ length: longest }, (_, index) =>
    lists.filter((list) => index < list.length).map((list) => list[index])
  ).flat()
}

/**
 * « Qu'est-ce qui est tagué hivernage ? » (#1330) : les objets qui portent un
 * tag, toutes entités confondues, pour l'outil `list_tagged_objects`.
 *
 * L'organisation, les bateaux visibles et les droits viennent de l'utilisateur
 * authentifié, jamais des arguments du modèle. Les tags sont lus par
 * `ObjectTagService`, donc derrière le flag `tags`.
 */
@inject()
export default class AssistantTaggedObjectsService {
  constructor(
    private boatListService: BoatListService,
    private boatOwnerService: BoatOwnerService,
    private moduleService: OrganizationModuleService,
    private objectTagService: ObjectTagService
  ) {}

  async search(
    user: User,
    query: AssistantTaggedObjectsQuery
  ): Promise<AssistantTaggedObjects | AssistantTaggedObjectsError> {
    const organizationId = user.organizationId
    if (organizationId === null) return { error: 'No organization' }

    const catalogue = await this.objectTagService.options(organizationId)
    const key = normalizeTagName(query.tag)
    const tag = catalogue.find((candidate) => normalizeTagName(candidate.name) === key)
    if (tag === undefined) {
      if (catalogue.length === 0) return { error: 'The organization has no tags' }
      return {
        error: 'Unknown tag. Closest existing tags are listed in availableTags',
        availableTags: rankTagNames(
          query.tag,
          catalogue.map((candidate) => candidate.name)
        ).slice(0, ASSISTANT_TAG_SUGGESTIONS_MAX),
        totalTags: catalogue.length,
      }
    }

    const boats = await this.#visibleBoats(user, organizationId)
    if (query.boatId !== null && !boats.has(query.boatId)) {
      return { error: 'Boat not found in your fleet' }
    }

    const allowed = await this.#allowedEntities(user, organizationId)
    if (query.type !== null && !allowed.includes(query.type)) {
      return { error: `Objects of type "${query.type}" are not available for this user` }
    }
    if (query.type !== null && query.boatId !== null && !RESOLVERS[query.type].onBoat) {
      return { error: `Objects of type "${query.type}" belong to no boat: retry without boatId` }
    }

    const entities = allowed.filter(
      (entity) =>
        (query.type === null || entity === query.type) &&
        (query.boatId === null || RESOLVERS[entity].onBoat)
    )
    const scope: SearchScope = {
      organizationId,
      tagId: tag.id,
      boatIds: query.boatId === null ? [...boats.keys()] : [query.boatId],
    }

    const totalsByType: Partial<Record<TaggableEntity, number>> = {}
    const lists: AssistantTaggedObject[][] = []
    for (const entity of entities) {
      const { total, rows } = await RESOLVERS[entity].find(scope)
      totalsByType[entity] = total
      const tags = await this.objectTagService.tagsFor(
        organizationId,
        entity,
        rows.map((row) => row.id)
      )
      lists.push(
        rows.map((row) => ({
          type: entity,
          id: row.id,
          label: row.label.slice(0, MAX_LABEL_LENGTH),
          boatId: row.boatId,
          boatName:
            row.boatId === null
              ? null
              : (boats.get(row.boatId)?.slice(0, MAX_LABEL_LENGTH) ?? null),
          tags: (tags.get(row.id) ?? []).map(({ name }) => name),
        }))
      )
    }

    return this.#fit({
      tag: tag.name,
      total: Object.values(totalsByType).reduce((sum, count) => sum + count, 0),
      totalsByType,
      truncated: false,
      objects: interleave(lists).slice(0, ASSISTANT_TAGGED_OBJECTS_MAX),
    })
  }

  /**
   * Retire des lignes jusqu'à tenir dans `ASSISTANT_TOOL_RESULT_MAX_CHARS` :
   * au-delà, la sérialisation couperait le JSON au milieu d'un objet.
   */
  #fit(result: AssistantTaggedObjects): AssistantTaggedObjects {
    const objects = [...result.objects]
    const build = () => ({ ...result, truncated: objects.length < result.total, objects })
    while (objects.length > 0 && JSON.stringify(build()).length > ASSISTANT_TOOL_RESULT_MAX_CHARS) {
      objects.pop()
    }
    return build()
  }

  /**
   * Bateaux que l'utilisateur peut voir, corbeille exclue. `listNamesForOrg`
   * rend toute la flotte quel que soit le rôle : un propriétaire de bateau est
   * borné ici à ses bateaux, même si l'outil (`boats.view`) ne lui est pas
   * proposé aujourd'hui.
   */
  async #visibleBoats(user: User, organizationId: number): Promise<Map<number, string>> {
    const role = await user.getEffectiveRoleInOrg(organizationId)
    if (role !== 'boat_owner') {
      const fleet = await this.boatListService.listNamesForOrg(user)
      return new Map(fleet.map((boat) => [boat.id, boat.name]))
    }
    const owned = await this.boatOwnerService.listOwnedBoats(user)
    const boats = owned.filter((boat) => boat.organizationId === organizationId)
    return new Map(boats.map((boat) => [boat.id, boat.name]))
  }

  async #allowedEntities(user: User, organizationId: number): Promise<TaggableEntity[]> {
    if (user.organization === undefined) await user.load('organization')
    const quotas = await this.moduleService.getEffectiveQuotas(user.organization)
    const allowed: TaggableEntity[] = []
    for (const entity of ENTITIES) {
      const { requires } = RESOLVERS[entity]
      if (
        requires === undefined ||
        (quotas[requires.planFlag] &&
          (await user.hasPermission(organizationId, requires.capability)))
      ) {
        allowed.push(entity)
      }
    }
    return allowed
  }
}
