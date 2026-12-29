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
  /** Organisations en échec ce jour-là, remises en file par ce lancement. */
  requeued: number
  /** Organisations déjà en file, en cours ou traitées ce jour-là : rien n'est relancé. */
  skipped: number
  /** Mises en file refusées (file injoignable) : le job de distribution échoue et sera rejoué. */
  failed: number
  /** Clés de jours passés supprimées. */
  purged: number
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

/** Tables de `@boringnode/queue` mises à niveau par `QueueStorageService` (#1165). */
export interface QueueStorageTables {
  jobsTable: string
  schedulesTable: string
}

/** Ce que la mise à niveau du stockage a dû convertir. */
export interface QueueStorageUpgradeResult {
  /** Dates de `queue_schedules` passées de `timestamptz` à l'epoch ms. */
  scheduleDatesConverted: boolean
}

/** Statut d'une clé de `queue_dedup_keys`. */
export type QueueDedupKeyStatus = 'pending' | 'running' | 'completed' | 'failed'
