/*
|--------------------------------------------------------------------------
| Contrôle d'environnement propre à la production (#1072)
|--------------------------------------------------------------------------
|
| `start/env.ts` déclare Stripe et VAPID en `optional()` : test, CI et local
| démarrent sans ces clés. En production, une clé absente ne se voyait qu'au
| premier paiement ou au premier envoi push. Ce module complète la validation
| du schéma : quand `NODE_ENV=production`, il fait échouer le démarrage si une
| de ces clés manque ou si le driver de session ou de queue ne tient pas en
| production.
|
| Module **pur**, sans import de `#start/env` : le test unitaire l'appelle avec
| des valeurs construites à la main, sans valider l'environnement complet.
|
*/

/**
 * Clés sans lesquelles un service vendu ne fonctionne pas en production.
 *
 * - Stripe : la clé d'API et les deux secrets de webhook (compte plateforme et
 *   comptes connectés, #876). Sans eux, paiements et webhooks échouent.
 * - VAPID : la paire de clés Web Push (#865). `VAPID_SUBJECT` a un repli sur
 *   `MAIL_FROM_ADDRESS` (config/push.ts), il reste facultatif.
 *
 * Les identifiants de prix (`STRIPE_*_PRICE_ID`) n'en font pas partie : le
 * catalogue tarifaire signale lui-même un prix absent.
 */
export const PRODUCTION_REQUIRED_KEYS = [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_CONNECT_WEBHOOK_SECRET',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
] as const

export type ProductionRequiredKey = (typeof PRODUCTION_REQUIRED_KEYS)[number]

/** Drivers de session refusés en production : `memory` perd les sessions à chaque redémarrage et n'est pas partagé entre processus. */
export const PRODUCTION_FORBIDDEN_SESSION_DRIVERS = ['memory'] as const

/**
 * Drivers de queue refusés en production : `sync` exécute chaque job dans la
 * requête qui le met en file. Les workers du `docker-compose.prod.yml` ne
 * reçoivent alors rien, et un envoi de mail ou un appel IA bloque la réponse.
 */
export const PRODUCTION_FORBIDDEN_QUEUE_DRIVERS = ['sync'] as const

/** Valeurs lues après la validation du schéma, secrets déjà libérés. */
export interface ProductionEnvValues extends Record<ProductionRequiredKey, string | undefined> {
  NODE_ENV: string
  SESSION_DRIVER: string
  QUEUE_DRIVER: string
}

function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === ''
}

/**
 * Liste les problèmes de configuration propres à la production, une ligne par
 * variable en cause. Vide hors production, ou si tout est en ordre.
 */
export function findProductionEnvProblems(values: ProductionEnvValues): string[] {
  if (values.NODE_ENV !== 'production') return []

  const problems: string[] = PRODUCTION_REQUIRED_KEYS.filter((key) => isBlank(values[key])).map(
    (key) => `${key} : requise en production`
  )

  if ((PRODUCTION_FORBIDDEN_SESSION_DRIVERS as readonly string[]).includes(values.SESSION_DRIVER)) {
    problems.push(
      `SESSION_DRIVER : « ${values.SESSION_DRIVER} » n'est pas utilisable en production (cookie ou database)`
    )
  }

  if ((PRODUCTION_FORBIDDEN_QUEUE_DRIVERS as readonly string[]).includes(values.QUEUE_DRIVER)) {
    problems.push(
      `QUEUE_DRIVER : « ${values.QUEUE_DRIVER} » n'est pas utilisable en production (database)`
    )
  }

  return problems
}

/**
 * Fait échouer le démarrage si la configuration de production est incomplète.
 * Le message liste toutes les variables en cause d'un coup, pour ne pas
 * découvrir la suivante au redémarrage d'après.
 */
export function assertProductionEnv(values: ProductionEnvValues): void {
  const problems = findProductionEnvProblems(values)
  if (problems.length === 0) return

  throw new Error(
    [
      'Configuration de production invalide — le démarrage est refusé (#1072) :',
      ...problems.map((problem) => `  - ${problem}`),
      'Voir .env.example et docs/dev/hosting.md.',
    ].join('\n')
  )
}
