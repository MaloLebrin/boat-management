import { deferJson } from '#utils/inertia_defer'
import { initialTabParam } from '#utils/inertia_tab'
import type Boat from '#models/boat'
import type BoatInstrumentSource from '#models/boat_instrument_source'
import type User from '#models/user'
import AiAnalysisService from '#services/ai_analysis_service'
import BoatAvailabilityService from '#services/boat_availability_service'
import BoatBatteryService from '#services/boat_battery_service'
import BoatDocumentService from '#services/boat_document_service'
import BoatEquipmentActionService from '#services/boat_equipment_action_service'
import BoatFuelLogService from '#services/boat_fuel_log_service'
import BoatHullService from '#services/boat_hull_service'
import BoatIncidentService from '#services/boat_incident_service'
import BoatMaintenanceService from '#services/boat_maintenance_service'
import BoatMaintenanceSheetService from '#services/boat_maintenance_sheet_service'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import BoatPricingService from '#services/boat_pricing_service'
import BoatSafetyComplianceService from '#services/boat_safety_compliance_service'
import BoatStatusService from '#services/boat_status_service'
import BoatTankService from '#services/boat_tank_service'
import CrewService from '#services/crew_service'
import EngineCatalogService from '#services/engine_catalog_service'
import EquipmentCatalogService from '#services/equipment_catalog_service'
import InstrumentAlertRuleService from '#services/instrument_alert_rule_service'
import InstrumentAlertService from '#services/instrument_alert_service'
import InstrumentInventoryService from '#services/instrument_inventory_service'
import { proposeInstrumentMapping } from '#services/instrument_mapping_service'
import InstrumentSourceService from '#services/instrument_source_service'
import MediaService from '#services/media_service'
import NavigationLogService from '#services/navigation_log_service'
import ObjectTagService from '#services/object_tag_service'
import PortService from '#services/port_service'
import QuotaService from '#services/quota_service'
import SailLoftService from '#services/sail_loft_service'
import TelemetryReadService from '#services/telemetry_read_service'
import BoatPolicy from '#policies/boat_policy'
import EquipmentActionPolicy from '#policies/equipment_action_policy'
import FuelLogPolicy from '#policies/fuel_log_policy'
import IncidentPolicy from '#policies/incident_policy'
import InstrumentSourcePolicy from '#policies/instrument_source_policy'
import NavigationLogPolicy from '#policies/navigation_log_policy'
import { TELEMETRY_SERIES_DEFAULT_RANGE } from '#shared/constants/instruments'
import { parseSeriesQuery } from '#shared/helpers/instruments'
import { toAppLocale } from '#shared/helpers/locale_path'
import { toAiSuggestionsPanel } from '#transformers/ai_suggestions_transformer'
import type { BoatShowPageScope } from '#shared/types/boat_context'
import { toBoatBatteryRow, toBoatTankRow } from '#transformers/boat_battery_transformer'
import { toBoatPricingRow } from '#transformers/boat_pricing_transformer'
import { toBoatStatusChangeRow } from '#transformers/boat_status_transformer'
import {
  toEquipmentActionRows,
  toFuelLogRows,
  toIncidentRows,
  toMaintenanceEventRows,
  toMaintenanceSheetRows,
  toMaintenanceTaskRows,
  toNavigationLogRows,
  toShowShellProps,
} from '#transformers/boat_transformer'
import {
  emptyInstrumentInventoryProps,
  emptyInstrumentsTabProps,
  toInstrumentDevice,
} from '#transformers/instrument_transformer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import {
  boatHistoryLimitParam,
  parseBoatHistoryLimit,
  toBoatHistoryWindow,
} from '#shared/helpers/boat_history_window'
import type { BoatHistoryList } from '#shared/types/boat_history'

/**
 * Ce que la fiche lit de la requête. Reste ici plutôt que dans `shared/types` :
 * `HttpContext` n'existe pas pour le tsconfig du front (même cas que
 * `BoatRouteContext` dans `BoatContextService`).
 */
type BoatShowPageContext = Pick<
  HttpContext,
  'bouncer' | 'inertia' | 'request' | 'i18n' | 'impersonation'
>

type BoatShowDeferredScope = BoatShowPageScope<User, Boat, BoatInstrumentSource>

/**
 * Une liste bornée et sa prop de fenêtre (#1069) sont deux props différées du
 * même groupe : un seul chargement, mémorisé, les sert toutes les deux.
 */
function sharedHistory<R, W>(load: () => Promise<{ rows: R; window: W }>) {
  let pending: Promise<{ rows: R; window: W }> | undefined
  const run = () => (pending ??= load())
  return {
    rows: () => run().then((loaded) => loaded.rows),
    window: () => run().then((loaded) => loaded.window),
  }
}

type BoatHistoryLoaders = ReturnType<BoatShowPageService['historyLoaders']>

/**
 * Props de la page `boats/show` (#1063) — `BoatsController.show()` autorise et
 * rend, tout le reste est ici.
 *
 * La fiche ne charge pas ses ~20 jeux de données d'onglet dans la réponse
 * initiale (#463) : seul le squelette (bateau, photos, position, droits) est
 * attendu, le reste est différé en groupes chargés en parallèle juste après
 * le rendu. La page peint donc immédiatement avec ses onglets et un skeleton.
 */
@inject()
export default class BoatShowPageService {
  constructor(
    private boatService: BoatHullService,
    private maintenanceService: BoatMaintenanceService,
    private taskService: BoatMaintenanceTaskService,
    private sheetService: BoatMaintenanceSheetService,
    private incidentService: BoatIncidentService,
    private fuelLogService: BoatFuelLogService,
    private mediaService: MediaService,
    private aiAnalysisService: AiAnalysisService,
    private portService: PortService,
    private quotaService: QuotaService,
    private documentService: BoatDocumentService,
    private crewService: CrewService,
    private navigationLogService: NavigationLogService,
    private pricingService: BoatPricingService,
    private equipmentActionService: BoatEquipmentActionService,
    private engineCatalogService: EngineCatalogService,
    private equipmentCatalogService: EquipmentCatalogService,
    private sailLoftService: SailLoftService,
    private safetyComplianceService: BoatSafetyComplianceService,
    private availabilityService: BoatAvailabilityService,
    private statusService: BoatStatusService,
    private instrumentSourceService: InstrumentSourceService,
    private instrumentInventoryService: InstrumentInventoryService,
    private telemetryReadService: TelemetryReadService,
    private instrumentAlertService: InstrumentAlertService,
    private instrumentAlertRuleService: InstrumentAlertRuleService,
    private batteryService: BoatBatteryService,
    private tankService: BoatTankService,
    private objectTagService: ObjectTagService
  ) {}

  /**
   * Rend les props de la page et la source d'instruments du bateau : le
   * contrôleur en a besoin pour ouvrir `connect-src` (CSP) avant de répondre.
   */
  async build(user: User, boat: Boat, ctx: BoatShowPageContext) {
    await user.load('organization')
    const organization = user.organization
    const qs = ctx.request.qs()

    // Instruments de bord (#988) : la source est lue **dans** la réponse
    // initiale parce que la CSP doit déjà ouvrir `connect-src` vers le serveur
    // Signal K du bateau quand la page arrive (D2). Les données, elles, sont
    // différées dans leur propre groupe.
    const instrumentsEnabled = organization
      ? this.quotaService.canConnectInstruments(organization)
      : false

    // Toutes les lectures de la réponse initiale sont indépendantes : un seul
    // lot. Les catalogues (#573, #577, #578) alimentent les formulaires moteur,
    // équipement et voile montés depuis la fiche ; ils sortent du cache du
    // process (`ProcessCache`), sauf leurs modèles rechargés par
    // `router.reload({ only: ['engineCatalogModels'], data: { engineBrandId } })`.
    // Disponibilité (#870) : dans la réponse initiale aussi, pour que le
    // bandeau et le badge de l'en-tête ne clignotent pas après le rendu.
    const [
      abilities,
      boatMedia,
      positionHistory,
      homePortId,
      pricingRow,
      pricingEnabled,
      instrumentSource,
      engineCatalog,
      equipmentCatalog,
      sailLoftProps,
      availability,
      statusChanges,
      batteries,
      tanks,
    ] = await Promise.all([
      this.abilities(ctx.bouncer, boat),
      this.mediaService.listForEntity('boat', boat.id),
      this.boatService.getPositionHistory(boat.id),
      this.portService.findIdByName(user, boat.homePort),
      this.pricingService.getForBoat(boat),
      organization ? this.quotaService.canManagePricing(organization) : false,
      instrumentsEnabled ? this.instrumentSourceService.findForBoat(boat) : null,
      this.engineCatalogService.formProps(qs.engineBrandId),
      this.equipmentCatalogService.formProps(qs.equipmentBrandId),
      this.sailLoftService.formProps(),
      this.availabilityService.summaryForBoat(boat),
      this.statusService.listHistory(boat),
      this.batteryService.list(boat),
      this.tankService.list(boat),
    ])

    // Tags (#1329) dans la réponse initiale : ils préremplissent les formulaires
    // d'édition ouverts depuis les cartes. Servis en différé, une modale ouverte
    // avant leur arrivée les effacerait à l'enregistrement.
    const idsOf = (rows: { id: number }[]) => rows.map((row) => row.id)
    const equipmentTags = await this.objectTagService.tagsForAll(boat.organizationId, {
      boatEngine: idsOf(boat.engines),
      boatSail: idsOf(boat.sails),
      boatRig: boat.rig ? [boat.rig.id] : [],
      boatSafetyEquipment: idsOf(boat.safetyEquipment),
      boatGenericEquipment: idsOf(boat.genericEquipment),
      boatBattery: idsOf(batteries),
      boatTank: idsOf(tanks),
    })

    const { canManageInstruments, canIngestTelemetry, canManageMaintenance, ...rowAbilities } =
      abilities

    const props = {
      availability,
      batteries: batteries.map((battery) =>
        toBoatBatteryRow(battery, equipmentTags.boatBattery?.get(battery.id))
      ),
      tanks: tanks.map((tank) => toBoatTankRow(tank, equipmentTags.boatTank?.get(tank.id))),
      statusHistory: statusChanges.map(toBoatStatusChangeRow),
      ...toShowShellProps(boat, {
        positionHistory,
        boatMedia,
        homePortId,
        canManageMaintenance,
        canManageEquipment: canManageMaintenance,
        canManageDocuments: canManageMaintenance,
        canExport: organization ? this.quotaService.canExport(organization) : false,
        pricing: pricingRow ? toBoatPricingRow(pricingRow) : null,
        pricingEnabled,
        canManagePricing: pricingEnabled && canManageMaintenance,
        ...rowAbilities,
        initialTab: initialTabParam(ctx.request),
        safetyCompliance: this.safetyComplianceService.forBoat(boat),
        equipmentTags,
      }),
      ...engineCatalog,
      ...equipmentCatalog,
      ...sailLoftProps,
      ...this.deferredProps(ctx, {
        user,
        boat,
        instrumentsEnabled,
        instrumentSource,
        canManageInstruments,
        canIngestTelemetry,
      }),
    }

    return { props, instrumentSource }
  }

  /** Droits de la fiche : un check Bouncer par action, tous en parallèle. */
  private async abilities(bouncer: HttpContext['bouncer'], boat: Boat) {
    const [
      canManageMaintenance,
      canManageEquipmentActions,
      canDeleteEquipmentActions,
      canCreateIncidents,
      canEditIncidents,
      canDeleteIncidents,
      canCreateFuelLogs,
      canDeleteFuelLogs,
      canCreateNavigationLogs,
      canUpdateNavigationLogs,
      canDeleteNavigationLogs,
      canManageInstruments,
      canIngestTelemetry,
    ] = await Promise.all([
      bouncer.with(BoatPolicy).allows('edit', boat),
      bouncer.with(EquipmentActionPolicy).allows('create', boat),
      bouncer.with(EquipmentActionPolicy).allows('delete', boat),
      bouncer.with(IncidentPolicy).allows('create', boat),
      bouncer.with(IncidentPolicy).allows('edit', boat),
      bouncer.with(IncidentPolicy).allows('delete', boat),
      bouncer.with(FuelLogPolicy).allows('create', boat),
      bouncer.with(FuelLogPolicy).allows('delete', boat),
      bouncer.with(NavigationLogPolicy).allows('create', boat),
      bouncer.with(NavigationLogPolicy).allows('update', boat),
      bouncer.with(NavigationLogPolicy).allows('delete'),
      bouncer.with(InstrumentSourcePolicy).allows('manage', boat),
      bouncer.with(InstrumentSourcePolicy).allows('ingest', boat),
    ])

    return {
      canManageMaintenance,
      canManageEquipmentActions,
      canDeleteEquipmentActions,
      canCreateIncidents,
      canEditIncidents,
      canDeleteIncidents,
      canCreateFuelLogs,
      canDeleteFuelLogs,
      canCreateNavigationLogs,
      canUpdateNavigationLogs,
      canDeleteNavigationLogs,
      canManageInstruments,
      canIngestTelemetry,
    }
  }

  /** Données d'onglet : rien n'est lu ici, chaque callback l'est à la demande. */
  private deferredProps(ctx: BoatShowPageContext, scope: BoatShowDeferredScope) {
    const history = this.historyLoaders(ctx, scope)
    return {
      ...this.maintenanceProps(ctx, scope, history),
      ...this.navigationProps(ctx, scope, history),
      ...this.instrumentProps(ctx, scope),
    }
  }

  /**
   * Historiques bornés (#1069) : chaque liste charge ses N lignes les plus
   * récentes (`<liste>Limit` dans l'URL pour remonter dans le temps) et sa
   * fenêtre — total, reste-t-il plus ancien, borne suivante. Nombre de
   * requêtes constant, quel que soit l'âge du bateau.
   */
  private historyLoaders({ request }: BoatShowPageContext, { user, boat }: BoatShowDeferredScope) {
    const qs = request.qs()
    const limitOf = (list: BoatHistoryList) =>
      parseBoatHistoryLimit(list, qs[boatHistoryLimitParam(list)])

    return {
      navigationLogs: sharedHistory(async () => {
        const limit = limitOf('navigationLogs')
        const [logs, total] = await Promise.all([
          this.navigationLogService.listForBoat(boat, { limit }),
          this.navigationLogService.countForBoat(boat),
        ])
        const window = toBoatHistoryWindow('navigationLogs', limit, logs.length, total)
        return { rows: toNavigationLogRows(logs), window }
      }),
      maintenanceEvents: sharedHistory(async () => {
        const limit = limitOf('maintenanceEvents')
        const recentSince = DateTime.utc().minus({ years: 1 }).toISODate()!
        const [events, summary] = await Promise.all([
          this.maintenanceService.listForBoat(boat, { limit }),
          this.maintenanceService.historySummaryForBoat(boat, recentSince),
        ])
        const window = {
          ...toBoatHistoryWindow('maintenanceEvents', limit, events.length, summary.total),
          recentEventCount: summary.recentEventCount,
          recentPartCount: summary.recentPartCount,
        }
        return { rows: toMaintenanceEventRows(events), window }
      }),
      fuelLogs: sharedHistory(async () => {
        const limit = limitOf('fuelLogs')
        const [logs, summary] = await Promise.all([
          this.fuelLogService.listForBoat(user, boat, { limit }),
          this.fuelLogService.summaryForBoat(user, boat),
        ])
        const window = {
          ...toBoatHistoryWindow('fuelLogs', limit, logs.length, summary.total),
          totalLiters: summary.totalLiters,
        }
        return { rows: toFuelLogRows(logs), window }
      }),
      incidents: sharedHistory(async () => {
        const limit = limitOf('incidents')
        const [incidents, total] = await Promise.all([
          this.incidentService.listForBoat(user, boat, { limit }),
          this.incidentService.countForBoat(user, boat),
        ])
        const window = toBoatHistoryWindow('incidents', limit, incidents.length, total)
        return { rows: toIncidentRows(incidents), window }
      }),
    }
  }

  /**
   * Groupe « maintenance » : onglets Aperçu, Historique, Tâches, Fiches,
   * Actions équipement et Documents administratifs.
   */
  private maintenanceProps(
    { inertia, i18n }: BoatShowPageContext,
    scope: BoatShowDeferredScope,
    history: BoatHistoryLoaders
  ) {
    const { user, boat } = scope
    return {
      maintenanceEvents: inertia.defer(deferJson(history.maintenanceEvents.rows), 'maintenance'),
      maintenanceEventsWindow: inertia.defer(
        deferJson(history.maintenanceEvents.window),
        'maintenance'
      ),
      maintenanceTasks: inertia.defer(
        deferJson(async () =>
          toMaintenanceTaskRows(await this.taskService.listForBoat(user, boat))
        ),
        'maintenance'
      ),
      // Membres à qui confier une tâche (#868) — sélecteur des formulaires.
      maintenanceAssignees: inertia.defer(
        deferJson(() => this.taskService.listAssignees(user)),
        'maintenance'
      ),
      maintenanceSheets: inertia.defer(
        deferJson(async () =>
          toMaintenanceSheetRows(await this.sheetService.listForBoat(user, boat))
        ),
        'maintenance'
      ),
      boatDocuments: inertia.defer(
        deferJson(() => this.documentService.listForBoat(user, boat)),
        'maintenance'
      ),
      equipmentActions: inertia.defer(
        deferJson(async () =>
          toEquipmentActionRows(await this.equipmentActionService.listForBoat(user, boat))
        ),
        'maintenance'
      ),
      // Jamais `null` ici : le serializer d'Inertia jette « Cannot serialize
      // an item with null value » quand un callback différé résout `null`
      // (#478) — l'absence d'analyse est portée par `analyzed: false`.
      aiSuggestions: inertia.defer(
        deferJson(async () => {
          if (!user.organizationId) return toAiSuggestionsPanel(null)
          const latest = await this.aiAnalysisService.getLatestBoatSuggestions(
            user.id,
            boat.id,
            user.organizationId,
            toAppLocale(i18n.locale)
          )
          return toAiSuggestionsPanel(latest)
        }),
        'maintenance'
      ),
      // Catalogue de tags (#1255) des formulaires d'équipement, ouverts à la
      // demande : il n'alourdit pas la réponse initiale.
      tagOptions: inertia.defer(
        deferJson(() => this.objectTagService.options(boat.organizationId)),
        'maintenance'
      ),
    }
  }

  /** Groupe « navigation » : onglets Journal de bord, Carburant, Incidents. */
  private navigationProps(
    { inertia }: BoatShowPageContext,
    scope: BoatShowDeferredScope,
    history: BoatHistoryLoaders
  ) {
    const { user } = scope
    return {
      navigationLogs: inertia.defer(deferJson(history.navigationLogs.rows), 'navigation'),
      navigationLogsWindow: inertia.defer(deferJson(history.navigationLogs.window), 'navigation'),
      fuelLogs: inertia.defer(deferJson(history.fuelLogs.rows), 'navigation'),
      fuelLogsWindow: inertia.defer(deferJson(history.fuelLogs.window), 'navigation'),
      incidents: inertia.defer(deferJson(history.incidents.rows), 'navigation'),
      incidentsWindow: inertia.defer(deferJson(history.incidents.window), 'navigation'),
      portOptions: inertia.defer(
        deferJson(async () => {
          const ports = await this.portService.listNamesForOrg(user)
          return ports.map((p) => ({ id: p.id, name: p.name }))
        }),
        'navigation'
      ),
      crewMemberOptions: inertia.defer(
        deferJson(() => this.crewService.listOptionsForOrganization(user.organization)),
        'navigation'
      ),
    }
  }

  /**
   * Groupe « instruments » (#988) : source Signal K (jeton révélé à qui peut
   * ingérer seulement, D3), dernières valeurs et série récente. Sans le flag
   * de plan, chaque prop résout une coquille vide — jamais `null` (#478).
   */
  private instrumentProps(ctx: BoatShowPageContext, scope: BoatShowDeferredScope) {
    const { inertia, i18n, request } = ctx
    const { boat, instrumentsEnabled, instrumentSource } = scope
    return {
      instruments: inertia.defer(
        deferJson(async () => {
          const can = { manage: scope.canManageInstruments, ingest: scope.canIngestTelemetry }
          if (!instrumentsEnabled) return emptyInstrumentsTabProps(can)
          const [tab, rules, openAlerts] = await Promise.all([
            // Impersonation (#1141) : le jeton Signal K n'est jamais révélé.
            this.telemetryReadService.tabProps(boat, instrumentSource, can, {
              revealToken: can.ingest && ctx.impersonation === undefined,
            }),
            this.instrumentAlertRuleService.listForBoat(boat),
            this.instrumentAlertService.openForBoat(boat),
          ])
          return { ...tab, rules, openAlerts }
        }),
        'instruments'
      ),
      // Rattachement automatique (#1037) : propositions dérivées de l'inventaire et
      // des équipements existants. Même groupe que l'inventaire (rechargeable seul).
      mappingProposals: inertia.defer(
        deferJson(async () => {
          if (!instrumentsEnabled || !instrumentSource) return { proposals: [] }
          const [devices, batteryRows, tankRows] = await Promise.all([
            this.instrumentInventoryService.listForSource(instrumentSource),
            this.batteryService.list(boat),
            this.tankService.list(boat),
          ])
          return {
            proposals: proposeInstrumentMapping({
              devices,
              engines: boat.engines,
              batteries: batteryRows,
              tanks: tankRows,
              translate: (key, vars) => i18n.t(key, vars),
            }),
          }
        }),
        'instruments'
      ),
      // Inventaire des appareils du bus (#1036) : même groupe que `instruments`,
      // rechargeable seul par `router.reload({ only: ['inventory'] })`.
      inventory: inertia.defer(
        deferJson(async () => {
          if (!instrumentsEnabled || !instrumentSource) return emptyInstrumentInventoryProps()
          const devices = await this.instrumentInventoryService.listForSource(instrumentSource)
          const tags = await this.objectTagService.tagsFor(
            boat.organizationId,
            'boatInstrumentDevice',
            devices.map((device) => device.id)
          )
          return {
            devices: devices.map((device) => toInstrumentDevice(device, tags.get(device.id))),
          }
        }),
        'instruments'
      ),
      // Historique (#992) : jamais servi à la visite, seulement à un
      // `router.reload({ only: ['instrumentSeries'], data: { range, paths } })`.
      instrumentSeries: inertia.optional(
        deferJson(async () => {
          const query = instrumentsEnabled ? parseSeriesQuery(request.qs()) : null
          if (!query) return { range: TELEMETRY_SERIES_DEFAULT_RANGE, series: {} }
          return this.telemetryReadService.series(boat, query.paths, query.range)
        })
      ),
    }
  }
}
