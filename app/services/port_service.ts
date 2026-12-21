import Boat from '#models/boat'
import MarinaStay from '#models/marina_stay'
import MooringContract from '#models/mooring_contract'
import Mouillage from '#models/mouillage'
import Organization from '#models/organization'
import Pontoon from '#models/pontoon'
import Port from '#models/port'
import Spot from '#models/spot'
import type User from '#models/user'
import { canManagePortsFor } from '#shared/helpers/plan'
import { spotEffectiveStatus } from '#shared/helpers/marina'
import { MARINA_STAY_ACTIVE_STATUSES } from '#shared/constants/marina'
import type { PortSpotRow } from '#shared/types/port'
import db from '@adonisjs/lucid/services/db'
import {
  PortHasActiveBookingError,
  PortHasBoatsError,
  PortNotFoundError,
} from '#exceptions/port_errors'
import { hasActiveMarinaBooking } from '#services/spot_service'
import { UserNotInOrganizationError } from '#exceptions/organization_errors'
import type { PortAggRow, PortNameOption, PortPayload } from '#shared/types/port'
import { inject } from '@adonisjs/core'

function assertPortInUserOrg(user: User, port: Port) {
  if (user.organizationId === null || user.organizationId !== port.organizationId) {
    throw new PortNotFoundError()
  }
}

@inject()
export default class PortService {
  /**
   * Un plan Starter — et, quel que soit son plan, une organisation déclarée
   * particulier — n'a pas accès à la cartographie de port (#604) : ses listes
   * sont vides, ce qui escamote d'un coup toutes les surfaces qui les
   * consomment (sélecteur de place du formulaire bateau, ports du carnet de
   * bord, escales du budget, carte ports du dashboard) sans que chacune ait à
   * connaître le plan. Les routes `/ports/*` elles-mêmes sont fermées en amont
   * par `RequirePortsPlanMiddleware`.
   *
   * Compte sans organisation (#279) : traité comme un accès fermé, pas comme
   * une erreur — les appelants attendent une liste.
   *
   * Renvoie l'`organizationId` sur lequel lister, ou `null` si l'accès est
   * fermé — la forme `number | null` évite aux appelants de refaire le
   * rétrécissement de type sur `user.organizationId`.
   */
  async #listableOrgId(user: User): Promise<number | null> {
    if (user.organizationId === null) return null
    const org = await Organization.query()
      .where('id', user.organizationId)
      .select('id', 'plan', 'type')
      .first()
    if (org === null || !canManagePortsFor(org.plan, org.type)) return null
    return user.organizationId
  }

  async listForUser(user: User) {
    const organizationId = await this.#listableOrgId(user)
    if (organizationId === null) return []

    const ports = await Port.query()
      .where('organizationId', organizationId)
      .withCount('pontoons')
      .withCount('mouillages')
      .orderBy('name', 'asc')

    const portIds = ports.map((p) => p.id)
    const boatCounts: Record<number, number> = {}
    const spotCounts: Record<number, number> = {}

    if (portIds.length > 0) {
      // Boats via pontoon spots
      const pontoonBoatRows: PortAggRow[] = await db
        .from('boats')
        .whereNull('boats.deleted_at')
        .join('spots', 'boats.spot_id', 'spots.id')
        .join('pontoons', 'spots.pontoon_id', 'pontoons.id')
        .whereIn('pontoons.port_id', portIds)
        .groupBy('pontoons.port_id')
        .count('boats.id as count')
        .select('pontoons.port_id as port_id')

      for (const r of pontoonBoatRows) {
        boatCounts[r.port_id] = (boatCounts[r.port_id] ?? 0) + Number(r.count)
      }

      // Boats via mouillage spots
      const mouillageBoatRows: PortAggRow[] = await db
        .from('boats')
        .whereNull('boats.deleted_at')
        .join('spots', 'boats.spot_id', 'spots.id')
        .join('mouillages', 'spots.mouillage_id', 'mouillages.id')
        .whereIn('mouillages.port_id', portIds)
        .groupBy('mouillages.port_id')
        .count('boats.id as count')
        .select('mouillages.port_id as port_id')

      for (const r of mouillageBoatRows) {
        boatCounts[r.port_id] = (boatCounts[r.port_id] ?? 0) + Number(r.count)
      }

      // Total spots via pontoons
      const pontoonSpotRows: PortAggRow[] = await db
        .from('spots')
        .join('pontoons', 'spots.pontoon_id', 'pontoons.id')
        .whereIn('pontoons.port_id', portIds)
        .groupBy('pontoons.port_id')
        .count('spots.id as count')
        .select('pontoons.port_id as port_id')

      for (const r of pontoonSpotRows) {
        spotCounts[r.port_id] = (spotCounts[r.port_id] ?? 0) + Number(r.count)
      }

      // Total spots via mouillages
      const mouillageSpotRows: PortAggRow[] = await db
        .from('spots')
        .join('mouillages', 'spots.mouillage_id', 'mouillages.id')
        .whereIn('mouillages.port_id', portIds)
        .groupBy('mouillages.port_id')
        .count('spots.id as count')
        .select('mouillages.port_id as port_id')

      for (const r of mouillageSpotRows) {
        spotCounts[r.port_id] = (spotCounts[r.port_id] ?? 0) + Number(r.count)
      }
    }

    return ports.map((p) => {
      const totalSpots = spotCounts[p.id] ?? 0
      const boatCount = boatCounts[p.id] ?? 0
      return {
        id: p.id,
        name: p.name,
        city: p.city,
        country: p.country,
        address: p.address,
        notes: p.notes,
        pontoonCount: Number(p.$extras['pontoons_count'] ?? 0),
        mouillageCount: Number(p.$extras['mouillages_count'] ?? 0),
        boatCount,
        totalSpots,
        freeSpots: Math.max(0, totalSpots - boatCount),
      }
    })
  }

  /**
   * Gets a port for the user's organization or throws PortNotFoundError.
   */
  async getForUserOrFail(user: User, portId: number): Promise<Port> {
    if (user.organizationId === null) throw new PortNotFoundError()

    const port = await Port.query()
      .where('id', portId)
      .where('organizationId', user.organizationId)
      .first()

    if (!port) throw new PortNotFoundError()

    return port
  }

  /**
   * Lists all ports for the user's organization with full preloads for spots.
   * Used in boat create/edit forms.
   */
  async listWithSpotsForOrg(user: User): Promise<Port[]> {
    const organizationId = await this.#listableOrgId(user)
    if (organizationId === null) return []

    return await Port.query()
      .where('organizationId', organizationId)
      .preload('pontoons', (q) =>
        q.orderBy('name', 'asc').preload('spots', (sq) => sq.orderBy('name', 'asc'))
      )
      .preload('mouillages', (q) =>
        q.orderBy('name', 'asc').preload('spots', (sq) => sq.orderBy('name', 'asc'))
      )
      .orderBy('name', 'asc')
  }

  async listNamesForOrg(user: User): Promise<PortNameOption[]> {
    const organizationId = await this.#listableOrgId(user)
    if (organizationId === null) return []

    const ports = await Port.query()
      .where('organizationId', organizationId)
      .select('id', 'name')
      .orderBy('name', 'asc')

    return ports.map((p) => ({ id: p.id, name: p.name }))
  }

  /**
   * Rapproche un nom de port saisi en texte libre (`boats.home_port`) d'un port
   * de l'organisation (#579).
   *
   * Comparaison **à plat** sur le nom, sans FK ni jointure : la colonne texte
   * reste la source de vérité, et un port de passage hors référentiel ne
   * remonte simplement rien. La casse et les espaces de bordure sont ignorés —
   * la combobox écrit le nom canonique, mais les valeurs déjà en base ont pu
   * être saisies avant elle.
   */
  async findIdByName(user: User, name: string | null | undefined): Promise<number | null> {
    const needle = name?.trim().toLocaleLowerCase()
    if (!needle) return null

    const ports = await this.listNamesForOrg(user)
    return ports.find((p) => p.name.trim().toLocaleLowerCase() === needle)?.id ?? null
  }

  async getWithPontoonsAndMouillagesOrFail(user: User, portId: number) {
    if (user.organizationId === null) throw new PortNotFoundError()

    const port = await Port.query()
      .where('id', portId)
      .where('organizationId', user.organizationId)
      .preload('pontoons', (q) => q.orderBy('name', 'asc'))
      .preload('mouillages', (q) => q.orderBy('name', 'asc'))
      .first()

    if (!port) throw new PortNotFoundError()

    const pontoonIds = port.pontoons.map((pt) => pt.id)
    const mouillageIds = port.mouillages.map((m) => m.id)

    // Fetch all spots for this port
    const allSpots = [
      ...(pontoonIds.length > 0
        ? await Spot.query().whereIn('pontoonId', pontoonIds).orderBy('name')
        : []),
      ...(mouillageIds.length > 0
        ? await Spot.query().whereIn('mouillageId', mouillageIds).orderBy('name')
        : []),
    ]

    const spotIds = allSpots.map((s) => s.id)
    const spotBoats =
      spotIds.length > 0
        ? await Boat.query().whereIn('spotId', spotIds).select('id', 'name', 'spot_id')
        : []

    const boatBySpot: Record<number, { id: number; name: string } | undefined> = {}
    for (const b of spotBoats) {
      if (b.spotId !== null) {
        boatBySpot[b.spotId] = { id: b.id, name: b.name }
      }
    }

    // Escales en cours (#891) : un visiteur arrivé occupe la place aussi
    // sûrement qu'un bateau de la flotte.
    const arrivedStays =
      spotIds.length > 0
        ? await MarinaStay.query()
            .whereIn('spotId', spotIds)
            .where('status', 'arrived')
            .preload('boat', (q) => q.select('id', 'name'))
            .select('id', 'spotId', 'boatId', 'visitorName')
        : []
    const guestBySpot: Record<number, string | undefined> = {}
    for (const stay of arrivedStays) {
      guestBySpot[stay.spotId] = stay.boat?.name ?? stay.visitorName ?? ''
    }

    // Places promises à une escale attendue ou en cours, ou à un contrat actif
    // (#1181) : le front prévient avant de proposer une suppression que le
    // serveur refuserait. Calculé ici, et non depuis la capitainerie, dont les
    // listes sont tronquées.
    const bookedSpotIds = new Set<number>()
    if (spotIds.length > 0) {
      const [activeStays, activeContracts] = await Promise.all([
        MarinaStay.query()
          .whereIn('spotId', spotIds)
          .whereIn('status', [...MARINA_STAY_ACTIVE_STATUSES])
          .distinct('spot_id'),
        MooringContract.query()
          .whereIn('spotId', spotIds)
          .where('status', 'active')
          .distinct('spot_id'),
      ])
      for (const row of [...activeStays, ...activeContracts]) bookedSpotIds.add(row.spotId)
    }

    const toSpotRow = (s: Spot): PortSpotRow => {
      const boat = boatBySpot[s.id] ?? null
      const stayGuestName = guestBySpot[s.id] ?? null
      return {
        id: s.id,
        name: s.name,
        description: s.description,
        boat,
        lengthM: s.lengthM,
        beamM: s.beamM,
        draftM: s.draftM,
        kind: s.kind,
        status: s.status,
        effectiveStatus: spotEffectiveStatus(s.status, boat !== null || stayGuestName !== null),
        dailyRate: s.dailyRate,
        monthlyRate: s.monthlyRate,
        annualRate: s.annualRate,
        notes: s.notes,
        stayGuestName,
        hasActiveBooking: bookedSpotIds.has(s.id),
      }
    }

    return {
      id: port.id,
      name: port.name,
      city: port.city,
      country: port.country,
      address: port.address,
      notes: port.notes,
      pontoons: port.pontoons.map((pt) => ({
        id: pt.id,
        name: pt.name,
        description: pt.description,
        positionX: pt.positionX,
        positionY: pt.positionY,
        spots: allSpots.filter((s) => s.pontoonId === pt.id).map(toSpotRow),
      })),
      mouillages: port.mouillages.map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        positionX: m.positionX,
        positionY: m.positionY,
        spots: allSpots.filter((s) => s.mouillageId === m.id).map(toSpotRow),
      })),
    }
  }

  async createForUser(user: User, payload: PortPayload) {
    if (user.organizationId === null) {
      throw new UserNotInOrganizationError()
    }

    return await Port.create({
      organizationId: user.organizationId,
      name: payload.name,
      city: payload.city ?? null,
      country: payload.country ?? null,
      address: payload.address ?? null,
      notes: payload.notes ?? null,
    })
  }

  async updateForUser(user: User, port: Port, payload: PortPayload) {
    assertPortInUserOrg(user, port)

    port.name = payload.name
    port.city = payload.city ?? null
    port.country = payload.country ?? null
    port.address = payload.address ?? null
    port.notes = payload.notes ?? null

    await port.save()
    return port
  }

  async deleteForUser(user: User, port: Port) {
    assertPortInUserOrg(user, port)

    // Vérifications et suppression dans la même transaction, sous verrou
    // (#1181). Escales, contrats et nouveaux pontons/mouillages référencent le
    // port : leur insertion prend un `FOR KEY SHARE` sur sa ligne, que notre
    // `FOR UPDATE` fait attendre jusqu'à notre fin (puis la clé étrangère la
    // refuse). Une insertion déjà engagée nous fait attendre, et la
    // vérification la voit. Les places sont verrouillées aussi : une
    // affectation de bateau (`boats.spot_id`) ne référence qu'elles.
    await db.transaction(async (trx) => {
      await Port.query().useTransaction(trx).where('id', port.id).forUpdate().select('id')
      const pontoons = await Pontoon.query()
        .useTransaction(trx)
        .where('portId', port.id)
        .select('id')
      const pontoonIds = pontoons.map((p) => p.id)

      const mouillages = await Mouillage.query()
        .useTransaction(trx)
        .where('portId', port.id)
        .select('id')
      const mouillageIds = mouillages.map((m) => m.id)

      // Fetch all spots associated with this port via pontoons or mouillages
      const spotIds: number[] = []
      if (pontoonIds.length > 0) {
        const pontoonSpots = await Spot.query()
          .useTransaction(trx)
          .whereIn('pontoonId', pontoonIds)
          .forUpdate()
          .select('id')
        spotIds.push(...pontoonSpots.map((s) => s.id))
      }
      if (mouillageIds.length > 0) {
        const mouillageSpots = await Spot.query()
          .useTransaction(trx)
          .whereIn('mouillageId', mouillageIds)
          .forUpdate()
          .select('id')
        spotIds.push(...mouillageSpots.map((s) => s.id))
      }

      if (spotIds.length > 0) {
        const result = await Boat.query()
          .useTransaction(trx)
          .whereIn('spotId', spotIds)
          .count('id as count')
          .first()

        if (Number(result?.$extras['count'] ?? 0) > 0) throw new PortHasBoatsError()
      }

      // Escales et contrats portent `port_id` : le filtre couvre toutes les
      // places du port, ponton ou mouillage, et cascaderait avec lui.
      if (await hasActiveMarinaBooking(trx, 'portId', [port.id])) {
        throw new PortHasActiveBookingError(port.id)
      }

      await port.useTransaction(trx).delete()
    })
  }
}
