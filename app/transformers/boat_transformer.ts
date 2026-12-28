import type Boat from '#models/boat'
import type BoatEquipmentAction from '#models/boat_equipment_action'
import type BoatFuelLog from '#models/boat_fuel_log'
import type BoatIncident from '#models/boat_incident'
import type BoatMaintenanceEvent from '#models/boat_maintenance_event'
import type BoatMaintenanceSheet from '#models/boat_maintenance_sheet'
import type BoatMaintenanceTask from '#models/boat_maintenance_task'
import type BoatPositionHistory from '#models/boat_position_history'
import type NavigationLog from '#models/navigation_log'
import type NavigationLogEntry from '#models/navigation_log_entry'
import type Media from '#models/media'
import type {
  BoatIncidentRow,
  IncidentTargetSummary,
  IncidentType,
  IncidentStatus,
} from '#shared/types/incident'
import { incidentTargetRefOf } from '#shared/helpers/incident_target'
import type { SheetType } from '#shared/types/maintenance'
import type { BoatPricingRow } from '#shared/types/boat_pricing'
import type { EngineFuel, NavigationCategory } from '#shared/constants/boats/boat_form_options'
import type { FuelLogRow } from '#shared/types/fuel_log'
import type {
  NavigationLogEntryRow,
  NavigationLogEntrySource,
  NavigationLogRow,
} from '#shared/types/navigation_log'
import type {
  BoatEditPayload,
  BoatOwnerBoatSummary,
  GenericEquipmentCategory,
} from '#shared/types/boat'
import type { BoatCategory } from '#shared/types/boat_catalog'
import type { EngineStrokeType } from '#shared/types/engine_catalog'
import type { ArmamentZone, SafetyComplianceReport } from '#shared/types/safety'
import type { TaggableEntity, TagsByEntity, TagSummary } from '#shared/types/tag'
import type {
  BoatComponentStatus,
  BoatMaintenanceEventRow,
  BoatPositionHistoryRow,
  BoatShowDetail,
  BoatShowEngineSummary,
  BoatShowGenericEquipment,
  BoatShowRig,
  BoatShowSafetyEquipment,
  BoatShowSail,
  BoatShowShellProps,
  BoatShowSpot,
  MaintenanceSheetRow,
  MaintenanceTaskRow,
  MediaRow,
} from '#shared/types/boat_show'
import { decimalColumnToNumber } from '#shared/helpers/number_format'
import { toBoatEquipmentActionRow } from '#transformers/boat_equipment_action_transformer'
import { toMaintenanceTaskWorkOrder } from '#transformers/maintenance_transformer'

/**
 * Le squelette de la fiche bateau : tout ce qui est rendu avant que les données
 * d'onglet (différées, cf. #463) n'arrivent — identité du bateau, photos,
 * position et droits. Ces props sont volontairement peu coûteuses à charger :
 * c'est ce qui permet à la page de peindre immédiatement au lieu de rester
 * blanche le temps des ~20 requêtes des onglets.
 */
export interface BoatShowShellContext {
  positionHistory: BoatPositionHistory[]
  boatMedia: Media[]
  /**
   * Port de l'organisation dont le nom correspond exactement au `home_port`
   * saisi en texte libre (#579), ou `null`. Sert uniquement à proposer le lien
   * vers la fiche port : aucune FK n'est posée, la colonne texte reste la
   * source de vérité.
   */
  homePortId: number | null
  canManageMaintenance: boolean
  canManageEquipment: boolean
  canManageDocuments: boolean
  canExport: boolean
  pricing: BoatPricingRow | null
  pricingEnabled: boolean
  canManagePricing: boolean
  canManageEquipmentActions: boolean
  canDeleteEquipmentActions: boolean
  /** Droit `incidents.create` : entrée « Incident » du menu Ajouter et boutons des cartes (#813). */
  canCreateIncidents: boolean
  /** Droit `incidents.edit` : bouton « Modifier » de l'onglet Incidents (#816). */
  canEditIncidents: boolean
  canDeleteIncidents: boolean
  canCreateFuelLogs: boolean
  canDeleteFuelLogs: boolean
  canCreateNavigationLogs: boolean
  canUpdateNavigationLogs: boolean
  canDeleteNavigationLogs: boolean
  /**
   * Valeur brute du `?tab=` de l'URL. Résolue côté serveur pour que le SSR rende
   * directement le bon onglet : sans elle, le rendu serveur retombait sur Aperçu
   * et l'onglet demandé n'apparaissait qu'à l'hydratation (flash — #463).
   */
  initialTab: string | null
  /**
   * Rapport de conformité Division 240 (#582), calculé sur l'inventaire déjà
   * chargé. `zone: null` (bateau sans zone d'armement déclarée) = aucun
   * contrôle : le panneau se contente alors d'inviter à renseigner la zone.
   */
  safetyCompliance: SafetyComplianceReport
  /** Tags des équipements de la fiche (#1329) ; une entité absente n'a pas de tag. */
  equipmentTags: TagsByEntity
}

export function toBoatOwnerSummary(boat: Boat): BoatOwnerBoatSummary {
  return {
    id: boat.id,
    name: boat.name,
    registrationNumber: boat.registrationNumber,
    type: boat.type,
    manufacturer: boat.manufacturer,
    model: boat.model,
    lengthM: boat.lengthM,
    homePort: boat.homePort,
  }
}

export function toEditForm(boat: Boat): BoatEditPayload {
  return {
    id: boat.id,
    name: boat.name,
    registrationNumber: boat.registrationNumber,
    category: boat.category as BoatCategory | null,
    propulsionType: boat.propulsionType,
    lengthM: boat.lengthM,
    beamM: boat.beamM,
    draftM: boat.draftM,
    mastHeightM: boat.mastHeightM,
    hullMaterial: boat.hullMaterial,
    yearBuilt: boat.yearBuilt,
    manufacturer: boat.manufacturer,
    model: boat.model,
    homePort: boat.homePort,
    // Colonnes texte contraintes côté base : le schéma généré les type `string`.
    navigationCategory: boat.navigationCategory as NavigationCategory | null,
    armamentZone: boat.armamentZone as ArmamentZone | null,
    hullIdentificationNumber: boat.hullIdentificationNumber,
    francisationNumber: boat.francisationNumber,
    flagCountry: boat.flagCountry,
    maxPersons: boat.maxPersons,
    mmsi: boat.mmsi,
    imoNumber: boat.imoNumber,
    spotId: boat.spotId ?? null,
  }
}

export function toShowShellProps(boat: Boat, ctx: BoatShowShellContext): BoatShowShellProps {
  const positionHistory = ctx.positionHistory.map(toPositionHistoryEntry)
  // `kind === 'position'` : depuis #722 un séjour à quai ouvert cohabite avec
  // les points de position, et ne doit pas être pris pour le dernier point.
  const gpsPositions = positionHistory.filter((p) => p.kind === 'position' && p.latitude !== null)
  const latestGpsPosition = gpsPositions.find((p) => p.endedAt === null) ?? gpsPositions[0] ?? null

  return {
    boat: toBoatDetail(boat, ctx),
    canManageMaintenance: ctx.canManageMaintenance,
    canManageEquipment: ctx.canManageEquipment,
    canManageDocuments: ctx.canManageDocuments,
    canExport: ctx.canExport,
    pricing: ctx.pricing,
    pricingEnabled: ctx.pricingEnabled,
    canManagePricing: ctx.canManagePricing,
    canManageEquipmentActions: ctx.canManageEquipmentActions,
    canDeleteEquipmentActions: ctx.canDeleteEquipmentActions,
    positionHistory,
    latestGpsPosition,
    canCreateIncidents: ctx.canCreateIncidents,
    canEditIncidents: ctx.canEditIncidents,
    canDeleteIncidents: ctx.canDeleteIncidents,
    canCreateFuelLogs: ctx.canCreateFuelLogs,
    canDeleteFuelLogs: ctx.canDeleteFuelLogs,
    canCreateNavigationLogs: ctx.canCreateNavigationLogs,
    canUpdateNavigationLogs: ctx.canUpdateNavigationLogs,
    canDeleteNavigationLogs: ctx.canDeleteNavigationLogs,
    homePortId: ctx.homePortId,
    initialTab: ctx.initialTab,
    safetyCompliance: ctx.safetyCompliance,
  }
}

export function toMaintenanceEventRows(events: BoatMaintenanceEvent[]): BoatMaintenanceEventRow[] {
  return events.map(toMaintenanceEvent)
}

export function toMaintenanceTaskRows(tasks: BoatMaintenanceTask[]): MaintenanceTaskRow[] {
  return tasks.map(toMaintenanceTask)
}

export function toMaintenanceSheetRows(sheets: BoatMaintenanceSheet[]): MaintenanceSheetRow[] {
  return sheets.map(toMaintenanceSheet)
}

export function toEquipmentActionRows(actions: BoatEquipmentAction[]) {
  return actions.map(toBoatEquipmentActionRow)
}

export function toIncidentRows(incidents: BoatIncident[]) {
  // Pas `.map(toIncident)` : l'index du tableau y serait reçu comme `photosCount` (#1289).
  return incidents.map((incident) => toIncident(incident))
}

export function toFuelLogRows(logs: BoatFuelLog[]): FuelLogRow[] {
  return logs.map(toFuelLog)
}

export function toNavigationLogRows(logs: NavigationLog[]): NavigationLogRow[] {
  return logs.map(toNavigationLog)
}

export function toNavigationLogEntryRows(entries: NavigationLogEntry[]): NavigationLogEntryRow[] {
  return entries.map((entry) => ({
    id: entry.id,
    navigationLogId: entry.navigationLogId,
    recordedAt: entry.recordedAt.toISO()!,
    latitude: entry.latitude !== null ? Number.parseFloat(entry.latitude) : null,
    longitude: entry.longitude !== null ? Number.parseFloat(entry.longitude) : null,
    gpsAccuracyM: entry.gpsAccuracyM !== null ? Number.parseFloat(entry.gpsAccuracyM) : null,
    cogDeg: entry.cogDeg,
    sogKn: entry.sogKn !== null ? Number.parseFloat(entry.sogKn) : null,
    sailConfig: entry.sailConfig,
    note: entry.note,
    twdDeg: entry.twdDeg,
    twaDeg: entry.twaDeg,
    source: entry.source as NavigationLogEntrySource,
    createdAt: entry.createdAt.toISO()!,
    updatedAt: (entry.updatedAt ?? entry.createdAt).toISO()!,
  }))
}

export function toNavigationLog(log: NavigationLog): NavigationLogRow {
  return {
    id: log.id,
    boatId: log.boatId,
    status: log.status,
    departedAt: log.departedAt.toISO()!,
    arrivedAt: log.arrivedAt ? log.arrivedAt.toISO()! : null,
    departurePortId: log.departurePortId,
    departurePortName: log.departurePortName,
    arrivalPortId: log.arrivalPortId,
    arrivalPortName: log.arrivalPortName,
    distanceNm: log.distanceNm !== null ? Number.parseFloat(log.distanceNm) : null,
    engineHoursStart:
      log.engineHoursStart !== null ? Number.parseFloat(log.engineHoursStart) : null,
    engineHoursEnd: log.engineHoursEnd !== null ? Number.parseFloat(log.engineHoursEnd) : null,
    fuelConsumedLiters:
      log.fuelConsumedLiters !== null ? Number.parseFloat(log.fuelConsumedLiters) : null,
    windForceBeaufort: log.windForceBeaufort,
    seaState: log.seaState,
    crewCount: log.crewCount,
    notes: log.notes,
    createdAt: log.createdAt.toISO()!,
    updatedAt: (log.updatedAt ?? log.createdAt).toISO()!,
    crew: (log.$preloaded.crew ? log.crew : []).map((m) => ({
      crewMemberId: m.id,
      fullName: m.fullName,
      role: m.$extras.pivot_role,
    })),
    entriesCount: Number(log.$extras?.entries_count ?? 0),
  }
}

function toFuelLog(log: BoatFuelLog): FuelLogRow {
  return {
    id: log.id,
    boatId: log.boatId,
    boatEngineId: log.boatEngineId,
    fueledAt: log.fueledAt.toISODate()!,
    quantityLiters: Number.parseFloat(log.quantityLiters),
    pricePerLiter: log.pricePerLiter !== null ? Number.parseFloat(log.pricePerLiter) : null,
    totalCost: log.totalCost !== null ? Number.parseFloat(log.totalCost) : null,
    engineHoursAtFueling:
      log.engineHoursAtFueling !== null ? Number.parseFloat(log.engineHoursAtFueling) : null,
    // La colonne est un texte contraint côté base : le schéma généré ne peut
    // pas la typer plus finement que `string`.
    fuelType: log.fuelType as EngineFuel | null,
    supplier: log.supplier,
    notes: log.notes,
    createdAt: log.createdAt.toISO()!,
  }
}

function toBoatDetail(
  boat: Boat,
  ctx: Pick<BoatShowShellContext, 'positionHistory' | 'boatMedia' | 'equipmentTags'>
): BoatShowDetail {
  const tagsOf = (entity: TaggableEntity, id: number) => ctx.equipmentTags[entity]?.get(id) ?? []
  return {
    id: boat.id,
    name: boat.name,
    registrationNumber: boat.registrationNumber,
    category: boat.category as BoatCategory | null,
    propulsionType: boat.propulsionType,
    lengthM: boat.lengthM,
    beamM: boat.beamM,
    draftM: boat.draftM,
    mastHeightM: boat.mastHeightM,
    hullMaterial: boat.hullMaterial,
    yearBuilt: boat.yearBuilt,
    manufacturer: boat.manufacturer,
    model: boat.model,
    homePort: boat.homePort,
    navigationCategory: boat.navigationCategory,
    armamentZone: boat.armamentZone,
    hullIdentificationNumber: boat.hullIdentificationNumber,
    francisationNumber: boat.francisationNumber,
    flagCountry: boat.flagCountry,
    maxPersons: boat.maxPersons,
    mmsi: boat.mmsi,
    imoNumber: boat.imoNumber,
    spotId: boat.spotId ?? null,
    spot: boat.spot ? toSpot(boat.spot) : null,
    positionHistory: ctx.positionHistory.map(toPositionHistoryEntry),
    engines: boat.engines.map((e) => toEngine(e, tagsOf('boatEngine', e.id))),
    sails: boat.sails.map((s) => toSail(s, tagsOf('boatSail', s.id))),
    rig: boat.rig ? toRig(boat.rig, tagsOf('boatRig', boat.rig.id)) : null,
    media: ctx.boatMedia.map(toMedia),
    safetyEquipment: boat.safetyEquipment.map((item) =>
      toSafetyEquipmentItem(item, tagsOf('boatSafetyEquipment', item.id))
    ),
    genericEquipment: boat.genericEquipment.map((item) =>
      toGenericEquipmentItem(item, tagsOf('boatGenericEquipment', item.id))
    ),
  }
}

function toSpot(spot: NonNullable<Boat['spot']>): BoatShowSpot {
  return {
    id: spot.id,
    name: spot.name,
    pontoonId: spot.pontoonId,
    pontoonName: spot.pontoon?.name ?? null,
    mouillageId: spot.mouillageId,
    mouillageNom: spot.mouillage?.name ?? null,
    portName: spot.pontoon?.port?.name ?? spot.mouillage?.port?.name ?? null,
  }
}

function toPositionHistoryEntry(h: BoatPositionHistory): BoatPositionHistoryRow {
  return {
    id: h.id,
    kind: h.kind,
    spotId: h.spotId,
    spotName: h.spot?.name ?? null,
    pontoonName: h.spot?.pontoon?.name ?? null,
    mouillageNom: h.spot?.mouillage?.name ?? null,
    portName: h.spot?.pontoon?.port?.name ?? h.spot?.mouillage?.port?.name ?? null,
    latitude: h.latitude !== null && h.latitude !== undefined ? Number(h.latitude) : null,
    longitude: h.longitude !== null && h.longitude !== undefined ? Number(h.longitude) : null,
    source: h.source,
    startedAt: h.startedAt.toISODate()!,
    endedAt: h.endedAt ? h.endedAt.toISODate() : null,
  }
}

function toEngine(e: Boat['engines'][number], tags: TagSummary[]): BoatShowEngineSummary {
  return {
    id: e.id,
    kind: e.kind,
    fuel: e.fuel,
    // Cycle 2T/4T : suffixe des libellés moteur (trajets, tâches) — #1062.
    strokeType: e.strokeType as EngineStrokeType | null,
    // Famille de motorisation (#574) — moteur et transmission.
    family: e.family,
    brand: e.brand,
    model: e.model,
    serialNumber: e.serialNumber,
    manufacturedAt: e.manufacturedAt ? e.manufacturedAt.toISODate() : null,
    powerHp: e.powerHp,
    hours: e.hours,
    // Synchro des heures par les instruments (#991) : prérempli à la clôture d'un trajet.
    instrumentKey: e.instrumentKey,
    status: e.status as BoatComponentStatus,
    tags,
  }
}

function toSail(s: Boat['sails'][number], tags: TagSummary[]): BoatShowSail {
  return {
    id: s.id,
    sailType: s.sailType,
    manufacturedAt: s.manufacturedAt ? s.manufacturedAt.toISODate() : null,
    areaM2: s.areaM2,
    material: s.material,
    reefPoints: s.reefPoints,
    status: s.status as BoatComponentStatus,
    sailmaker: s.sailmaker,
    sailLoftId: s.sailLoftId,
    tags,
  }
}

function toRig(rig: NonNullable<Boat['rig']>, tags: TagSummary[]): BoatShowRig {
  return {
    id: rig.id,
    rigType: rig.rigType,
    manufacturedAt: rig.manufacturedAt ? rig.manufacturedAt.toISODate() : null,
    mastCount: rig.mastCount,
    spreaders: rig.spreaders,
    status: rig.status as BoatComponentStatus,
    tags,
  }
}

function toMedia(m: Media): MediaRow {
  return {
    id: m.id,
    kind: m.kind as 'photo' | 'document',
    secureUrl: m.secureUrl,
    originalFilename: m.originalFilename,
    format: m.format,
    bytes: m.bytes,
    width: m.width,
    height: m.height,
    position: m.position,
    caption: m.caption,
  }
}

function toSafetyEquipmentItem(
  item: Boat['safetyEquipment'][number],
  tags: TagSummary[]
): BoatShowSafetyEquipment {
  return {
    id: item.id,
    equipmentType: item.equipmentType,
    quantity: item.quantity,
    expiryDate: item.expiryDate ? item.expiryDate.toISODate() : null,
    status: item.status,
    notes: item.notes,
    purchasePrice: decimalColumnToNumber(item.purchasePrice),
    purchasedAt: item.purchasedAt?.toISODate() ?? null,
    tags,
  }
}

function toGenericEquipmentItem(
  item: Boat['genericEquipment'][number],
  tags: TagSummary[]
): BoatShowGenericEquipment {
  return {
    id: item.id,
    category: item.category as GenericEquipmentCategory,
    name: item.name,
    brand: item.brand,
    model: item.model,
    // Rattachement au catalogue (#577) — réémis tel quel par le formulaire
    // d'édition tant que la saisie ne change pas.
    equipmentModelId: item.equipmentModelId,
    quantity: item.quantity,
    status: item.status,
    notes: item.notes,
    purchasePrice: decimalColumnToNumber(item.purchasePrice),
    purchasedAt: item.purchasedAt?.toISODate() ?? null,
    tags,
  }
}

function toMaintenanceEvent(ev: BoatMaintenanceEvent): BoatMaintenanceEventRow {
  return {
    id: ev.id,
    subject: ev.subject,
    title: ev.title,
    notes: ev.notes,
    performedAt: ev.performedAt.toISODate()!,
    engineCaption: ev.engineCaption,
    sailCaption: ev.sailCaption,
    boatEngineId: ev.boatEngineId,
    boatSailId: ev.boatSailId,
    boatRigId: ev.boatRigId,
    parts: ev.parts.map((p) => ({
      id: p.id,
      name: p.name,
      quantity: p.quantity,
      notes: p.notes,
    })),
  }
}

function toMaintenanceTask(t: BoatMaintenanceTask): MaintenanceTaskRow {
  return {
    id: t.id,
    subject: t.subject,
    title: t.title,
    notes: t.notes,
    status: t.status as 'open' | 'done',
    dueAt: t.dueAt ? t.dueAt.toISODate() : null,
    dueEngineHours: t.dueEngineHours,
    boatEngineId: t.boatEngineId,
    boatSailId: t.boatSailId,
    boatRigId: t.boatRigId,
    boatSafetyEquipmentId: t.boatSafetyEquipmentId,
    boatGenericEquipmentId: t.boatGenericEquipmentId,
    recurrenceIntervalMonths: t.recurrenceIntervalMonths,
    recurrenceIntervalEngineHours: t.recurrenceIntervalEngineHours,
    postponedCount: t.postponedCount ?? 0,
    // Incident à l'origine de la tâche (#815) : compté par l'onglet Incidents
    // dans les suivis d'un incident. Oublié ici jusqu'à #1062, qui l'a révélé.
    boatIncidentId: t.boatIncidentId,
    ...toMaintenanceTaskWorkOrder(t),
  }
}

/**
 * Cible d'un incident (#813) pour le front : type, id et libellé brut, lus sur
 * les relations préchargées par `preloadIncidentTargets`. Sans preload, seul le
 * type et l'id sont connus — le front affiche alors la famille seule.
 */
export function toIncidentTarget(i: BoatIncident): IncidentTargetSummary | null {
  const ref = incidentTargetRefOf(i)
  if (!ref) return null

  switch (ref.type) {
    case 'engine': {
      const engine = i.$preloaded.engine ? i.engine : null
      const name = engine ? `${engine.brand ?? ''} ${engine.model ?? ''}`.trim() : ''
      return { ...ref, name: name || engine?.serialNumber || null }
    }
    case 'sail':
      return { ...ref, name: i.$preloaded.sail ? i.sail.sailType : null }
    case 'rig':
      return { ...ref, name: null }
    case 'safety':
      return { ...ref, name: i.$preloaded.safetyEquipment ? i.safetyEquipment.equipmentType : null }
    case 'generic':
      return { ...ref, name: i.$preloaded.genericEquipment ? i.genericEquipment.name : null }
    case 'engine_part': {
      const part = i.$preloaded.enginePart ? i.enginePart : null
      return { ...ref, name: part?.designation ?? null, engineId: part?.boatEngineId }
    }
  }
}

/**
 * `photosCount` sert au badge « photo manquante » et au verrou de clôture du
 * formulaire d'édition. La page de détail a déjà ses photos en main : elle
 * passe `photosCount` explicitement, sinon le compteur vaudrait 0 et l'option
 * « clôturé » disparaîtrait d'un incident qui en a pourtant.
 */
export function toIncident(i: BoatIncident, photosCount?: number): BoatIncidentRow {
  return {
    id: i.id,
    boatId: i.boatId,
    occurredAt: i.occurredAt.toISO()!,
    type: i.type as IncidentType,
    location: i.location,
    description: i.description,
    insuranceClaimed: i.insuranceClaimed,
    insuranceClaimRef: i.insuranceClaimRef,
    status: i.status as IncidentStatus,
    closedAt: i.closedAt ? i.closedAt.toISO() : null,
    createdAt: i.createdAt.toISO()!,
    // le client renvoie cette valeur en `_expectedUpdatedAt` au rejeu hors-ligne (#970)
    updatedAt: (i.updatedAt ?? i.createdAt).toISO()!,
    boatEngineId: i.boatEngineId,
    boatSailId: i.boatSailId,
    boatRigId: i.boatRigId,
    boatSafetyEquipmentId: i.boatSafetyEquipmentId,
    boatGenericEquipmentId: i.boatGenericEquipmentId,
    boatEnginePartId: i.boatEnginePartId,
    target: toIncidentTarget(i),
    // Posé par `attachIncidentPhotosCount` (#814) ; absent sur les autres
    // chemins (assistant, tests), d'où le repli à 0.
    photosCount: photosCount ?? Number(i.$extras?.photosCount ?? 0),
  }
}

function toMaintenanceSheet(s: BoatMaintenanceSheet): MaintenanceSheetRow {
  return {
    id: s.id,
    type: s.type as SheetType,
    title: s.title,
    status: s.status as 'in_progress' | 'completed',
    performedAt: s.performedAt.toISODate()!,
    notes: s.notes,
    items: s.items.map((item) => ({
      id: item.id,
      label: item.label,
      isDone: item.isDone,
      notes: item.notes,
      position: item.position,
      // le client renvoie cette valeur en `_expectedUpdatedAt` au rejeu hors-ligne (#490)
      updatedAt: item.updatedAt?.toISO() ?? null,
    })),
  }
}
