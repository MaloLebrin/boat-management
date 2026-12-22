/*
|--------------------------------------------------------------------------
| HTTP kernel file
|--------------------------------------------------------------------------
|
| The HTTP kernel file is used to register the middleware with the server
| or the router.
|
*/

import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'
import app from '@adonisjs/core/services/app'

server.errorHandler(() => import('#exceptions/handler'))

server.use([
  () => import('#middleware/container_bindings_middleware'),
  // Referrer-Policy (#770) — hors Shield, que le kernel retire en test.
  () => import('#middleware/security_headers_middleware'),
  () => import('@adonisjs/static/static_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
  () => import('@adonisjs/vite/vite_middleware'),
  () => import('#middleware/inertia_middleware'),
])

router.use([
  // #864 — avant le body parser, la session et Inertia partagée : une base
  // indisponible ne doit pas empêcher la page 503. `/up` reste traversé.
  () => import('#middleware/maintenance_mode_middleware'),
  () => import('@adonisjs/core/bodyparser_middleware'),
  () => import('#middleware/large_multipart_upload_middleware'),
  () => import('@adonisjs/session/session_middleware'),
  ...(app.inTest ? [] : [() => import('@adonisjs/shield/shield_middleware')]),
  () => import('@adonisjs/auth/initialize_auth_middleware'),
  () => import('#middleware/silent_auth_middleware'),

  () => import('#middleware/initialize_bouncer_middleware'),
  () => import('#middleware/detect_user_locale_middleware'),
  // #478 — doit rester APRÈS `detect_user_locale_middleware` : la branche
  // d'expiration flashe `ctx.i18n.t('flash.demo.sessionExpired')`, et `ctx.i18n`
  // n'est posé que par ce middleware. Enregistré avant, il levait un
  // `TypeError: Cannot read properties of undefined (reading 't')` → page 500.
  // Il doit aussi rester APRÈS `silent_auth_middleware`, qui hydrate `ctx.auth.user`.
  () => import('#middleware/check_demo_session_middleware'),
  // #763 — révoque les sessions ouvertes avant une réinitialisation de mot de
  // passe. Placé ici pour les mêmes raisons que le middleware ci-dessus : il
  // a besoin de `ctx.auth.user` (posé par `silent_auth_middleware`) et de
  // `ctx.i18n` (posé par `detect_user_locale_middleware`) pour flasher son
  // message avant de rediriger.
  () => import('#middleware/revoked_session_middleware'),
  // #885 — registre des sessions : APRÈS le middleware ci-dessus (une session
  // déjà révoquée globalement ne doit pas être recensée) et pour les mêmes
  // raisons d'ordre (`ctx.auth.user`, `ctx.i18n`).
  () => import('#middleware/session_registry_middleware'),
  // #1141 — impersonation en lecture seule par un admin plateforme : APRÈS les
  // trois contrôles de session ci-dessus, qui portent sur la session de
  // l'admin. Il substitue ensuite le compte visé dans `ctx.auth` pour la
  // requête et refuse toute écriture — avant les middlewares nommés (`auth`,
  // garde de plan, de feature) et le contrôleur.
  () => import('#middleware/impersonation_middleware'),
])

export const middleware = router.named({
  guest: () => import('#middleware/guest_middleware'),
  auth: () => import('#middleware/auth_middleware'),
  requirePortsPlan: () => import('#middleware/require_ports_plan_middleware'),
  requireModulePlan: () => import('#middleware/require_module_plan_middleware'),
  // Feature flags (#1104) : 404 en lecture, flash + retour en écriture.
  requireFeature: () => import('#middleware/require_feature_middleware'),
  // Back-office plateforme `/admin/*` (#1104) : 404 pour tout autre, anonyme compris.
  platformAdmin: () => import('#middleware/platform_admin_middleware'),
  // Onglets « organisation » des réglages (#1188) : rôles internes seuls.
  staffSettings: () => import('#middleware/staff_settings_middleware'),
  // Garde des actions qui engagent des tiers ou de l'argent (#768) : envoi
  // d'e-mail sortant, invitation, paiement. L'app reste ouverte sans
  // vérification — voir `require_verified_email_middleware.ts`.
  requireVerifiedEmail: () => import('#middleware/require_verified_email_middleware'),
  // Jeton Bearer du plugin Signal K (#994) : routes `/api/instruments/*`, sans session.
  instrumentIngestToken: () => import('#middleware/instrument_ingest_token_middleware'),
  // API publique v1 (#873) : jeton d'organisation, puis portée par route.
  apiIpThrottle: () => import('#middleware/api_v1_ip_throttle_middleware'),
  apiToken: () => import('#middleware/api_token_middleware'),
  apiScope: () => import('#middleware/api_scope_middleware'),
})
