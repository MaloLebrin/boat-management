import { test } from '@japa/runner'
import http from 'node:http'
import https from 'node:https'
import type { AddressInfo } from 'node:net'
import Stripe from 'stripe'
import MistralProvider from '#services/ai/providers/mistral_provider'
import {
  OUTBOUND_NETWORK_BLOCKED,
  OutboundNetworkBlockedError,
  expectBlockedConnections,
  expectedBlockedAttempts,
  isAllowedHost,
} from '#tests/support/network_guard'

/**
 * Réseau sortant bloqué en test (#1070) : `tests/bootstrap.ts` installe le
 * garde avant le premier test. Ces cas prouvent qu'un appel externe oublié
 * échoue — vite, et avec un message qui dit quoi faire — par chacun des
 * chemins réseau de l'app, et que la boucle locale (serveur HTTP de test,
 * Postgres) reste joignable.
 */

/** Vrai si l'erreur, ou l'une de ses causes, vient du garde. */
function blockedByGuard(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 6 && current; depth++) {
    const link = current as { code?: unknown; cause?: unknown; detail?: unknown }
    if (link.code === OUTBOUND_NETWORK_BLOCKED) return true
    // `cause` pour fetch/undici, `detail` pour les erreurs du SDK Stripe.
    current = link.cause ?? link.detail
  }
  return false
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('la requête externe a abouti alors que le réseau est bloqué')
}

test.group('Garde réseau des tests (#1070)', (group) => {
  // Refus voulus : ils ne doivent pas apparaître dans le rapport de fin de run.
  group.each.setup(() => expectBlockedConnections(true))
  group.each.teardown(() => expectBlockedConnections(false))

  test('fetch vers un hôte externe est refusé avec un message explicite', async ({ assert }) => {
    const error = await rejection(fetch('https://api.mistral.ai/v1/models'))

    assert.instanceOf(error, OutboundNetworkBlockedError)
    assert.include((error as Error).message, 'fetch https://api.mistral.ai')
    assert.include((error as Error).message, 'tests/support/fakes.ts')
    assert.include(expectedBlockedAttempts(), 'fetch https://api.mistral.ai')
  })

  test('une requête node:https est coupée avant toute connexion', async ({ assert }) => {
    const error = await new Promise<unknown>((resolve) => {
      https.get('https://api.stripe.com/v1/balance', () => resolve(null)).on('error', resolve)
    })

    assert.isTrue(blockedByGuard(error))
    assert.include(expectedBlockedAttempts(), 'api.stripe.com:443')
  })

  test('le SDK Stripe échoue sans joindre Stripe', async ({ assert }) => {
    const stripe = new Stripe('sk_test_network_guard', { maxNetworkRetries: 0 })

    const error = await rejection(stripe.balance.retrieve())

    assert.instanceOf(error, Stripe.errors.StripeConnectionError)
    assert.isTrue(blockedByGuard(error))
  })

  test('un appel Mistral oublié (sans swapFakeAiProvider) échoue', async ({ assert }) => {
    const before = expectedBlockedAttempts().length

    const error = await rejection(
      new MistralProvider().chat({
        model: 'mistral-small-latest',
        messages: [{ role: 'user', content: 'ping' }],
        tools: [],
        apiKey: null,
        timeoutMs: 1000,
        signal: AbortSignal.timeout(1000),
      })
    )

    assert.isTrue(blockedByGuard(error), String(error))
    assert.isAbove(expectedBlockedAttempts().length, before, 'le garde a vu passer l’appel')
  })

  test('la boucle locale reste joignable', async ({ assert, cleanup }) => {
    const server = http.createServer((_request, response) => response.end('local'))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    cleanup(() => new Promise<void>((resolve) => server.close(() => resolve())))
    const { port } = server.address() as AddressInfo

    const response = await fetch(`http://127.0.0.1:${port}/`)

    assert.equal(await response.text(), 'local')
  })

  test('hôtes permis : boucle locale et base de test, rien d’autre', ({ assert }) => {
    for (const host of ['localhost', '127.0.0.1', '127.0.1.1', '[::1]', 'app.localhost']) {
      assert.isTrue(isAllowedHost(host), host)
    }
    if (process.env.DB_HOST) assert.isTrue(isAllowedHost(process.env.DB_HOST))
    for (const host of [
      'api.mistral.ai',
      'api.stripe.com',
      'res.cloudinary.com',
      '8.8.8.8',
      '127.evil.example',
    ]) {
      assert.isFalse(isAllowedHost(host), host)
    }
  })
})
