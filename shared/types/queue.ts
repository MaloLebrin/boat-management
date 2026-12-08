/**
 * Payload d'un job unitaire par organisation (#1068) : le job de distribution
 * en lance un par organisation, chacun sous sa clé de déduplication
 * `<job>:org:<id>:<jour>`.
 */
export interface OrganizationJobPayload {
  organizationId: number
  /** Jour du lancement (`YYYY-MM-DD`, Europe/Paris) — celui de la clé. */
  day: string
  dedupKey: string
}

/** Bilan d'une distribution par organisation (#1068). */
export interface OrganizationFanOutResult {
  /** Jobs unitaires mis en file. */
  enqueued: number
  /** Organisations déjà distribuées ce jour-là : rien n'est relancé. */
  skipped: number
  /** Mises en file refusées (file injoignable) : la clé est libérée. */
  failed: number
}

export interface OrganizationFanOutOptions {
  /** Préfixe de la clé de déduplication, ex. `scan_fleet_notifications`. */
  jobKey: string
  /** Nom de la classe du job unitaire, tracé dans `queue_dedup_keys`. */
  jobName: string
  queue: string
  day: string
  organizationIds: number[]
  dispatch: (payload: OrganizationJobPayload) => Promise<unknown>
}
