import {
  BoatEngineInstrumentKeyTakenError,
  BoatEquipmentNotFoundError,
} from '#exceptions/boat_errors'
import type Boat from '#models/boat'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import TagService from '#services/tag_service'
import { engineFamilyFromSignals } from '#shared/helpers/engine_family'
import type { BoatEnginePayload } from '#shared/types/boat'
import { assertBoatInUserOrg, toDateOrNull } from '#utils/boat_utils'
import { DEFAULT_EQUIPMENT_STATUS } from '#validators/boat_equipment'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export type { BoatEnginePayload }

@inject()
export default class BoatEngineService {
  constructor(
    private mediaService: MediaService,
    private tagService: TagService
  ) {}

  /**
   * Famille de motorisation (#574) : celle saisie, sinon la meilleure
   * déduction de `kind`/`fuel`/`strokeType`.
   *
   * Le formulaire propose la famille, il ne l'impose pas ; un moteur créé par
   * un import ou une API sans ce champ doit malgré tout arriver avec la même
   * valeur qu'un moteur backfillé par la migration — sans quoi la nomenclature
   * de pièces dépendrait de la porte d'entrée.
   */
  private resolveFamily(payload: BoatEnginePayload): string | null {
    return payload.family ?? engineFamilyFromSignals(payload)
  }

  /**
   * `instrumentKey` désigne un moteur de façon unique sur un bateau (#991) :
   * deux moteurs sous la même clé se partageraient le même `runTime`.
   */
  private async assertInstrumentKeyFree(boatId: number, key: string | null, exceptId?: number) {
    if (key === null) return
    const query = BoatEngine.query().where('boatId', boatId).where('instrumentKey', key)
    if (exceptId !== undefined) query.whereNot('id', exceptId)
    if (await query.first()) throw new BoatEngineInstrumentKeyTakenError()
  }

  async create(user: User, boat: Boat, payload: BoatEnginePayload) {
    assertBoatInUserOrg(user, boat)
    const instrumentKey = payload.instrumentKey ?? null
    await this.assertInstrumentKeyFree(boat.id, instrumentKey)

    const attributes = {
      boatId: boat.id,
      kind: payload.kind,
      status: payload.status ?? DEFAULT_EQUIPMENT_STATUS,
      fuel: payload.fuel ?? null,
      strokeType: payload.strokeType ?? null,
      family: this.resolveFamily(payload),
      brand: payload.brand ?? null,
      model: payload.model ?? null,
      // Rattachement au catalogue (#573) : `brand`/`model` restent alimentés,
      // ce sont eux le repli texte libre.
      engineModelId: payload.engineModelId ?? null,
      serialNumber: payload.serialNumber ?? null,
      manufacturedAt: toDateOrNull(payload.manufacturedAt),
      powerHp: payload.powerHp ?? null,
      // `hours` (live running total) starts equal to `installHours` (fixed
      // baseline captured at creation) — afterward it only moves via
      // incrementHours() and navigation log closures, never via update().
      hours: payload.installHours ?? null,
      installHours: payload.installHours ?? null,
      instrumentKey,
    }

    return db.transaction(async (trx) => {
      const engine = await BoatEngine.create(attributes, { client: trx })
      await this.syncTags(boat, engine, payload.tags, trx)
      return engine
    })
  }

  /** Remplace les tags du moteur (#1255) ; `undefined` les laisse inchangés. */
  private async syncTags(
    boat: Boat,
    engine: BoatEngine,
    names: string[] | undefined,
    trx: TransactionClientContract
  ) {
    if (names === undefined) return
    const target = { entity: 'boatEngine', id: engine.id } as const
    await this.tagService.syncTags(boat.organizationId, target, names, trx)
  }

  /**
   * Pose la clé sans enregistrer. Un autre moteur du calculateur : l'ancienne
   * base de `runTime` ne vaut plus rien (D6).
   */
  private async applyInstrumentKey(boat: Boat, engine: BoatEngine, key: string | null) {
    await this.assertInstrumentKeyFree(boat.id, key, engine.id)
    if (key !== engine.instrumentKey) engine.instrumentRunTimeS = null
    engine.instrumentKey = key
  }

  /** Relie (ou détache, avec `null`) un moteur à son identifiant Signal K (#1020). */
  async setInstrumentKey(user: User, boat: Boat, engineId: number, key: string | null) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    const normalized = key === null || key.trim() === '' ? null : key.trim()
    await this.applyInstrumentKey(boat, engine, normalized)
    await engine.save()
    return engine
  }

  async update(user: User, boat: Boat, engineId: number, payload: BoatEnginePayload) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    await this.applyInstrumentKey(boat, engine, payload.instrumentKey ?? null)

    // `hours` and `installHours` are intentionally not editable here: the
    // install baseline is fixed once at creation, and the running total only
    // moves via incrementHours() or a navigation log closure.
    engine.kind = payload.kind
    if (payload.status) engine.status = payload.status
    engine.fuel = payload.fuel ?? null
    engine.strokeType = payload.strokeType ?? null
    engine.family = this.resolveFamily(payload)
    engine.brand = payload.brand ?? null
    engine.model = payload.model ?? null
    engine.engineModelId = payload.engineModelId ?? null
    engine.serialNumber = payload.serialNumber ?? null
    engine.manufacturedAt = toDateOrNull(payload.manufacturedAt)
    engine.powerHp = payload.powerHp ?? null

    return db.transaction(async (trx) => {
      engine.useTransaction(trx)
      await engine.save()
      await this.syncTags(boat, engine, payload.tags, trx)
      return engine
    })
  }

  async delete(user: User, boat: Boat, engineId: number, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    if (org) {
      const parts = await BoatEnginePart.query().where('boatEngineId', engineId).select('id')
      for (const part of parts) {
        await this.mediaService.deleteAllForEntity(
          'boat_engine_part',
          part.id,
          CloudinaryFolders.boatEnginePart(org.slug, boat.id, engineId, part.id),
          org
        )
      }
      await this.mediaService.deleteAllForEntity(
        'boat_engine',
        engineId,
        CloudinaryFolders.boatEngine(org.slug, boat.id, engineId),
        org
      )
    }

    await engine.delete()
  }

  async updateStatus(user: User, boat: Boat, engineId: number, status: string) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    engine.status = status
    await engine.save()
  }

  async updateNotes(user: User, boat: Boat, engineId: number, notes: string | null) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    engine.notes = notes
    await engine.save()
  }

  async incrementHours(user: User, boat: Boat, engineId: number, incrementBy: number) {
    assertBoatInUserOrg(user, boat)

    const engine = await BoatEngine.query().where('id', engineId).where('boatId', boat.id).first()
    if (!engine) throw new BoatEquipmentNotFoundError()

    engine.hours = (engine.hours ?? 0) + Math.round(incrementBy)
    await engine.save()
    return engine
  }

  /**
   * Heures entières lues sur le calculateur (#991, D6). Même écriture monotone
   * que `incrementHours`, mais sans utilisateur ni vérification d'organisation :
   * l'appelant est la synchronisation, déjà bornée au bateau de la source.
   * La base de `runTime` avance de `hoursToAdd × 3600` — le reliquat de moins
   * d'une heure reste à lire au lot suivant.
   */
  async incrementHoursFromInstruments(
    engine: BoatEngine,
    hoursToAdd: number,
    trx?: TransactionClientContract
  ) {
    if (trx) engine.useTransaction(trx)
    engine.hours = (engine.hours ?? 0) + hoursToAdd
    engine.instrumentRunTimeS = (engine.instrumentRunTimeS ?? 0) + hoursToAdd * 3600
    await engine.save()
    return engine
  }
}
