# Lifecycle d’une requête (HTTP → Inertia)

## Middlewares (ordre)

Référence: `start/kernel.ts`.

L'ordre ci-dessous est celui de `start/kernel.ts` : le mettre à jour dans la
même PR que toute modification du kernel.

### Server middleware

Exécutés sur toutes les requêtes, même sans route trouvée.

- `#middleware/container_bindings_middleware`
- `#middleware/security_headers_middleware` (Referrer-Policy, #770 — hors Shield, donc actif aussi en test)
- `@adonisjs/static/static_middleware`
- `@adonisjs/cors/cors_middleware`
- `@adonisjs/vite/vite_middleware`
- `#middleware/inertia_middleware`

### Router middleware

Exécutés sur toutes les requêtes qui correspondent à une route.

- `#middleware/maintenance_mode_middleware` (503 statique si `MAINTENANCE_MODE` ou `tmp/maintenance`, sauf `/up` ; avant le body parser et la session, #864)
- `@adonisjs/core/bodyparser_middleware`
- `#middleware/large_multipart_upload_middleware`
- `@adonisjs/session/session_middleware`
- `@adonisjs/shield/shield_middleware` (retiré en test : `app.inTest`)
- `@adonisjs/auth/initialize_auth_middleware`
- `#middleware/silent_auth_middleware`
- `#middleware/initialize_bouncer_middleware`
- `#middleware/detect_user_locale_middleware` (pose `ctx.i18n`)
- `#middleware/check_demo_session_middleware` (#478 — après `silent_auth` et `detect_user_locale`)
- `#middleware/revoked_session_middleware` (#763 — mêmes contraintes d'ordre)
- `#middleware/session_registry_middleware` (#885 — après `revoked_session`)

### Middleware nommés

Posés route par route via `middleware.<nom>()`.

- `guest`, `auth`
- `requirePortsPlan`, `requireModulePlan` (garde du plan)
- `requireVerifiedEmail` (#768 — actions qui engagent des tiers ou de l'argent)
- `instrumentIngestToken` (#994 — jeton Bearer des routes `/api/instruments/*`, sans session)

## Auth & guest

Référence: `start/kernel.ts` (middleware nommés) et `start/routes/auth.ts`.

- `middleware.guest()` protège les pages signup/login (accès seulement si non-authentifié).
- `middleware.auth()` protège le reste des routes métier (ex: `start/routes/boats.ts`).

## ACL (Bouncer)

Référence: `app/policies/` et `app/middleware/initialize_bouncer_middleware.ts`.

- L'autorisation passe par les policies (même organisation + capabilities).
- `app/abilities/main.ts` ne déclare aucune ability.

## Inertia

Référence: `inertia/app.ts` et `config/inertia.ts`.

- SSR: activé sur toutes les pages (`config/inertia.ts` → `ssr.enabled=true`, entrée `inertia/ssr.ts`) — voir la règle « État de module et SSR » de `CLAUDE.md`
- Résolution pages: `inertia/pages/**/*.vue` avec layout par défaut `inertia/layouts/default.vue`
