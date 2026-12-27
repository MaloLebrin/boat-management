import { whereBoatAlive } from '#models/mixins/live_boat'
import Boat from '#models/boat'
import BoatFuelLog from '#models/boat_fuel_log'
import BoatIncident from '#models/boat_incident'
import NavigationLog from '#models/navigation_log'
import type User from '#models/user'
import type { EngineFuel } from '#shared/constants/boats/boat_form_options'
import type { IncidentStatus, IncidentType } from '#shared/types/incident'
import { INCIDENT_TARGET_FIELDS } from '#shared/helpers/incident_target'
import { attachIncidentPhotosCount, preloadIncidentTargets } from '#services/boat_incident_service'
import { toIncidentTarget } from '#transformers/boat_transformer'
import type {
  FleetBoatOption,
  FleetFuelLogRow,
  FleetIncidentRow,
  FleetLogbookRow,
} from '#shared/types/navigation'

export default class NavigationService {
  async getFleetBoats(user: User): Promise<FleetBoatOption[]> {
    if (!user.organizationId) return []
    const boats = await Boat.query()
      .select('id', 'name')
      .where('organizationId', user.organizationId)
      .orderBy('name', 'asc')
    return boats.map((b) => ({ id: b.id, name: b.name }))
  }

  async getFleetLogbook(user: User, boatId?: number): Promise<FleetLogbookRow[]> {
    if (!user.organizationId) return []

    const query = whereBoatAlive(NavigationLog.query(), 'navigation_logs')
      .select(
        'id',
        'boatId',
        'status',
        'departedAt',
        'arrivedAt',
        'departurePortName',
        'arrivalPortName',
        'distanceNm',
        'crewCount',
        'seaState',
        'windForceBeaufort'
      )
      .preload('boat', (q) => q.select('id', 'name'))
      .withCount('entries')
      .where('organizationId', user.organizationId)
      .orderBy('departedAt', 'desc')
      .orderBy('id', 'desc')

    if (boatId) query.where('boatId', boatId)

    const logs = await query

    return logs.map((log) => ({
      id: log.id,
      boatId: log.boatId,
      boatName: log.boat.name,
      status: log.status,
      departedAt: log.departedAt.toISO()!,
      arrivedAt: log.arrivedAt?.toISO() ?? null,
      departurePortName: log.departurePortName,
      arrivalPortName: log.arrivalPortName,
      distanceNm: log.distanceNm ? Number(log.distanceNm) : null,
      crewCount: log.crewCount,
      seaState: log.seaState,
      windForceBeaufort: log.windForceBeaufort,
      entriesCount: Number(log.$extras?.entries_count ?? 0),
    }))
  }

  async getFleetFuelLogs(user: User, boatId?: number): Promise<FleetFuelLogRow[]> {
    if (!user.organizationId) return []

    const query = whereBoatAlive(BoatFuelLog.query(), 'boat_fuel_logs')
      .select(
        'id',
        'boatId',
        'fueledAt',
        'quantityLiters',
        'totalCost',
        'fuelType',
        'supplier',
        'notes'
      )
      .preload('boat', (q) => q.select('id', 'name'))
      .where('organizationId', user.organizationId)
      .orderBy('fueledAt', 'desc')
      .orderBy('id', 'desc')

    if (boatId) query.where('boatId', boatId)

    const logs = await query

    return logs.map((log) => ({
      id: log.id,
      boatId: log.boatId,
      boatName: log.boat.name,
      fueledAt: log.fueledAt.toISODate()!,
      quantityLiters: Number(log.quantityLiters),
      totalCost: log.totalCost ? Number(log.totalCost) : null,
      // Colonne texte contrainte côté base : le schéma généré ne la type pas
      // plus finement que `string`.
      fuelType: log.fuelType as EngineFuel | null,
      supplier: log.supplier,
      notes: log.notes,
    }))
  }

  async getFleetIncidents(user: User, boatId?: number): Promise<FleetIncidentRow[]> {
    if (!user.organizationId) return []

    const query = whereBoatAlive(BoatIncident.query(), 'boat_incidents')
      .select(
        'id',
        'boatId',
        'occurredAt',
        'type',
        'status',
        'location',
        'description',
        'insuranceClaimed',
        ...INCIDENT_TARGET_FIELDS
      )
      .preload('boat', (q) => q.select('id', 'name'))
      .where('organizationId', user.organizationId)
      .orderBy('occurredAt', 'desc')
      .orderBy('id', 'desc')

    if (boatId) query.where('boatId', boatId)

    const incidents = await preloadIncidentTargets(query)
    // Une requête groupée, comme `listForBoat` : la page flotte signale les
    // incidents sans photo, que la file hors-ligne et le copilote produisent.
    await attachIncidentPhotosCount(incidents)

    return incidents.map((incident) => ({
      id: incident.id,
      boatId: incident.boatId,
      boatName: incident.boat.name,
      occurredAt: incident.occurredAt.toISO()!,
      type: incident.type as IncidentType,
      status: incident.status as IncidentStatus,
      location: incident.location,
      description: incident.description,
      insuranceClaimed: incident.insuranceClaimed,
      target: toIncidentTarget(incident),
      photosCount: Number(incident.$extras.photosCount ?? 0),
    }))
  }
}
