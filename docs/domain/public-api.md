# Domaine — API publique v1 (#873)

Contrat consommateur : `docs/api/README.md`. Ce fichier décrit l'implémentation.

## Plan et droits

- Flag `canUseApi` (`shared/types/plan.ts`) : Entreprise seul, capacité de tier pure (aucun module). `QuotaService.canUseApi` / `assertCanUseApi` (`QuotaExceededError('api')`, flash `flash.quota.apiExceeded`).
- Capability `api.manage` (admin seul), `OrganizationPolicy.manageApi`.

## Réglages — `/settings/api`

Routes (`start/routes/settings.ts`, groupe `auth()`) :

| Méthode | Route                      | Nom                           | Action                        |
| ------- | -------------------------- | ----------------------------- | ----------------------------- |
| GET     | `/settings/api`            | `settings.api`                | `ApiTokensController.index`   |
| POST    | `/settings/api/tokens`     | `settings.api.tokens.store`   | `ApiTokensController.store`   |
| DELETE  | `/settings/api/tokens/:id` | `settings.api.tokens.destroy` | `ApiTokensController.destroy` |

- Garde : `manageApi`, puis plan. `index` sous Entreprise redirige vers `/settings/billing` ; `store`/`destroy` lèvent `QuotaExceededError`.
- Validation : `createApiTokenValidator` (`app/validators/api_token.ts`) — `name` (1–100), `scopes` (≥ 1, `API_TOKEN_SCOPES`), `expiresIn` (`30`, `90`, `365`, `never`).
- Service : `ApiTokenService` (`create`, `revoke`, `listForOrganization`, `verifyBearer`, `settingsProps`). Création et révocation en transaction avec leur audit (`AuditLogService.log` accepte un `client`) ; création sous verrou de la ligne `organizations`. La vérification n'écrit `last_used_at` qu'après un hash juste. Le secret passe par le flash `apiTokenSecret`, puis `SettingsApiTab` le retire de l'historique Inertia (`router.replaceProp`).
- Erreurs (`app/exceptions/api_errors.ts`, `DomainError`) : `ApiTokenNotFoundError` (révocation d'un id d'une autre organisation), `ApiTokenLimitReachedError` (20 jetons actifs).
- Audit : `api_token.create` (nom, portées, durée), `api_token.revoke` — famille `api`.

## Routes `/api/v1`

`start/routes/api.ts`. Middlewares du groupe, dans l'ordre : `apiIpThrottle` (IP, 1 200/min, sans en-têtes) → `apiToken` (jeton + plan, pose `ctx.apiOrganization` / `ctx.apiToken`) → `apiV1Throttle` (jeton, 600/min, `X-RateLimit-*`). Puis `apiScope({ scope })` par route.

| Route                                     | Portée              | Service                                 |
| ----------------------------------------- | ------------------- | --------------------------------------- |
| `GET /api/v1/boats`                       | `read:boats`        | `PublicApiService.listBoats`            |
| `GET /api/v1/boats/:id`                   | `read:boats`        | `PublicApiService.showBoat`             |
| `GET /api/v1/boats/:id/maintenance-tasks` | `read:maintenance`  | `PublicApiService.listMaintenanceTasks` |
| `GET /api/v1/reservations`                | `read:reservations` | `PublicApiService.listReservations`     |
| `GET /api/v1/invoices`                    | `read:invoices`     | `PublicApiService.listInvoices`         |
| `GET /api/v1/clients`                     | `read:clients`      | `PublicApiService.listClients`          |

- Controllers : `app/controllers/api_v1/*` — `response.json(page, true)` pose l'`ETag` et répond 304 sur `If-None-Match`.
- Chaque requête filtre par `organization_id` ; un bateau d'une autre organisation lève `ApiResourceNotFoundError` (404 JSON par le handler).
- Pagination : curseur base64url de l'id, tri croissant, `limit` ≤ 100. Curseur illisible : `ApiInvalidCursorError` (422).
- Colonnes explicites pour chaque ressource (`BOAT_COLUMNS`, `MAINTENANCE_TASK_COLUMNS`, `RESERVATION_COLUMNS`, `INVOICE_COLUMNS`, `CLIENT_COLUMNS`). Réservations : bateaux à la corbeille exclus (`whereBoatAlive`) ; `currency` donne la devise des montants (#1191).

## Tests

- `tests/functional/api/public_api_v1.spec.ts` — authentification (absent, invalide, révoqué, expiré), plan, portées, isolation, pagination, `ETag`, débit.
- `tests/functional/settings/api_tokens.spec.ts` — écran, rôle, plan, secret affiché une fois, validation, révocation croisée, plafond.
- `tests/unit/transformers/public_api_transformer.spec.ts`, `tests/unit/plan_modules.spec.ts`, `tests/unit/policies/organization_policy.spec.ts`.
- `tests/inertia/settings_api_tab.spec.ts`.
