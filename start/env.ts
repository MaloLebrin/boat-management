/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'
import { assertProductionEnv } from '#start/env_production'

const env = await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // Database (PostgreSQL)
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.secret(),
  DB_DATABASE: Env.schema.string(),
  // Pool et timeouts de session (#854) — défauts dans config/database.ts
  DB_POOL_MAX: Env.schema.number.optional(),
  DB_STATEMENT_TIMEOUT_MS: Env.schema.number.optional(),
  DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: Env.schema.number.optional(),
  // SSL pour Postgres managé (PaaS) — désactivé par défaut (réseau Docker interne)
  DB_SSL: Env.schema.boolean.optional(),
  DB_SSL_REJECT_UNAUTHORIZED: Env.schema.boolean.optional(),

  // App
  APP_NAME: Env.schema.string(),
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string(),
  // Proxies dont on honore `X-Forwarded-*` (#844) — vide = `loopback, uniquelocal`
  // (voir config/app.ts). Mal réglée, tous les throttles par IP sont globaux.
  TRUST_PROXY: Env.schema.string.optional(),
  // Page 503 statique (#864). `true` exige un redémarrage du process ; le
  // fichier `tmp/maintenance` bascule sans redémarrage. Absent = ouvert.
  MAINTENANCE_MODE: Env.schema.boolean.optional(),
  // Chiffrement au repos (#786) — distinct d'APP_KEY (cookies, sessions) pour
  // que l'une puisse tourner sans casser l'autre. `_PREVIOUS` n'est posée que
  // le temps d'une rotation (`node ace encryption:rotate`) — voir
  // docs/dev/encryption-keys.md.
  ENCRYPTION_KEY: Env.schema.secret(),
  ENCRYPTION_KEY_PREVIOUS: Env.schema.secret.optional(),

  // Session — `memory` reste accepté pour les tests, refusé en production
  // (start/env_production.ts, #1072).
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Queue — `sync` reste accepté pour les tests, refusé en production
  // (start/env_production.ts, #1072). `redis` retiré (#1072) : aucun adaptateur Redis n'est branché dans
  // config/queue.ts. Le remettre avec sa configuration, pas avant.
  QUEUE_DRIVER: Env.schema.enum(['sync', 'database'] as const),

  // AI
  AI_PROVIDER: Env.schema.string(),
  AI_MODEL: Env.schema.string.optional(),
  MISTRAL_API_KEY: Env.schema.secret(),

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: Env.schema.string(),
  CLOUDINARY_API_KEY: Env.schema.secret(),
  CLOUDINARY_API_SECRET: Env.schema.secret(),

  // Stripe — optionnelles au boot pour test, CI et local ; la clé d'API et les
  // deux secrets de webhook sont exigés en production (start/env_production.ts, #1072).
  STRIPE_SECRET_KEY: Env.schema.secret.optional(),
  STRIPE_WEBHOOK_SECRET: Env.schema.secret.optional(),
  // Endpoint « comptes connectés » (Stripe Connect, #876) : signé par son
  // propre secret, distinct de celui du compte plateforme.
  STRIPE_CONNECT_WEBHOOK_SECRET: Env.schema.secret.optional(),
  STRIPE_PRO_MONTHLY_PRICE_ID: Env.schema.string.optional(),
  STRIPE_PRO_ANNUAL_PRICE_ID: Env.schema.string.optional(),
  STRIPE_ENTERPRISE_MONTHLY_PRICE_ID: Env.schema.string.optional(),
  STRIPE_ENTERPRISE_ANNUAL_PRICE_ID: Env.schema.string.optional(),
  // Modules add-ons (épic #327) — items d'abonnement additionnels sur le socle Pro
  STRIPE_MODULE_CHARTER_MONTHLY_PRICE_ID: Env.schema.string.optional(),
  STRIPE_MODULE_CHARTER_ANNUAL_PRICE_ID: Env.schema.string.optional(),
  STRIPE_MODULE_CRM_INVOICING_MONTHLY_PRICE_ID: Env.schema.string.optional(),
  STRIPE_MODULE_CRM_INVOICING_ANNUAL_PRICE_ID: Env.schema.string.optional(),
  // Add-ons quantitatifs (épic #333) — item d'abonnement facturé à la quantité
  STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID: Env.schema.string.optional(),
  STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID: Env.schema.string.optional(),
  STRIPE_PUBLIC_KEY: Env.schema.string.optional(),
  STRIPE_CUSTOMER_PORTAL_ID: Env.schema.string.optional(),

  // Web Push (#497, #865). Optionnels au boot : test, CI et local démarrent
  // sans clés, le push est alors désactivé (config/push.ts) et `/up` signale
  // `checks.vapid: missing` sans faire échouer la probe. Obligatoires en
  // production : le démarrage échoue sans la paire (start/env_production.ts,
  // #1072) — voir docs/dev/hosting.md. Générer : `npx web-push generate-vapid-keys`.
  VAPID_PUBLIC_KEY: Env.schema.string.optional(),
  VAPID_PRIVATE_KEY: Env.schema.secret.optional(),
  VAPID_SUBJECT: Env.schema.string.optional(),

  // SSO OIDC (#874) — « Se connecter avec Google / Microsoft », plan Entreprise.
  // Optionnelles : sans la paire d'un fournisseur, son bouton n'apparaît pas et
  // ses routes répondent par un refus. Jamais de valeur dans le code — voir
  // docs/dev/sso.md pour créer les applications OAuth.
  GOOGLE_CLIENT_ID: Env.schema.string.optional(),
  GOOGLE_CLIENT_SECRET: Env.schema.secret.optional(),
  MICROSOFT_CLIENT_ID: Env.schema.string.optional(),
  MICROSOFT_CLIENT_SECRET: Env.schema.secret.optional(),
  // Locataire Entra ID : `organizations` (défaut, comptes professionnels de tout
  // locataire), `common`, `consumers` ou l'identifiant d'un locataire.
  MICROSOFT_TENANT: Env.schema.string.optional(),

  // Mail (SMTP)
  SMTP_HOST: Env.schema.string({ format: 'host' }),
  SMTP_PORT: Env.schema.number(),
  SMTP_SECURE: Env.schema.boolean(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.secret.optional(),
  MAIL_FROM_ADDRESS: Env.schema.string(),
  MAIL_FROM_NAME: Env.schema.string(),

  // Boîte qui reçoit les messages du formulaire de contact public (#450).
  // Vide → repli sur MAIL_FROM_ADDRESS.
  CONTACT_INBOX_EMAIL: Env.schema.string.optional(),

  // Identité de l'éditeur et de l'hébergeur affichée sur les mentions légales
  // (#466, obligation LCEN art. 6-III). Optionnelles pour ne pas bloquer le
  // démarrage en local ou en test : une valeur absente est rendue « à
  // compléter » sur la page publique — voir docs/dev/mentions-legales.md.
  LEGAL_COMPANY_NAME: Env.schema.string.optional(),
  LEGAL_LEGAL_FORM: Env.schema.string.optional(),
  LEGAL_SHARE_CAPITAL: Env.schema.string.optional(),
  LEGAL_REGISTRATION_NUMBER: Env.schema.string.optional(),
  LEGAL_VAT_NUMBER: Env.schema.string.optional(),
  LEGAL_ADDRESS: Env.schema.string.optional(),
  LEGAL_CONTACT_EMAIL: Env.schema.string.optional(),
  LEGAL_CONTACT_PHONE: Env.schema.string.optional(),
  LEGAL_PUBLICATION_DIRECTOR: Env.schema.string.optional(),
  LEGAL_HOST_NAME: Env.schema.string.optional(),
  LEGAL_HOST_ADDRESS: Env.schema.string.optional(),
  LEGAL_HOST_CONTACT: Env.schema.string.optional(),
  LEGAL_MEDIATOR_NAME: Env.schema.string.optional(),
  LEGAL_MEDIATOR_URL: Env.schema.string.optional(),
})

// Contrôle propre à la production (#1072) : Stripe, VAPID, drivers de session et de queue.
// Sans effet en développement et en test.
assertProductionEnv({
  NODE_ENV: env.get('NODE_ENV'),
  SESSION_DRIVER: env.get('SESSION_DRIVER'),
  QUEUE_DRIVER: env.get('QUEUE_DRIVER'),
  STRIPE_SECRET_KEY: env.get('STRIPE_SECRET_KEY')?.release(),
  STRIPE_WEBHOOK_SECRET: env.get('STRIPE_WEBHOOK_SECRET')?.release(),
  STRIPE_CONNECT_WEBHOOK_SECRET: env.get('STRIPE_CONNECT_WEBHOOK_SECRET')?.release(),
  VAPID_PUBLIC_KEY: env.get('VAPID_PUBLIC_KEY'),
  VAPID_PRIVATE_KEY: env.get('VAPID_PRIVATE_KEY')?.release(),
})

export default env
