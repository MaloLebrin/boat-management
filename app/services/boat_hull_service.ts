import {
  BoatNotFoundError,
  InvalidBoatHullError,
  RegistrationNumberTakenError,
} from '#exceptions/boat_errors'
import { assertBoatIdentityNotHeldByTrash } from '#services/boat_trash_identity'
import { UserNotInOrganizationError } from '#exceptions/organization_errors'
import Boat from '#models/boat'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatIncident from '#models/boat_incident'
import BoatRig from '#models/boat_rig'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatSail from '#models/boat_sail'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import SpotService from '#services/spot_service'
import type { BoatHullPayload } from '#shared/types/boat'
import type { SimulatorBoatInput } from '#shared/types/simulator'

import BoatPositionHistory from '#models/boat_position_history'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'
import { assertBoatInUserOrg, toDateOrNull } from '#utils/boat_utils'

export type { BoatHullPayload }

/**
 * Detects the PostgreSQL unique-violation (23505) raised by the
 * (organization_id, registration_number) index, so a duplicate registration
 * number surfaces as a business error instead of a raw 500.
 */
function isRegistrationNumberConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const err = error as { code?: unknown; constraint?: unknown }
  return (
    err.code === '23505' &&
    typeof err.constraint === 'string' &&
    err.constraint.includes('registration_number')
  )
}

@inject()
export default class BoatHullService {
  constructor(
    private mediaService: MediaService,
    private spotService: SpotService
  ) {}

  async listForUser(user: User) {
    if (user.organizationId === null) return []

    return await Boat.query()
      .where('organizationId', user.organizationId)
      .preload('engines')
      .preload('sails')
      .preload('rig')
      .orderBy('id', 'desc')
  }

  async getForUserOrFail(user: User, boatId: number) {
    if (user.organizationId === null) throw new BoatNotFoundError()

    const boat = await Boat.query()
      .where('id', boatId)
      .where('organizationId', user.organizationId)
      .preload('engines')
      .preload('sails')
      .preload('rig')
      .first()

    if (!boat) throw new BoatNotFoundError()
    return boat
  }

  /**
   * Bateau de l'organisation avec ses moteurs (simulateur, #1066). Introuvable
   * ou hors organisation : `E_ROW_NOT_FOUND`, donc 404 — comme avant le
   * déplacement depuis le controller.
   */
  async getWithEnginesForOrganizationOrFail(boatId: number, organizationId: number) {
    return await Boat.query()
      .where('id', boatId)
      .where('organizationId', organizationId)
      .preload('engines')
      .firstOrFail()
  }

  /** Moteurs et leurs pièces, pour le carnet d'entretien PDF. */
  async loadEnginesWithParts(boat: Boat): Promise<void> {
    await boat.load('engines', (q) => q.preload('parts'))
  }

  /**
   * Sécurité et équipement générique, que `getForUserOrFail` ne précharge
   * pas : la modale de tâche d'un incident en a besoin.
   */
  async loadSafetyAndGenericEquipment(boat: Boat): Promise<void> {
    await Promise.all([boat.load('safetyEquipment'), boat.load('genericEquipment')])
  }

  async getFullDetailForUser(user: User, boatId: number) {
    if (user.organizationId === null) throw new BoatNotFoundError()

    const boat = await Boat.query()
      .where('id', boatId)
      .where('organizationId', user.organizationId)
      .first()

    if (!boat) throw new BoatNotFoundError()

    await Promise.all([
      boat.load('engines'),
      boat.load('sails'),
      boat.load('rig'),
      boat.load('safetyEquipment'),
      boat.load('genericEquipment'),
      boat.load('spot', (q) =>
        q
          .preload('pontoon', (pq) => pq.preload('port'))
          .preload('mouillage', (mq) => mq.preload('port'))
      ),
    ])

    return boat
  }

  async getPositionHistory(boatId: number) {
    return await BoatPositionHistory.query()
      .where('boatId', boatId)
      .preload('spot', (q) =>
        q
          .preload('pontoon', (pq) => pq.preload('port'))
          .preload('mouillage', (mq) => mq.preload('port'))
      )
      .orderBy('startedAt', 'desc')
      .limit(20)
  }

  async createForUser(user: User, payload: BoatHullPayload) {
    if (user.organizationId === null) {
      throw new UserNotInOrganizationError()
    }

    const organizationId = user.organizationId

    if (
      payload.propulsionType === 'sailboat' &&
      (payload.mastHeightM === null || payload.mastHeightM === undefined)
    ) {
      throw new InvalidBoatHullError('mastHeightM is required when propulsionType is sailboat')
    }

    if (payload.spotId !== null && payload.spotId !== undefined) {
      await this._assertSpotInUserOrg(user, payload.spotId)
    }

    await assertBoatIdentityNotHeldByTrash({
      organizationId,
      name: payload.name,
      registrationNumber: payload.registrationNumber ?? null,
    })

    let boat: Boat
    try {
      boat = await db.transaction(async (trx) => {
        if (payload.spotId !== null && payload.spotId !== undefined)
          await this._evictSpotOccupant(payload.spotId, undefined, trx)

        const created = await Boat.create(
          {
            organizationId,
            name: payload.name,
            registrationNumber: payload.registrationNumber ?? null,
            type: payload.type ?? null,
            category: payload.category ?? null,
            manufacturedAt: toDateOrNull(payload.manufacturedAt),

            propulsionType: payload.propulsionType ?? null,
            lengthM: payload.lengthM ?? null,
            beamM: payload.beamM ?? null,
            draftM: payload.draftM ?? null,
            mastHeightM: payload.mastHeightM ?? null,
            hullMaterial: payload.hullMaterial ?? null,
            yearBuilt: payload.yearBuilt ?? null,
            manufacturer: payload.manufacturer ?? null,
            model: payload.model ?? null,

            homePort: payload.homePort ?? null,
            navigationCategory: payload.navigationCategory ?? null,
            armamentZone: payload.armamentZone ?? null,
            hullIdentificationNumber: payload.hullIdentificationNumber ?? null,
            francisationNumber: payload.francisationNumber ?? null,
            flagCountry: payload.flagCountry ?? null,
            maxPersons: payload.maxPersons ?? null,

            mmsi: payload.mmsi ?? null,
            imoNumber: payload.imoNumber ?? null,

            spotId: payload.spotId ?? null,
          },
          { client: trx }
        )

        if (created.spotId !== null) {
          await this._logBerthChange(created, created.spotId, trx)
        }

        return created
      })
    } catch (error) {
      if (isRegistrationNumberConflict(error)) throw new RegistrationNumberTakenError()
      throw error
    }

    await boat.load('engines')
    await boat.load('sails')
    await boat.load('rig')
    return boat
  }

  async updateForUser(user: User, boat: Boat, payload: BoatHullPayload) {
    assertBoatInUserOrg(user, boat)

    if (
      payload.propulsionType === 'sailboat' &&
      (payload.mastHeightM === null || payload.mastHeightM === undefined)
    ) {
      throw new InvalidBoatHullError('mastHeightM is required when propulsionType is sailboat')
    }

    await assertBoatIdentityNotHeldByTrash({
      organizationId: boat.organizationId,
      name: payload.name,
      registrationNumber: payload.registrationNumber ?? null,
      exceptBoatId: boat.id,
    })

    boat.name = payload.name
    boat.registrationNumber = payload.registrationNumber ?? null
    // `type` n'est plus alimenté par le formulaire (#571) : on ne l'écrase que
    // s'il est explicitement fourni, sans quoi une simple édition effacerait la
    // valeur texte libre historique.
    if (payload.type !== undefined) boat.type = payload.type
    boat.category = payload.category ?? null
    boat.manufacturedAt = toDateOrNull(payload.manufacturedAt)

    boat.propulsionType = payload.propulsionType ?? null
    boat.lengthM = payload.lengthM ?? null
    boat.beamM = payload.beamM ?? null
    boat.draftM = payload.draftM ?? null
    boat.mastHeightM = payload.mastHeightM ?? null
    boat.hullMaterial = payload.hullMaterial ?? null
    boat.yearBuilt = payload.yearBuilt ?? null
    boat.manufacturer = payload.manufacturer ?? null
    boat.model = payload.model ?? null

    boat.homePort = payload.homePort ?? null
    boat.navigationCategory = payload.navigationCategory ?? null
    boat.armamentZone = payload.armamentZone ?? null
    boat.hullIdentificationNumber = payload.hullIdentificationNumber ?? null
    boat.francisationNumber = payload.francisationNumber ?? null
    boat.flagCountry = payload.flagCountry ?? null
    boat.maxPersons = payload.maxPersons ?? null

    if (payload.mmsi !== undefined) boat.mmsi = payload.mmsi ?? null
    if (payload.imoNumber !== undefined) boat.imoNumber = payload.imoNumber ?? null

    try {
      if (payload.spotId !== undefined) {
        const newSpotId = payload.spotId ?? null

        if (newSpotId !== null) {
          await this._assertSpotInUserOrg(user, newSpotId)
        }

        if (newSpotId !== boat.spotId) {
          await db.transaction(async (trx) => {
            if (newSpotId !== null) await this._evictSpotOccupant(newSpotId, boat.id, trx)
            await this._logBerthChange(boat, newSpotId, trx)
            boat.useTransaction(trx)
            boat.spotId = newSpotId
            await boat.save()
          })
        } else {
          await boat.save()
        }
      } else {
        await boat.save()
      }
    } catch (error) {
      if (isRegistrationNumberConflict(error)) throw new RegistrationNumberTakenError()
      throw error
    }

    await boat.load('engines')
    await boat.load('sails')
    await boat.load('rig')
    return boat
  }

  /**
   * Suppression physique : médias Cloudinary puis lignes. Réservée à la purge
   * (30 jours ou « supprimer définitivement »). La suppression utilisateur
   * passe par `BoatTrashService.trash`.
   *
   * Note: media cleanup runs before the DB delete. If any deleteAllForEntity call throws
   * midway (e.g. DB error on the 2nd engine's parts), quota is already decremented for the
   * entities cleaned so far but the boat record remains in DB — a partial-saga inconsistency.
   * Risk is low (requires a mid-loop DB error); manual quota correction would be needed.
   */
  async purgePhysically(boat: Boat, org: Organization) {
    if (boat.organizationId !== org.id) throw new BoatNotFoundError()

    const engines = await BoatEngine.query().where('boatId', boat.id).select('id')
    for (const engine of engines) {
      const parts = await BoatEnginePart.query().where('boatEngineId', engine.id).select('id')
      for (const part of parts) {
        await this.mediaService.deleteAllForEntity(
          'boat_engine_part',
          part.id,
          CloudinaryFolders.boatEnginePart(org.slug, boat.id, engine.id, part.id),
          org
        )
      }
      await this.mediaService.deleteAllForEntity(
        'boat_engine',
        engine.id,
        CloudinaryFolders.boatEngine(org.slug, boat.id, engine.id),
        org
      )
    }

    const sails = await BoatSail.query().where('boatId', boat.id).select('id')
    for (const sail of sails) {
      await this.mediaService.deleteAllForEntity(
        'boat_sail',
        sail.id,
        CloudinaryFolders.boatSail(org.slug, boat.id, sail.id),
        org
      )
    }

    const rig = await BoatRig.query().where('boatId', boat.id).first()
    if (rig) {
      await this.mediaService.deleteAllForEntity(
        'boat_rig',
        rig.id,
        CloudinaryFolders.boatRig(org.slug, boat.id),
        org
      )
    }

    const genericEquipment = await BoatGenericEquipment.query()
      .where('boatId', boat.id)
      .select('id')
    for (const item of genericEquipment) {
      await this.mediaService.deleteAllForEntity(
        'boat_generic_equipment',
        item.id,
        CloudinaryFolders.boatGenericEquipment(org.slug, boat.id, item.id),
        org
      )
    }

    const safetyEquipment = await BoatSafetyEquipment.query().where('boatId', boat.id).select('id')
    for (const item of safetyEquipment) {
      await this.mediaService.deleteAllForEntity(
        'boat_safety_equipment',
        item.id,
        CloudinaryFolders.boatSafetyEquipment(org.slug, boat.id, item.id),
        org
      )
    }

    // Photos d'incident (#814) — l'incident lui-même part en CASCADE avec le bateau.
    const incidents = await BoatIncident.query().where('boatId', boat.id).select('id')
    for (const incident of incidents) {
      await this.mediaService.deleteAllForEntity(
        'boat_incident',
        incident.id,
        CloudinaryFolders.boatIncident(org.slug, boat.id, incident.id),
        org
      )
    }

    await this.mediaService.deleteAllForEntity(
      'boat',
      boat.id,
      CloudinaryFolders.boat(org.slug, boat.id),
      org
    )

    await BoatEngine.query().where('boatId', boat.id).delete()
    await BoatSail.query().where('boatId', boat.id).delete()
    await BoatRig.query().where('boatId', boat.id).delete()
    await boat.delete()
  }

  async updateAssignment(boat: Boat, payload: { spotId: number | null }) {
    await db.transaction(async (trx) => {
      if (payload.spotId !== null) await this._evictSpotOccupant(payload.spotId, boat.id, trx)
      boat.useTransaction(trx)
      boat.spotId = payload.spotId
      await boat.save()
      await this._logBerthChange(boat, payload.spotId, trx)
    })

    return boat
  }

  private async _evictSpotOccupant(
    spotId: number,
    excludeBoatId?: number,
    trx?: TransactionClientContract
  ) {
    const query = Boat.query({ client: trx }).where('spotId', spotId).forUpdate()
    if (excludeBoatId !== undefined) query.whereNot('id', excludeBoatId)
    const occupant = await query.first()
    if (occupant) {
      await this._logBerthChange(occupant, null, trx)
      occupant.useTransaction(trx!)
      occupant.spotId = null
      await occupant.save()
    }
  }

  private async _logBerthChange(
    boat: Boat,
    newSpotId: number | null,
    trx?: TransactionClientContract
  ) {
    // Ne clôt que le séjour en cours : le dernier point de position du bateau
    // n'a rien à voir avec son amarrage et reste ouvert (#722).
    await BoatPositionHistory.closeOpenOfKind(boat.id, 'berth', trx)

    if (newSpotId !== null) {
      await BoatPositionHistory.create(
        {
          boatId: boat.id,
          kind: 'berth',
          spotId: newSpotId,
          startedAt: DateTime.now(),
          endedAt: null,
        },
        { client: trx }
      )
    }
  }

  /**
   * Create a boat from simulator session data
   */
  async createFromSimulator(organizationId: number, data: SimulatorBoatInput): Promise<Boat> {
    const propulsionType =
      data.boatType === 'motorboat' || data.boatType === 'rib' ? 'motorboat' : data.boatType

    return await Boat.create({
      organizationId,
      name: `Mon bateau ${data.boatType} ${data.lengthM}m`,
      propulsionType,
      lengthM: data.lengthM,
      yearBuilt: data.yearBuilt,
      navigationCategory: data.navigationCategory,
      type: data.boatType,
    })
  }

  private async _assertSpotInUserOrg(user: User, spotId: number) {
    await this.spotService.getForUserOrFail(user, spotId)
  }
}
