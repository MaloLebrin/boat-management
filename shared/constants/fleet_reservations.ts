/**
 * Fenêtre par défaut de la page des réservations de la flotte (#1069) : on ne
 * charge que les réservations qui se terminent après le premier jour du mois
 * situé `FLEET_RESERVATIONS_WINDOW_MONTHS` mois en arrière. Le bouton « Afficher
 * plus ancien » recule la borne de `FLEET_RESERVATIONS_OLDER_STEP_MONTHS` mois.
 */
export const FLEET_RESERVATIONS_WINDOW_MONTHS = 6
export const FLEET_RESERVATIONS_OLDER_STEP_MONTHS = 6
/**
 * Borne la plus ancienne acceptée depuis l'URL : en deçà, Postgres refuse
 * l'année 0 et `Date.UTC` lit les années 0-99 comme 1900-1999.
 */
export const FLEET_RESERVATIONS_MIN_SINCE = '1970-01-01'
