import { test } from '@japa/runner'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  assertProductionEnv,
  findProductionEnvProblems,
  PRODUCTION_REQUIRED_KEYS,
  type ProductionEnvValues,
} from '#start/env_production'

/**
 * Contrôle d'environnement propre à la production (#1072).
 *
 * Le module est pur : on l'appelle avec des valeurs construites ici, sans
 * importer `#start/env` (qui validerait l'environnement de test complet).
 * Les deux derniers tests relisent `start/env.ts` sur le disque, comme
 * `secrets_and_redaction.spec.ts`, pour vérifier le branchement.
 */

const ENV_SOURCE = readFileSync(
  fileURLToPath(new URL('../../../start/env.ts', import.meta.url)),
  'utf-8'
)

function productionValues(overrides: Partial<ProductionEnvValues> = {}): ProductionEnvValues {
  return {
    NODE_ENV: 'production',
    SESSION_DRIVER: 'cookie',
    QUEUE_DRIVER: 'database',
    STRIPE_SECRET_KEY: 'sk_live_x',
    STRIPE_WEBHOOK_SECRET: 'whsec_platform',
    STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connect',
    VAPID_PUBLIC_KEY: 'BPublic',
    VAPID_PRIVATE_KEY: 'private',
    ...overrides,
  }
}

function emptyValues(nodeEnv: string): ProductionEnvValues {
  return {
    NODE_ENV: nodeEnv,
    SESSION_DRIVER: 'memory',
    QUEUE_DRIVER: 'sync',
    STRIPE_SECRET_KEY: undefined,
    STRIPE_WEBHOOK_SECRET: undefined,
    STRIPE_CONNECT_WEBHOOK_SECRET: undefined,
    VAPID_PUBLIC_KEY: undefined,
    VAPID_PRIVATE_KEY: undefined,
  }
}

test.group('Production env guard (unit)', () => {
  test('development and test start without Stripe, VAPID, with the memory session and the sync queue', ({
    assert,
  }) => {
    for (const nodeEnv of ['development', 'test']) {
      assert.deepEqual(findProductionEnvProblems(emptyValues(nodeEnv)), [])
      assert.doesNotThrow(() => assertProductionEnv(emptyValues(nodeEnv)))
    }
  })

  test('a complete production configuration passes', ({ assert }) => {
    assert.deepEqual(findProductionEnvProblems(productionValues()), [])
    assert.doesNotThrow(() => assertProductionEnv(productionValues()))
  })

  test('each required key is reported when missing in production', ({ assert }) => {
    for (const key of PRODUCTION_REQUIRED_KEYS) {
      assert.deepEqual(findProductionEnvProblems(productionValues({ [key]: undefined })), [
        `${key} : requise en production`,
      ])
    }
  })

  test('an empty or blank value counts as missing', ({ assert }) => {
    assert.lengthOf(findProductionEnvProblems(productionValues({ STRIPE_SECRET_KEY: '' })), 1)
    assert.lengthOf(findProductionEnvProblems(productionValues({ VAPID_PRIVATE_KEY: '   ' })), 1)
  })

  test('the memory session driver is refused in production', ({ assert }) => {
    assert.deepEqual(findProductionEnvProblems(productionValues({ SESSION_DRIVER: 'memory' })), [
      "SESSION_DRIVER : « memory » n'est pas utilisable en production (cookie ou database)",
    ])
    assert.deepEqual(
      findProductionEnvProblems(productionValues({ SESSION_DRIVER: 'database' })),
      []
    )
  })

  test('the sync queue driver is refused in production', ({ assert }) => {
    assert.deepEqual(findProductionEnvProblems(productionValues({ QUEUE_DRIVER: 'sync' })), [
      "QUEUE_DRIVER : « sync » n'est pas utilisable en production (database)",
    ])
  })

  test('the startup error lists every offending variable at once', ({ assert }) => {
    const offending = [...PRODUCTION_REQUIRED_KEYS, 'SESSION_DRIVER', 'QUEUE_DRIVER']
    // Une assertion par variable, plus celle du titre : sans exception levée,
    // le compte n'est pas atteint et le test échoue au lieu de passer à vide.
    assert.plan(offending.length + 1)

    try {
      assertProductionEnv(emptyValues('production'))
    } catch (error) {
      const message = (error as Error).message
      assert.match(message, /démarrage est refusé/)
      for (const key of offending) {
        assert.include(message, key)
      }
    }
  })

  test('start/env.ts feeds the guard with every required key', ({ assert }) => {
    assert.include(ENV_SOURCE, 'assertProductionEnv({')
    const call = ENV_SOURCE.slice(ENV_SOURCE.indexOf('assertProductionEnv({'))

    for (const key of [...PRODUCTION_REQUIRED_KEYS, 'NODE_ENV', 'SESSION_DRIVER', 'QUEUE_DRIVER']) {
      assert.match(call, new RegExp(`${key}: env\\.get\\('${key}'\\)`), `${key} non transmise`)
    }
  })

  test('QUEUE_DRIVER no longer accepts redis while no adapter is wired', ({ assert }) => {
    const declaration = ENV_SOURCE.match(/QUEUE_DRIVER:\s*Env\.schema\.enum\(\[([^\]]*)\]/)

    assert.isNotNull(declaration, 'déclaration QUEUE_DRIVER introuvable')
    assert.notInclude(declaration![1], 'redis')
  })
})
