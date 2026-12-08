/**
 * Cache en mémoire du process, à durée de vie bornée (#1063).
 *
 * Réservé aux **référentiels globaux** que seuls les seeders écrivent
 * (catalogues moteurs, équipements, voileries) : ni donnée d'organisation, ni
 * donnée d'utilisateur — une entrée est partagée par toutes les requêtes du
 * process.
 *
 * - Invalidé au démarrage (le cache vit et meurt avec le process, donc à
 *   chaque déploiement).
 * - Le TTL couvre le seul autre cas : un `db:seed` joué sans redémarrage.
 * - La **promesse** est mise en cache, pas sa valeur : deux requêtes
 *   concurrentes sur un cache froid partagent une seule lecture. Une lecture
 *   en échec n'est pas retenue.
 * - **Borné** : une clé peut venir de la requête (`?engineBrandId=`), donc le
 *   nombre d'entrées est plafonné — les périmées partent d'abord, puis les
 *   plus anciennes.
 * - Les valeurs sont **gelées** : une entrée est partagée par toutes les
 *   requêtes, un appelant qui la modifierait la corromprait pour les autres.
 */
const REGISTRY = new Set<ProcessCache<unknown>>()

interface CacheEntry<V> {
  expiresAt: number
  value: Promise<V>
}

export interface ProcessCacheOptions {
  /** Nombre maximal d'entrées gardées (défaut : 500). */
  maxEntries?: number
  /** Horloge injectable pour les tests. */
  now?: () => number
}

const DEFAULT_MAX_ENTRIES = 500

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value
  for (const child of Object.values(value)) deepFreeze(child)
  return Object.freeze(value)
}

export class ProcessCache<V> {
  readonly #entries = new Map<string, CacheEntry<V>>()
  readonly #ttlMs: number
  readonly #maxEntries: number
  readonly #now: () => number

  constructor(ttlMs: number, options: ProcessCacheOptions = {}) {
    this.#ttlMs = ttlMs
    this.#maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES
    this.#now = options.now ?? Date.now
    REGISTRY.add(this as ProcessCache<unknown>)
  }

  /** Valeur en cache pour `key`, ou résultat de `load` (alors mis en cache). */
  remember(key: string, load: () => Promise<V>): Promise<V> {
    const hit = this.#entries.get(key)
    if (hit && hit.expiresAt > this.#now()) return hit.value

    const value = load().then(deepFreeze)
    const entry = { expiresAt: this.#now() + this.#ttlMs, value }
    // `delete` puis `set` : une clé rechargée repasse en fin d'ordre d'insertion.
    this.#entries.delete(key)
    this.#makeRoom()
    this.#entries.set(key, entry)
    value.catch(() => {
      if (this.#entries.get(key) === entry) this.#entries.delete(key)
    })
    return value
  }

  clear(): void {
    this.#entries.clear()
  }

  get size(): number {
    return this.#entries.size
  }

  /** Libère une place : les entrées périmées d'abord, sinon la plus ancienne. */
  #makeRoom(): void {
    if (this.#entries.size < this.#maxEntries) return
    const now = this.#now()
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt <= now) this.#entries.delete(key)
    }
    while (this.#entries.size >= this.#maxEntries) {
      const oldest = this.#entries.keys().next()
      if (oldest.done) return
      this.#entries.delete(oldest.value)
    }
  }
}

/** TTL des référentiels de catalogue : ils ne changent qu'au déploiement. */
export const CATALOG_CACHE_TTL_MS = 10 * 60 * 1000

/**
 * Vide tous les caches du process. Appelé avant chaque test (`tests/bootstrap.ts`) :
 * une base vidée ou réensemencée ne doit pas être masquée par le test précédent.
 */
export function clearProcessCaches(): void {
  for (const cache of REGISTRY) cache.clear()
}
