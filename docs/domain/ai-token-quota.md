# Quota de tokens IA — Documentation technique

> Limite mensuelle de consommation Mistral AI par organisation. Pro : 1 000 000 tokens/mois. Enterprise : illimité.

---

## 1. Limites par plan

Source de vérité : `shared/types/plan.ts` → `PLAN_LIMITS[plan].aiTokensPerMonth`.

| Plan       | `canUseAI` | `aiTokensPerMonth` |
| ---------- | ---------- | ------------------ |
| Starter    | `false`    | `null` (N/A)       |
| Pro        | `true`     | `1 000 000`        |
| Enterprise | `true`     | `null` (illimité)  |

`null` signifie illimité — `AiTokenQuotaService.reserveTokens()` ne réserve rien quand la limite est `null`.

### Surcharge temporaire depuis le back-office (#1140)

Un admin plateforme peut poser, sur la fiche `/admin/organizations/:id`, un plafond mensuel qui **remplace** celui du plan jusqu'à une date obligatoire (table `organization_ai_quota_overrides`, au plus 90 jours, au plus 50 000 000 tokens, toujours au-dessus du plafond du plan). `AiTokenQuotaService.monthlyLimit(org)` est la seule lecture du plafond : surcharge **active** (`expires_at` dans le futur) d'abord, sinon `PLAN_LIMITS`. Une surcharge expirée est ignorée sans job de nettoyage. Un plan sans plafond le reste : une surcharge ne pose jamais de limite à un plan illimité ou sans IA. La réservation, le filtre `hasRemainingTokens`, les seuils de notification (80 % / 100 % du plafond en vigueur), la page de facturation et le pied du copilote lisent tous `monthlyLimit`. Le plan, lui, n'est jamais touché : un plan offert passe par Stripe. Le plan Starter n'a pas accès à l'IA du produit (`canUseAI: false`) ; ses seuls appels passent par les outils publics, en payeur `unmetered` (cf. §5).

---

## 1 bis. Réservation : pourquoi le plafond tient entre processus (#776)

Le plafond était vérifié par un _read-modify-write_ — lire la consommation du
mois, comparer, écrire plus tard — protégé par un **mutex en mémoire**. Ce
mutex était mono-processus, et le repo lance déjà trois processus : le serveur
web, `queue:work` et `queue:work:ai`. Les appels au quota partent des deux
côtés (requêtes HTTP **et** jobs), donc chacun avait sa propre `Map` de
verrous et le plafond se contournait par course, sur une fenêtre large comme
un appel Mistral.

Le mécanisme est désormais une **réservation** :

1. `reserveTokens(org)` pose `AI_CALL_TOKEN_RESERVATION` (4 000) dans la
   colonne `reserved_tokens`, par un `INSERT … ON CONFLICT DO UPDATE … WHERE
tokens_used + reserved_tokens + N <= limite`. **Zéro ligne affectée =
   plafond atteint** → `QuotaExceededError`. La base est la seule autorité.
2. L'appel IA a lieu ; `recordUsage()` émarge la consommation réelle dans
   `tokens_used`, inchangé.
3. `release()` rend la réservation, dans un `finally`.

La réservation ne dure pas plus longtemps que l'appel, et l'appel est borné
(#853) : 30 s pour un tour de chat, 120 s pour une analyse. À l'échéance,
`AiProviderTimeoutError` traverse le `finally`, qui rend la réservation.

`reserved_tokens` est une colonne **distincte** à dessein : les seuils de
notification (80 %, 100 %), `getUsage()` et les statistiques ne lisent que la
consommation réelle, donc une réservation en vol ne déclenche pas d'alerte
prématurée ni de double notification.

⚠️ Un processus tué en plein appel ne relâche pas sa réservation : elle reste
comptée sur la ligne du mois en cours, qui cesse de servir au quota le 1er du
mois suivant. La fuite est
bornée à 4 000 tokens par appel interrompu, soit 0,4 % du plafond Pro ;
`clearReservations(organizationId)` existe pour le rattrapage.

`withBestEffortOrgLock` subsiste, mais **uniquement** pour le plafond de
conversations à vie du plan starter, qui ne passe pas par le compteur de
tokens. Il reste mono-processus et assumé comme tel : son dépassement coûte
une conversation, pas un budget Mistral, et le corriger demanderait de tenir
un verrou de base pendant tout un appel IA.

## 2. Architecture

```
AiAnalysisService.generateFleetAnalysis()
AiAnalysisService.generateBoatSuggestions()
RunAiChat.execute()
       │
       │  reserveTokens()  ← upsert conditionnel : 0 ligne = quota dépassé
       ▼
AiTokenQuotaService
       │
       │  recordUsage()  ← upsert atomique PostgreSQL
       │  release()      ← rend la réservation
       ▼
Table ai_token_usages (organization_id, month, tokens_used, reserved_tokens, byok_tokens_used)
       │
       │  seuil 80% ou 100% franchi ?
       ▼
AiTokenThresholdCrossed.dispatch(org, percent)
       │
       ▼
SendAiTokenQuotaNotification.handle()
       │
       ▼
EmailQueueService.sendAiTokenQuotaWarning()
       │
       ▼
Email admins  (template: resources/views/emails/ai_token_quota_warning.edge)
```

---

## 3. Base de données

### Table `ai_token_usages`

Migration : `database/migrations/1793000000000_create_ai_token_usages_table.ts`

| Colonne            | Type               | Notes                                                                     |
| ------------------ | ------------------ | ------------------------------------------------------------------------- |
| `id`               | PK auto-increment  |                                                                           |
| `organization_id`  | FK → organizations | `ON DELETE CASCADE`                                                       |
| `month`            | `varchar(7)`       | Format `YYYY-MM`                                                          |
| `tokens_used`      | `bigint unsigned`  | Défaut `0` — tokens payés par la clé de l'app, seuls comptés par le quota |
| `reserved_tokens`  | `bigint unsigned`  | Défaut `0` — réservations en vol (#776)                                   |
| `byok_tokens_used` | `bigint unsigned`  | Défaut `0` — tokens payés par la clé BYOK de l'org (#1132), hors quota    |
| `created_at`       | datetime           |                                                                           |
| `updated_at`       | datetime           |                                                                           |

Contrainte unique : `(organization_id, month)` — une seule ligne par organisation par mois.

### Table `ai_feature_token_usages` (#1346)

Migration : `database/migrations/1920000000000_create_ai_feature_token_usages.ts`. Ventilation des mêmes tokens par feature IA : `organization_id` (FK cascade), `month`, `feature` (valeur d'`AI_FEATURES`), `tokens_used`, `byok_tokens_used`. Unique `(organization_id, month, feature)`.

Elle est écrite **dans la même instruction SQL** que `ai_token_usages` (CTE) : les deux totaux ne peuvent pas diverger. Le quota ne la lit jamais ; elle ne sert qu'au back-office. Les tokens d'avant #1346 n'ont pas de feature : `AdminAiUsageService.features()` rend l'écart avec le total du mois sur une ligne `unattributed`. Restent en dehors : les visiteurs anonymes (`public_ai_usages`, déjà ventilé par surface) et les appels `unmetered` d'un compte starter sur les outils publics, qu'aucun compteur ne mesure.

### Modèle Lucid

`app/models/ai_token_usage.ts` — relation `belongsTo Organization`.

---

## 4. `AiTokenQuotaService`

`app/services/ai_token_quota_service.ts`

### `currentMonthKey(): string`

Retourne la clé du mois courant au format `YYYY-MM` (ex: `2026-06`).

### `getUsage(organizationId, month?): Promise<number>`

Lit `tokens_used` depuis `ai_token_usages` pour le mois donné (mois courant par défaut). Retourne `0` si aucune ligne n'existe. La colonne `bigint` est castée en `Number()`.

### `reserveTokens(org): Promise<AiTokenReservation>`

Le contrôle opposable (#776) : un `INSERT … ON CONFLICT DO UPDATE … WHERE` atomique qui réserve `AI_CALL_TOKEN_RESERVATION` tokens le temps de l'appel, ou lève `QuotaExceededError('ai_tokens', { limit, current, upgradeTo })` quand `tokens_used + reserved_tokens + réservation > limit`. Ne réserve rien pour un plan illimité. `release()` est idempotent et ne lève jamais.

**Seule `AiGateway` l'appelle** (#1064) — cf. §5.

### `monthlyLimit(org): Promise<number | null>` et `activeOverride(organizationId, now?)`

Plafond en vigueur (#1140) : la surcharge active du back-office, sinon `PLAN_LIMITS[org.plan].aiTokensPerMonth` ; `null` si le plan n'a pas de plafond. `reserveTokens`, `hasRemainingTokens` et `recordUsage` s'en servent. `activeOverride` rend `{ tokensPerMonth, expiresAt }` ou `null`.

### `hasRemainingTokens(org): Promise<boolean>`

Lecture seule, sans réservation : `true` si le plan est illimité ou si `tokens_used < limit`. Sert de filtre aux traitements par lots, via `AiGateway.hasCapacity` — ce n'est pas le contrôle opposable.

### `recordUsage(org, tokensUsed, feature): Promise<void>`

Ignore les appels à `tokensUsed <= 0`.

Exécute un **upsert atomique PostgreSQL** (précédé, dans la même instruction, de l'upsert de `ai_feature_token_usages`, #1346) :

```sql
INSERT INTO ai_token_usages (organization_id, month, tokens_used, created_at, updated_at)
VALUES (?, ?, ?, NOW(), NOW())
ON CONFLICT (organization_id, month)
DO UPDATE SET tokens_used = ai_token_usages.tokens_used + EXCLUDED.tokens_used,
             updated_at = NOW()
RETURNING tokens_used
```

L'upsert retourne `tokens_used` post-mise-à-jour. `oldUsed` est dérivé de `newUsed - tokensUsed` pour évaluer les seuils de notification. Cette approche est race-condition-safe : deux appels concurrents (ex. analyse flotte + suggestions bateau pour la même org) ne peuvent pas violer la contrainte unique.

Après l'upsert, si `limit !== null`, évalue si un seuil a été franchi :

```
oldPercent = (oldUsed / limit) × 100
newPercent = (newUsed / limit) × 100

si oldPercent < 80 && newPercent >= 80  → dispatch AiTokenThresholdCrossed(org, 80)
si oldPercent < 100 && newPercent >= 100 → dispatch AiTokenThresholdCrossed(org, 100)
```

Les deux seuils peuvent être déclenchés dans le même appel si l'incrément est suffisamment grand.

### `recordByokUsage(org, tokensUsed, feature): Promise<void>`

Émarge dans `byok_tokens_used` les tokens payés par la clé BYOK de l'organisation (#1132), par le même upsert atomique que `recordUsage`. **Aucun seuil n'est évalué** et `tokens_used` ne bouge pas : l'org paie ces tokens chez son fournisseur, ils ne doivent ni entamer le quota de l'app (qui couvre les analyses, le diagnostic, les suggestions…) ni déclencher la notification 80 % / 100 %. Ils restent mesurés pour le back-office (`/admin`, fiche organisation).

Avant #1132, l'usage BYOK allait dans `tokens_used` : une org `pro` qui parlait beaucoup au copilote sur sa propre clé épuisait le quota de la plateforme et perdait les autres fonctions IA. Les mois antérieurs à la migration gardent leur historique mélangé.

### `purgeBefore(oldestKeptMonth): Promise<number>`

Supprime les lignes de `ai_token_usages` des mois **antérieurs** à `oldestKeptMonth` (`yyyy-MM`) et rend leur nombre ; purge aussi `ai_feature_token_usages` (#1346). Appelé par `ResetAiTokenUsage` le 1er de chaque mois (#1126).

---

## 5. Point d'application du quota : `AiGateway`

`app/services/ai/ai_gateway.ts` — **le seul endroit** où le quota de tokens est réservé et émargé (#1064). Les services qui appellent un modèle ne voient plus `AiTokenQuotaService` : ils passent par `aiGateway.run(org, feature, messages)` ou `aiGateway.session(payer, feature, fn)`. Le test `tests/unit/hygiene/ai_gateway_only.spec.ts` échoue si un autre fichier de `app/` réserve, émarge ou appelle un fournisseur.

Cycle d'un appel, identique pour toutes les features :

```
1. qui paie       clé BYOK de l'org (features de AI_FEATURES_WITH_BYOK) ou clé Mistral de l'app
2. contrôle       reserveTokens(org)            ← QuotaExceededError si plafond atteint
                  (rien en BYOK ; budget quotidien global pour un anonyme)
3. appel          adaptateur du fournisseur, borné par AI_FEATURE_TIMEOUT_MS[feature]
4. émargement     recordUsage(org, tokensUsed)  ← seuils 80 % / 100 %
                  (recordByokUsage en BYOK : compteur à part, sans seuil)
5. libération     reservation.release()         ← dans un finally
```

| Site d'appel                                  | Feature              | Forme     | Émargement                      |
| --------------------------------------------- | -------------------- | --------- | ------------------------------- |
| `AiAnalysisService.generateFleetAnalysis`     | `fleet_analysis`     | `run`     | dès la réponse du modèle        |
| `AiAnalysisService.generateBoatSuggestions`   | `boat_suggestions`   | `run`     | dès la réponse du modèle        |
| `AiAnalysisService.generateEngineSuggestions` | `engine_suggestions` | `run`     | dès la réponse du modèle        |
| `AiAnalysisService.generateEngineDiagnosis`   | `engine_diagnosis`   | `run`     | dès la réponse du modèle        |
| `RunAiChat` (queue `ai`)                      | `queue_chat`         | `run`     | dès la réponse du modèle        |
| `AssistantChatService`                        | `assistant`          | `session` | à la fin du tour, même en échec |
| `SparePartChatService`                        | `spare_part_chat`    | `session` | à la fin du tour, même en échec |
| `PublicDiagnosisService`                      | `public_diagnosis`   | `session` | à la fin du tour, même en échec |
| `PublicPartSearchService`                     | `public_part_search` | `session` | à la fin du tour, même en échec |

`run` émarge dès que le modèle a répondu. `session` émarge à sa sortie le cumul de ses appels, **que le tour aboutisse ou non** : une réponse invalide lève avant toute écriture — rien n'est persisté — mais les tokens consommés chez le fournisseur sont dus. Avant #1064, un tour de chat en échec n'était pas compté.

**Payeurs admis** — `AI_FEATURE_PAYERS` (`shared/constants/ai.ts`) : toute feature admet une organisation ; `public` et `unmetered` ne sont admis que sur `public_diagnosis` et `public_part_search`. Un autre couple lève `AiPayerNotAllowedError` avant tout appel : un site d'appel ne peut pas sortir une feature du quota en changeant de payeur.

### 5.1 `RunAiChat` (job de queue)

`QuotaExceededError` levée par la passerelle est interceptée : `logger.warn`, `dedupService.markFailed`, sortie sans relance (la limite mensuelle ne change pas entre deux tentatives). Depuis #1064 le job passe par la même réservation que les autres features (il lisait l'usage sans réserver) : il est donc refusé, comme elles, quand il reste moins d'une réservation (`AI_CALL_TOKEN_RESERVATION`) avant le plafond.

### 5.2 `AssistantChatService` (copilote, #642)

Voir `docs/domain/assistant.md`. Toute la boucle d'outils d'un tour (un à quatre appels, relance corrective comprise) tient dans **une** session : une seule réservation, les tokens de tous les appels sont sommés et émargés une fois. En BYOK (`session.byok`), pas de réservation — l'org consomme sur son compte — et l'usage est émargé à part, dans `byok_tokens_used` (#1132) : mesuré, mais hors quota et hors notification de seuil.

### 5.3 Outils publics (diagnostic, recherche de pièces)

Le payeur dépend de l'appelant (`#payerFor`) : `organization` pour un plan avec IA, `public` pour un anonyme (budget quotidien global `PublicAiBudgetService`, #762), `unmetered` pour un `starter` connecté (aucun compteur de tokens). Les plafonds de **conversations** (par session, par IP, par org starter) ne sont pas un quota de tokens : ils restent dans ces services.

### 5.4 Suggestions proactives

`AiProactiveSuggestionService.isOrgEligible` écarte une org sans capacité avant de construire son contexte, via `aiGateway.hasCapacity(org, 'boat_suggestions')` — lecture seule. Le contrôle opposable reste la réservation au moment de l'appel.

### 5.5 Ce qui reste hors de la passerelle

`quotaService.assertCanUseAI(org)` dans les contrôleurs (`ai_controller`, `assistant_controller`, `spare_part_chat_controller`) est une **garde d'accès au plan** (`canUseAI`), pas un contrôle de tokens : elle protège aussi des actions qui n'appellent aucun modèle (lire une conversation de recherche de pièces, confirmer une action du copilote). Elle reste donc sur les routes. Exception (#1195) : rejeter une proposition du copilote et archiver sa conversation n'ont pas cette garde, pour que le fil puisse se clore après une rétrogradation du plan.

---

## 6. Notification par email (seuils 80 % et 100 %)

### Événement

`app/events/ai_token_threshold_crossed.ts` — porte `organization` et `percent` (80 ou 100).

Dispatché par `AiTokenQuotaService.recordUsage()` après l'upsert.

### Listener

`app/listeners/send_ai_token_quota_notification.ts`

1. Charge tous les `OrganizationMembership` avec `role === 'admin'` + preload `user`.
2. Pour chaque admin, appelle `emailQueueService.sendAiTokenQuotaWarning(...)` avec `correlationSuffix: "<orgId>:<percent>:<yyyy-MM>"`.

### Déduplication

`correlationSuffix` génère un `correlationId` : `ai-token-quota-warning:<orgId>:<percent>:<yyyy-MM>`.

Ce `correlationId` sert de dedup key dans `SendEmail` — **un seul email par admin par seuil par mois**, même si `recordUsage()` est appelé de nombreuses fois au-dessus du seuil.

### Template email

`resources/views/emails/ai_token_quota_warning.edge`

Contenu bilingue FR + EN dans un seul email. Deux variantes :

| Condition        | Sujet                                                                    | Corps                                               |
| ---------------- | ------------------------------------------------------------------------ | --------------------------------------------------- |
| `percent < 100`  | `Tokens IA à 80% — FleetAi / AI tokens at 80% — FleetAi`                 | Consommation à `percent`% + lien billing            |
| `percent >= 100` | `Limite tokens IA atteinte — FleetAi / AI token limit reached — FleetAi` | IA indisponible jusqu'au 1er du mois + lien billing |

CTA : bouton "Manage subscription / Gérer l'abonnement" → `APP_URL/settings/billing`.

---

## 7. Purge mensuelle et historique

### Job `ResetAiTokenUsage`

`app/jobs/reset_ai_token_usage.ts` — queue `default`, `maxRetries: 2`.

Le quota se lit sur la ligne du mois courant, qui naît vide le 1er : aucune remise à zéro n'est nécessaire. Depuis #1126, le job garde le mois courant et les `AI_TOKEN_USAGE_RETENTION_MONTHS` (12) précédents (`shared/constants/ai_token_usage.ts`), et supprime les plus anciens par `aiTokenQuotaService.purgeBefore(...)`. Ces mois alimentent l'écran « Consommation IA » du back-office (`/admin/ai-usage`), qui montre `tokens_used` (part du quota) et `byok_tokens_used` à côté (#1132). La table ne porte aucune donnée personnelle.

### Planification

`start/scheduler.ts`

```ts
await ResetAiTokenUsage.schedule({})
  .cron('0 1 1 * *') // 1er du mois à 01h00
  .timezone('Europe/Paris')
  .id('monthly-reset-ai-token-usage')
  .run()
```

> Historique : jusqu'à #1126, le job supprimait le mois précédent. L'historique se remplit donc à partir du déploiement de #1126 ; les mois antérieurs sont perdus.

---

## 8. Affichage côté frontend

### `SettingsController.billing()`

`app/controllers/settings_controller.ts`

`aiTokensUsed` est récupéré en parallèle avec les autres compteurs de quota :

```ts
const [boatCount, memberCount, activeSub, aiTokensUsed] = await Promise.all([
  quotaService.countBoats(org),
  quotaService.countMembers(org),
  subscriptionService.getActive(org.id),
  aiTokenQuotaService.getUsage(org.id),
])
```

Prop `quotaUsage.aiTokens` transmise au frontend :

```ts
aiTokens: { used: aiTokensUsed, limit: aiTokensLimit } // aiTokenQuotaService.monthlyLimit(org), surcharge comprise (#1140)
// Pro  → { used: 450000, limit: 1000000 }
// Enterprise → { used: 0, limit: null }  (null = illimité → afficher "∞")
```

### Composant

`inertia/components/settings/tabs/SettingsBillingTab.vue`

Affiche une jauge `SettingsBillingUsageGauge` pour les tokens IA, visible uniquement si `quotaUsage.canUseAI === true`. Clé i18n : `settings.billing.usage.aiTokens`.

---

## 9. `QuotaExceededError` pour `ai_tokens`

`app/exceptions/quota_errors.ts`

```ts
new QuotaExceededError('ai_tokens', {
  limit: 1_000_000,
  current: currentUsage,
  upgradeTo: getUpgradeTier(org.plan), // 'enterprise' pour Pro
})
```

`QuotaFeature` inclut `'ai_tokens'`. Le handler global AdonisJS (`app/exceptions/handler.ts`) catch cette erreur non gérée et flash `flash.quota.aiTokensExceeded`.

Dans les services (`AiAnalysisService`, `RunAiChat`), l'erreur est catch localement pour un traitement spécifique (redirection vs sortie propre du job).

---

## 10. Séquence complète — appel IA côté chat

```
Client (frontend)
    │  POST /ai/chat (Inertia router.post)
    ▼
AiController.chat()
    │  quotaService.assertCanUseAI(org)         ← vérifie canUseAI (plan)
    │  aiQueueService.enqueueChat(messages, org) ← organisationId dans le payload
    ▼
RunAiChat (queue 'ai')
    │  dedupService.markRunning()
    │  aiGateway.run(org, 'queue_chat', messages)
    │    ├─ reserveTokens(org)                   ← QuotaExceededError si plafond atteint
    │    ├─ adaptateur Mistral                   ← appel au fournisseur
    │    ├─ recordUsage(org, tokensUsed)
    │    │    └─ upsert atomique
    │    │    └─ si seuil 80/100% : dispatch AiTokenThresholdCrossed
    │    │         └─ SendAiTokenQuotaNotification.handle()
    │    │              └─ emailQueueService.sendAiTokenQuotaWarning() (dédupliqué)
    │    └─ release()
    │
    │── si QuotaExceededError:
    │     logger.warn + dedupService.markFailed + return (pas de retry)
    │  dedupService.markCompleted()
    ▼
(résultat disponible via polling / webhook côté frontend)
```

---

## 11. Fichiers de référence

| Fichier                                                             | Rôle                                                                          |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `shared/types/plan.ts`                                              | `PlanQuotas.aiTokensPerMonth`, `QuotaUsage.aiTokens`, `PLAN_LIMITS`           |
| `app/services/ai/ai_gateway.ts`                                     | Seul point de réservation et d'émargement (#1064)                             |
| `app/services/ai_token_quota_service.ts`                            | `reserveTokens`, `hasRemainingTokens`, `recordUsage`, `purgeBefore`           |
| `app/models/ai_token_usage.ts`                                      | Modèle Lucid                                                                  |
| `database/migrations/1793000000000_create_ai_token_usages_table.ts` | Schema + contrainte unique                                                    |
| `app/events/ai_token_threshold_crossed.ts`                          | Event dispatché à 80% et 100%                                                 |
| `app/listeners/send_ai_token_quota_notification.ts`                 | Charge les admins + enqueue les emails                                        |
| `app/services/email_queue_service.ts` → `sendAiTokenQuotaWarning()` | Email avec dedup — rendu dans `app/services/email/billing_email_templates.ts` |
| `resources/views/emails/ai_token_quota_warning.edge`                | Template FR+EN                                                                |
| `app/jobs/reset_ai_token_usage.ts`                                  | Purge mensuelle au-delà de 12 mois d'historique                               |
| `start/scheduler.ts`                                                | Cron `0 1 1 * *` Europe/Paris                                                 |
| `app/exceptions/quota_errors.ts`                                    | `QuotaFeature` inclut `'ai_tokens'`                                           |
| `app/services/ai_analysis_service.ts`                               | Points d'application fleet + boat                                             |
| `app/jobs/run_ai_chat.ts`                                           | Point d'application chat + gestion QuotaExceededError                         |
| `app/controllers/settings_controller.ts`                            | `billing()` expose `quotaUsage.aiTokens`                                      |
| `inertia/components/settings/tabs/SettingsBillingTab.vue`           | Jauge frontend                                                                |
| `tests/functional/quota/ai_token_quota.spec.ts`                     | Tests Japa                                                                    |
