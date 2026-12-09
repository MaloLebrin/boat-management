/**
 * Historiques bornés de la fiche bateau (#1069) : chaque liste ne charge que
 * ses N lignes les plus récentes, et l'onglet remonte dans le temps en
 * demandant une borne plus large (`<liste>Limit` dans l'URL).
 */
export const BOAT_HISTORY_LISTS = [
  'navigationLogs',
  'maintenanceEvents',
  'fuelLogs',
  'incidents',
] as const

export type BoatHistoryList = (typeof BOAT_HISTORY_LISTS)[number]

/**
 * Fenêtre servie à côté de chaque liste (prop `<liste>Window`, même groupe
 * différé). `total` compte toutes les lignes du bateau : les en-têtes
 * d'onglet affichent ce total, pas la taille de la page chargée.
 */
export interface BoatHistoryWindow {
  /** Borne demandée : nombre de lignes les plus récentes chargées. */
  limit: number
  /** Nombre total de lignes du bateau. */
  total: number
  /** Reste-t-il des lignes plus anciennes à charger ? */
  hasMore: boolean
  /** Borne à demander pour le clic « Afficher plus ancien ». */
  nextLimit: number
}

/** Carburant : le cumul de litres porte sur tout l'historique, pas sur la page. */
export interface FuelLogsWindow extends BoatHistoryWindow {
  totalLiters: number
}

/**
 * Entretien : les compteurs « 12 derniers mois » de l'onglet Historique sont
 * calculés côté serveur, sur tout l'historique.
 */
export interface MaintenanceEventsWindow extends BoatHistoryWindow {
  recentEventCount: number
  recentPartCount: number
}

/** Props de fenêtre lues par les onglets via `usePage<Partial<…>>()`. */
export interface BoatHistoryWindowProps {
  navigationLogsWindow: BoatHistoryWindow
  maintenanceEventsWindow: MaintenanceEventsWindow
  fuelLogsWindow: FuelLogsWindow
  incidentsWindow: BoatHistoryWindow
}
