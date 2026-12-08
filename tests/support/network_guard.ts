import net from 'node:net'

/**
 * Réseau sortant bloqué pendant les tests Japa (#1070).
 *
 * Sans ce garde, un test qui oublie `swapFakeAiProvider()` appelait vraiment
 * Mistral avec la clé `test`, et un fake Stripe manquant partait chez Stripe :
 * le test dépendait du réseau de la CI et de la réponse d'un tiers.
 *
 * Deux verrous, installés par `tests/bootstrap.ts` avant le premier test :
 *
 * - `globalThis.fetch` refuse toute URL non locale avec une
 *   `OutboundNetworkBlockedError` — message clair dès le premier niveau
 *   (SDK Mistral, clients `fetch`) ;
 * - `net.Socket.prototype.connect` refuse toute connexion TCP non locale :
 *   c'est le chemin commun de `http`/`https`/`tls` (SDK Stripe, Cloudinary,
 *   web-push, SMTP) **et** de l'undici interne de Node. La socket est détruite
 *   avec l'erreur, au tick suivant, comme un vrai `ECONNREFUSED` : chaque
 *   client la reçoit par son chemin d'erreur habituel.
 *
 * Restent permis : la boucle locale (`localhost`, `127.0.0.1`, `::1`…), les
 * sockets Unix, et les hôtes de `DB_HOST` / `REDIS_HOST` — la base de test peut
 * être un service nommé. Aucune autre exception : un service externe se
 * remplace par un fake de `tests/support/fakes.ts`.
 */

export const OUTBOUND_NETWORK_BLOCKED = 'ERR_TEST_OUTBOUND_NETWORK_BLOCKED'

export class OutboundNetworkBlockedError extends Error {
  readonly code = OUTBOUND_NETWORK_BLOCKED

  constructor(readonly target: string) {
    super(
      `Réseau sortant bloqué en test : ${target}. ` +
        'Remplacer le service externe par un fake (tests/support/fakes.ts : ' +
        'swapFakeAiProvider, swapStripeConnectService, swapFakeCloudinary…).'
    )
    this.name = 'OutboundNetworkBlockedError'
  }
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', '::'])

/** Cibles refusées depuis le démarrage — relues par le rapport de fin de suite. */
const blocked: string[] = []
/** Refus provoqués exprès (spec du garde) : hors du rapport, qui ne liste que les fautes. */
const expected: string[] = []
let expecting = false

function normalizeHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
}

export function isAllowedHost(rawHost: string): boolean {
  const host = normalizeHost(rawHost)
  if (LOOPBACK_HOSTS.has(host)) return true
  if (host.endsWith('.localhost')) return true
  // 127.0.0.0/8 en IPv4 littéral seulement : `127.evil.example` est un nom d'hôte.
  if (/^127(?:\.\d{1,3}){3}$/.test(host)) return true
  // Lu à chaque appel : `.env.test` est chargé après l'import du bootstrap.
  const services = [process.env.DB_HOST, process.env.REDIS_HOST]
  return services.some((service) => service !== undefined && normalizeHost(service) === host)
}

function refuse(target: string): OutboundNetworkBlockedError {
  if (expecting) {
    expected.push(target)
    return new OutboundNetworkBlockedError(target)
  }
  blocked.push(target)
  // Signalé sur le moment, à côté du test fautif — même quand le service
  // avale l'erreur et que le test reste vert.
  process.stderr.write(`[network-guard] connexion refusée : ${target}\n`)
  return new OutboundNetworkBlockedError(target)
}

/** Connexions refusées sans être attendues : chacune est un fake manquant. */
export function blockedOutboundAttempts(): readonly string[] {
  return blocked
}

/**
 * Réservé au spec du garde : les refus provoqués pendant que l'attente est
 * active vont dans `expectedBlockedAttempts()` et restent hors du rapport.
 */
export function expectBlockedConnections(enabled: boolean): void {
  expecting = enabled
}

export function expectedBlockedAttempts(): readonly string[] {
  return expected
}

interface ConnectTarget {
  host: string
  port: string
}

/**
 * Cible d'un appel à `Socket#connect`, sous ses trois formes : `(options)`,
 * `(port, host?)`, et le tableau normalisé que `net.connect()` lui passe.
 * `null` pour une socket Unix (`path`), toujours locale.
 */
function connectTarget(args: unknown[]): ConnectTarget | null {
  const first = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0]

  if (first !== null && typeof first === 'object') {
    const options = first as { host?: unknown; port?: unknown; path?: unknown }
    if (typeof options.path === 'string' && options.path !== '') return null
    return {
      host: typeof options.host === 'string' && options.host !== '' ? options.host : 'localhost',
      port: String(options.port ?? ''),
    }
  }
  if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    return {
      host: typeof args[1] === 'string' && args[1] !== '' ? args[1] : 'localhost',
      port: String(first),
    }
  }
  return null
}

function fetchUrl(input: unknown): URL | null {
  try {
    if (input instanceof Request) return new URL(input.url)
    return new URL(String(input))
  } catch {
    return null
  }
}

let installed = false

/** Installe les deux verrous. Idempotent. */
export function installNetworkGuard(): void {
  if (installed) return
  installed = true

  const originalFetch = globalThis.fetch
  globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = fetchUrl(input)
    if (url !== null && !isAllowedHost(url.hostname)) {
      return Promise.reject(refuse(`fetch ${url.origin}`))
    }
    return originalFetch(input, init)
  }) as typeof fetch

  const originalConnect = net.Socket.prototype.connect
  net.Socket.prototype.connect = function guardedConnect(this: net.Socket, ...args: unknown[]) {
    const target = connectTarget(args)
    if (target !== null && !isAllowedHost(target.host)) {
      const error = refuse(`${target.host}:${target.port}`)
      process.nextTick(() => this.destroy(error))
      return this
    }
    return (originalConnect as (...connectArgs: unknown[]) => net.Socket).apply(this, args)
  } as typeof originalConnect
}
