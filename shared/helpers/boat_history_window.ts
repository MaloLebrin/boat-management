import { BOAT_HISTORY_MAX_LIMIT, BOAT_HISTORY_PAGE_SIZE } from '../constants/boat_history.js'
import type { BoatHistoryList, BoatHistoryWindow } from '../types/boat_history.js'

/** Paramètre d'URL qui porte la borne d'une liste : `navigationLogsLimit`… */
export function boatHistoryLimitParam(list: BoatHistoryList): `${BoatHistoryList}Limit` {
  return `${list}Limit`
}

/** Prop de fenêtre servie à côté d'une liste : `navigationLogsWindow`… */
export function boatHistoryWindowProp(list: BoatHistoryList): `${BoatHistoryList}Window` {
  return `${list}Window`
}

/**
 * Lit la borne d'une liste depuis l'URL. Absente, non entière ou bricolée :
 * taille de page par défaut. Jamais moins d'une page, jamais plus que
 * `BOAT_HISTORY_MAX_LIMIT`.
 */
export function parseBoatHistoryLimit(list: BoatHistoryList, raw: unknown): number {
  const pageSize = BOAT_HISTORY_PAGE_SIZE[list]
  if (typeof raw !== 'string' || !/^\d{1,9}$/.test(raw)) return pageSize
  return Math.max(pageSize, Math.min(BOAT_HISTORY_MAX_LIMIT, Number(raw)))
}

/**
 * Fenêtre d'une liste. `shown` est le nombre de lignes réellement servies :
 * il peut dépasser `limit` quand une ligne toujours visible (sortie en cours,
 * incident non clos) est plus ancienne que la page.
 */
export function toBoatHistoryWindow(
  list: BoatHistoryList,
  limit: number,
  shown: number,
  total: number
): BoatHistoryWindow {
  const nextLimit = Math.min(BOAT_HISTORY_MAX_LIMIT, limit + BOAT_HISTORY_PAGE_SIZE[list])
  return { limit, total, hasMore: total > shown && nextLimit > limit, nextLimit }
}
