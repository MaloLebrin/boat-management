import type { BoatHistoryList } from '../types/boat_history.js'

/**
 * Taille de page des historiques de la fiche bateau (#1069) : nombre de
 * lignes les plus récentes chargées par défaut, et pas du bouton « Afficher
 * plus ancien ». Une borne par nombre de lignes plutôt qu'une fenêtre de
 * dates : le rythme d'un bateau à l'autre varie trop (un bateau de location
 * sort tous les jours, un bateau privé quelques fois par saison), et une
 * fenêtre laisserait l'onglet — et la « dernière intervention » de l'aperçu —
 * vides pour un bateau peu actif.
 *
 * Le journal de bord et les incidents ont des cartes plus lourdes (équipage,
 * cibles, photos) : 30 lignes ; l'entretien et le carburant, 50.
 */
export const BOAT_HISTORY_PAGE_SIZE: Record<BoatHistoryList, number> = {
  navigationLogs: 30,
  maintenanceEvents: 50,
  fuelLogs: 50,
  incidents: 30,
}

/** Borne la plus large acceptée depuis l'URL. */
export const BOAT_HISTORY_MAX_LIMIT = 2000
