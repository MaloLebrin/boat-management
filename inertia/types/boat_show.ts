/**
 * Ré-exports de transition (#1062) : le contrat de la fiche bateau vit dans
 * `#shared/types/boat_show`, que le transformer serveur respecte. Ce fichier
 * ne déclare plus aucun type — importer directement depuis `shared/types`
 * dans le code nouveau.
 */
export type * from '#shared/types/boat_show'
export type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
export type {
  BoatDocumentRow,
  BoatDocumentType,
  BoatDocumentStatus,
} from '#shared/types/boat_document'
export type {
  BoatEquipmentActionRow,
  EquipmentActionType,
  EquipmentActionStatus,
  EquipmentReferenceType,
} from '#shared/types/equipment_action'
export type { SheetType } from '#shared/types/maintenance'
export type {
  IncidentType,
  IncidentStatus,
  BoatIncidentRow,
  IncidentFormPrefill,
  IncidentTargetRef,
  IncidentTargetSummary,
  IncidentTargetType,
} from '#shared/types/incident'
export type { FuelLogRow } from '#shared/types/fuel_log'
export type {
  NavigationLogRow,
  NavigationLogStatus,
  SeaState,
  NavigationLogPortOption,
  NavigationLogEngineOption,
  NavigationLogEntryRow,
} from '#shared/types/navigation_log'
