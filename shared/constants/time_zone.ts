/**
 * Fuseau de travail de l'application (#1356) : celui dans lequel « aujourd'hui »
 * et les heures affichées côté serveur se lisent, quelle que soit la variable
 * `TZ` de la machine. Imposé au démarrage par `start/time_zone.ts`.
 */
export const APP_TIME_ZONE = 'Europe/Paris'
