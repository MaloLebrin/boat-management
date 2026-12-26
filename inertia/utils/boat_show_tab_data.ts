import type { BoatShowTabKey } from '~/composables/use_boat_show_tabs'

/**
 * Les données d'onglet de la fiche bateau arrivent en trois groupes de props
 * différées (#463). Tant que le groupe dont dépend l'onglet actif n'est pas
 * arrivé, l'onglet affiche un skeleton au lieu de rien du tout.
 */
export type BoatShowDeferredGroup = 'maintenance' | 'navigation' | 'instruments'

export interface BoatShowDeferredGroupsLoaded {
  maintenance: boolean
  navigation: boolean
  instruments: boolean
}

const TAB_DEFERRED_GROUP: Record<BoatShowTabKey, BoatShowDeferredGroup | null> = {
  'overview': 'maintenance',
  'photos': null,
  'specs': null,
  'pricing': null,
  'equipment': null,
  'equipmentActions': 'maintenance',
  'history': 'maintenance',
  'tasks': 'maintenance',
  'documents': null,
  'sheets': 'maintenance',
  'admin-docs': 'maintenance',
  'navigation-logs': 'navigation',
  'fuel': 'navigation',
  'incidents': 'navigation',
  'position': null,
  'instruments': 'instruments',
}

/** Props différées de la fiche que la page reçoit et transmet aux onglets. */
const BOAT_SHOW_DEFERRED_PROPS = [
  'maintenanceEvents',
  'maintenanceTasks',
  'maintenanceSheets',
  'boatDocuments',
  'equipmentActions',
  'aiSuggestions',
  'incidents',
  'fuelLogs',
  'navigationLogs',
  'portOptions',
  'crewMemberOptions',
  'instruments',
  'mappingProposals',
] as const

type BoatShowDeferredProp = (typeof BOAT_SHOW_DEFERRED_PROPS)[number]

export function pickDeferredProps<T extends Partial<Record<BoatShowDeferredProp, unknown>>>(
  props: T
): Pick<T, BoatShowDeferredProp> {
  return Object.fromEntries(BOAT_SHOW_DEFERRED_PROPS.map((key) => [key, props[key]])) as Pick<
    T,
    BoatShowDeferredProp
  >
}

export function deferredGroupOfTab(tab: BoatShowTabKey): BoatShowDeferredGroup | null {
  return TAB_DEFERRED_GROUP[tab] ?? null
}

export function isTabDataReady(tab: BoatShowTabKey, loaded: BoatShowDeferredGroupsLoaded): boolean {
  const group = deferredGroupOfTab(tab)
  return group === null || loaded[group]
}
