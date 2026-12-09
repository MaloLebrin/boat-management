# API publique FleetAi — v1

API JSON en lecture seule pour connecter un logiciel externe (logiciel de port, channel manager, comptabilité) aux données d'une organisation. Réservée au plan **Entreprise** (`PLAN_LIMITS.enterprise.canUseApi`). Issue d'origine : #873.

## Jetons d'accès

- Un jeton appartient à l'**organisation**, pas à un utilisateur : il survit au départ de l'admin qui l'a créé.
- Création et révocation dans **Réglages → API** (`/settings/api`), réservées à l'admin (capability `api.manage`).
- Chaque jeton a un nom, des **portées** et une validité (30 jours, 90 jours, 1 an ou sans expiration).
- Le **secret n'est affiché qu'une fois**, juste après la création. Seul son hash est stocké. Perdu : on révoque et on en crée un autre.
- 20 jetons actifs au plus par organisation (`API_MAX_TOKENS_PER_ORGANIZATION`).
- Création et révocation sont tracées dans le journal d'activité (`api_token.create`, `api_token.revoke`).
- Les secrets commencent par `fai_`, ce qui permet aux scanners de secrets de les repérer.

### Portées

| Portée              | Routes                                    |
| ------------------- | ----------------------------------------- |
| `read:boats`        | `GET /boats`, `GET /boats/:id`            |
| `read:maintenance`  | `GET /boats/:id/maintenance-tasks`        |
| `read:reservations` | `GET /reservations`                       |
| `read:invoices`     | `GET /invoices` (devis, factures, avoirs) |
| `read:clients`      | `GET /clients`                            |

## Authentification

```
Authorization: Bearer fai_…
```

| Statut | `error`              | Cas                                                                  |
| ------ | -------------------- | -------------------------------------------------------------------- |
| 401    | `unauthorized`       | jeton absent, mal formé, inconnu, révoqué ou expiré (même réponse)   |
| 403    | `plan_not_allowed`   | l'organisation n'est plus au plan Entreprise (le jeton est conservé) |
| 403    | `insufficient_scope` | le jeton ne porte pas la portée de la route                          |
| 422    | `validation`         | `?cursor=` illisible (tronqué, mal encodé)                           |
| 404    | `not_found`          | ressource absente **ou appartenant à une autre organisation**        |
| 429    | `rate_limited`       | limite de débit atteinte (`Retry-After` en secondes)                 |

Toutes les erreurs ont la forme `{ "error": "<code>", "message": "<texte>" }` (sauf 429 : `{ "error": "rate_limited", "retryAfter": <s> }`). Le message suit la langue de `Accept-Language`.

## Routes (`/api/v1`)

| Méthode | Chemin                                | Réponse                              |
| ------- | ------------------------------------- | ------------------------------------ |
| GET     | `/api/v1/boats`                       | page de bateaux                      |
| GET     | `/api/v1/boats/:id`                   | `{ "data": Boat }`                   |
| GET     | `/api/v1/boats/:id/maintenance-tasks` | page de tâches d'entretien du bateau |
| GET     | `/api/v1/reservations`                | page de réservations                 |
| GET     | `/api/v1/invoices`                    | page de devis / factures / avoirs    |
| GET     | `/api/v1/clients`                     | page de fiches clients (module CRM)  |

Les objets reprennent les transformers des écrans : `toApiBoat` (bâti sur `toBoatOwnerSummary`), `toMaintenanceTask`, `toBoatReservationRow`, `toInvoiceRow`, `toClientRow`. Les types TypeScript sont dans `shared/types/public_api.ts`, `reservation.ts`, `invoice.ts`, `client.ts`.

### Pagination par curseur

```json
{ "data": [ … ], "nextCursor": "MTI" }
```

- `?limit=` : 50 par défaut, 100 au plus.
- `?cursor=` : la valeur `nextCursor` de la page précédente. `null` = fin de liste.
- Tri par identifiant croissant : une ligne créée pendant le parcours arrive en fin de liste, aucune n'est servie deux fois. Le curseur est opaque ; un curseur présent mais illisible répond `422 validation` (plutôt que de repartir en silence de la première page).

### Cache

Chaque réponse porte un `ETag`. Renvoyé en `If-None-Match`, il donne un `304 Not Modified` sans corps quand rien n'a changé.

### Limitation de débit

- **600 requêtes par minute et par jeton** (`API_RATE_LIMIT_PER_MINUTE`). En-têtes `X-RateLimit-Limit` et `X-RateLimit-Remaining` sur chaque réponse.
- En amont, un compteur par IP (1 200/min) borne la devinette de jetons. Il ne pose pas d'en-têtes.

## Exemples

```bash
curl -H "Authorization: Bearer $FLEETAI_TOKEN" https://app.fleetai.app/api/v1/boats

curl -H "Authorization: Bearer $FLEETAI_TOKEN" \
  "https://app.fleetai.app/api/v1/invoices?limit=100&cursor=MTI"

curl -H "Authorization: Bearer $FLEETAI_TOKEN" \
  https://app.fleetai.app/api/v1/boats/42/maintenance-tasks
```

## Versionnement et dépréciation

- Le préfixe `/api/v1` est figé. Un changement incompatible (champ retiré ou renommé, sens modifié) ouvre `/api/v2`, qui vit **à côté** de v1.
- Ajouter un champ, une route ou une portée n'est pas un changement incompatible : les clients doivent ignorer les champs inconnus.
- Une version dépréciée reste servie au moins 12 mois après l'annonce, avec un en-tête `Deprecation` sur ses réponses.

## Notes d'implémentation

- **Jetons** : format et table du `DbAccessTokensProvider` d'`@adonisjs/auth` (`Organization.accessTokens`, table `auth_access_tokens`, type `organization_api_token`, classe `AccessToken`). Deux opérations sont réécrites dans `ApiTokenService` :
  - **création** dans une transaction, la ligne de l'organisation verrouillée (`FOR UPDATE`) : le plafond de 20 ne peut pas être dépassé par deux créations simultanées, et l'insertion (avec `created_by_user_id`) et l'audit partent ensemble ;
  - **vérification** : le provider écrit `last_used_at` avant de comparer le hash ; ici, seulement après un hash juste et un jeton non expiré.
- **Secret dans l'historique** : Inertia écrit les props dans `history.state`. `SettingsApiTab` recopie le secret dans un état local puis appelle `router.replaceProp('createdToken', null)` au montage : Précédent / Suivant ne le réaffichent pas.
- **Bateaux à la corbeille** : leurs réservations sont exclues de `GET /reservations` (`whereBoatAlive`), comme le bateau l'est de `GET /boats`.
- **Pas de guard dans `config/auth.ts`.** Un guard dont l'utilisateur est une `Organization` ferait passer `ctx.auth.user` au type `User | Organization` dans tout le code (plus de 200 usages). Le middleware `apiToken` (`app/middleware/api_token_middleware.ts`) joue ce rôle : il vérifie le jeton, contrôle le plan et pose `ctx.apiOrganization` / `ctx.apiToken`. `apiScope({ scope })` contrôle la portée par route.
- **Ordre des middlewares** : compteur IP → jeton + plan → compteur par jeton → portée.
- **Isolation** : chaque requête de `PublicApiService` est filtrée par `organization_id` ; un id d'ailleurs lève `ApiResourceNotFoundError` (404).
- **CSRF** : la v1 n'a que des GET, hors du champ du CSRF de Shield. Les routes d'écriture devront être ajoutées à `exceptRoutes` (`config/shield.ts`), avec leur test.

## Pas encore livré

- Routes d'écriture : `POST /boats/:id/maintenance-events`, `POST /boats/:id/reservations` (avec `checkConflict`), portées `write:*`.
- Webhooks sortants (`webhook_endpoints`, signature HMAC `X-FleetAi-Signature`, retries, journal des livraisons).
- Spec OpenAPI servie sur `/api/v1/openapi.json`.
- Quotas mensuels par plan.
