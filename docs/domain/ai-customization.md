# Domaine — Personnalisation IA (Enterprise)

> Fonctionnalité réservée au plan **Enterprise**. Permet aux admins d'injecter un contexte métier personnalisé (prompt système) et de choisir le modèle Mistral utilisé par leur organisation.

---

## 1. Vue fonctionnelle

### Ce que ça fait

Un admin Enterprise peut configurer deux paramètres dans **Paramètres › Personnalisation IA** (`/settings/ai`) :

| Paramètre          | Description                                     | Contrainte               |
| ------------------ | ----------------------------------------------- | ------------------------ |
| **Prompt système** | Contexte métier préfixé à chaque requête IA     | max 2 000 car., nullable |
| **Modèle IA**      | Modèle Mistral utilisé à la place du défaut env | enum, nullable           |

Ces paramètres sont appliqués automatiquement sur **tous les échanges IA de l'organisation** : analyse de flotte, suggestions bateau, et chat (via queue).

### Qui peut y accéder

- **Plan Enterprise** uniquement — toute tentative d'accès depuis un plan inférieur redirige vers `/settings/billing` **avec un flash explicite** (`flash.settings.aiCustomizationRequiresPlan`), posé par `SettingsController.guardPlanFeature()`
- **Admins de l'organisation** uniquement — `OrganizationPolicy.configureAI()` + `before()` Bouncer

### Ce que voit un utilisateur Pro

L'onglet « Personnalisation IA » n'apparaît pas dans le nav settings. L'accès direct à `/settings/ai` redirige vers la page facturation, avec un flash qui explique la nuance.

Cette nuance compte (#456) : sur le plan Pro, `canUseAI` est `true` — l'IA et le copilote **sont** inclus, seule la personnalisation du prompt ne l'est pas. La carte plan de `/settings/billing` affiche donc deux lignes distinctes, « IA / Copilote » (cochée en Pro) et « Personnalisation IA (prompt métier) » (décochée), rendues par `SettingsBillingFeatureList.vue`. Les fusionner en une seule ligne cochée laissait croire que `/settings/ai` était ouvert.

`guardPlanFeature(org, flag, flashKey, ctx)` est générique (typée sur `BooleanQuotaKey`) et sert aussi à `/settings/branding` (`canWhiteLabel`).

---

## 2. Architecture

### 2.1 Flux de sauvegarde

```
Admin Enterprise
     │  PUT /settings/ai
     │  { aiSystemPrompt: "...", aiModelOverride: "mistral-large-latest" }
     ▼
SettingsController.updateAiSettings()
     │  1. PLAN_LIMITS[org.plan].canCustomizeAI  → redirect /settings/billing si false
     │  2. bouncer.authorize('configureAI')       → 403 si non-admin
     │  3. updateAiSettingsValidator              → validation + normalize "" → null
     │  4. org.aiSystemPrompt = ...
     │     org.aiModelOverride = ...
     │     org.save()
     ▼
organizations (DB)
     └─ ai_system_prompt  TEXT    nullable
     └─ ai_model_override VARCHAR nullable
```

### 2.2 Flux d'utilisation (analyse IA)

```
User (Enterprise)
     │  POST /ai/fleet-analysis  (ou /ai/boats/:id/suggestions)
     ▼
AiController.fleetAnalysis()
     │  await user.load('organization')
     │  quotaService.assertCanUseAI(org)
     ▼
AiAnalysisService.generateFleetAnalysis(
     userId,
     data,
     locale,                ← toAppLocale(i18n.locale), #460
     org.aiSystemPrompt,    ← null si non configuré
     org.aiModelOverride    ← null si non configuré
)
     │
     │  systemPrompt  = buildSystemPrompt(locale)
     │  systemContent = orgSystemPrompt
     │    ? `${orgSystemPrompt}\n\n${systemPrompt}`
     │    : systemPrompt
     ▼
AiGateway.run(org, 'fleet_analysis', messages, { model: orgModelOverride })
     │  1. qui paie    : clé Mistral de l'app (BYOK réservé au copilote, cf. §2.3)
     │  2. quota       : réservation sur le quota mensuel de tokens
     │  3. modèle      : orgModelOverride s'il appartient au fournisseur, sinon défaut (env AI_MODEL)
     │  4. délai       : AI_FEATURE_TIMEOUT_MS['fleet_analysis']
     ▼
MistralProvider.chat(request)  →  Mistral API
     │
     ▼  usage émargé, réservation rendue
```

**Résolution du modèle** : un `aiModelOverride` étranger au fournisseur de l'appel (ex. `claude-sonnet-5` alors que l'appel part chez Mistral) est **ignoré** — `AiGateway` retombe sur le défaut du fournisseur. C'est ce qui permet à une org de configurer un modèle Claude pour son assistant (BYOK multi-fournisseurs) sans casser les analyses/suggestions qui restent sur la clé Mistral de l'app.

### 2.3 Passerelle IA (`AiGateway`, #1064)

Tout appel à un modèle passe par `app/services/ai/ai_gateway.ts`. Avant elle, chaque feature recopiait « contrôle de quota → `chat` → `recordUsage` » (six fichiers), et `ai_service.ts` mélangeait les quatre fournisseurs dans une classe.

```
app/services/ai/
  ai_gateway.ts            run() / session() / hasCapacity() — clé, quota, délai, usage
  ai_provider_registry.ts  annuaire des adaptateurs (remplacé par un faux en test)
  provider_support.ts      runWithTimeout, sdkClientOptions, dialecte « function calling »
  providers/
    mistral_provider.ts    seul fichier qui importe @mistralai/mistralai — clé d'app ou BYOK
    anthropic_provider.ts  BYOK uniquement
    openai_provider.ts     BYOK uniquement
    google_provider.ts     BYOK uniquement
```

**Contrat d'un fournisseur** — `AiProviderAdapter` (`shared/types/ai.ts`) : `{ name, chat(request): Promise<AiModelReply> }`. La requête arrive entièrement résolue (modèle, clé ou `null`, outils, délai, signal d'annulation) : un adaptateur ne fait que traduire le fil neutre vers son SDK. Il ne connaît ni l'organisation, ni le quota. L'audit A-07 appelait cette interface `AiProvider` ; ce nom désigne déjà l'identifiant du fournisseur (`'mistral' | 'anthropic' | …`), partagé avec le frontend, d'où le suffixe `Adapter`.

**Deux formes d'appel :**

| Méthode                                   | Usage                                                           | Émargement                                     |
| ----------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| `run(payer, feature, messages, options?)` | un appel (analyses, queue)                                      | dès la réponse du modèle                       |
| `session(payer, feature, fn)`             | plusieurs appels sous un seul contrôle (chats, boucle d'outils) | à la sortie de `fn`, qu'elle aboutisse ou lève |
| `hasCapacity(org, feature)`               | filtre des traitements par lots, lecture seule                  | —                                              |

**Qui paie** (`AiPayer`) : une `Organization` (cas courant — quota mensuel, ou clé BYOK), `{ kind: 'public', surface, ip }` pour un visiteur anonyme (budget quotidien global, #762), `{ kind: 'unmetered' }` pour un compte `starter` sur un outil public.

Les payeurs `public` et `unmetered` ne sont admis que sur les deux outils publics (`AI_FEATURE_PAYERS`), sinon `AiPayerNotAllowedError`. Une session est close à sa sortie : `chat` lève ensuite `AiSessionClosedError`.

**Features** : `AI_FEATURES` (`shared/types/ai.ts`) — `fleet_analysis`, `boat_suggestions`, `engine_suggestions`, `engine_diagnosis`, `assistant`, `spare_part_chat`, `public_diagnosis`, `public_part_search`, `queue_chat`. La feature décide du délai (`AI_FEATURE_TIMEOUT_MS`) et de l'ouverture au BYOK (`AI_FEATURES_WITH_BYOK`).

**Ajouter une feature IA** : l'ajouter à `AI_FEATURES` et `AI_FEATURE_TIMEOUT_MS`, puis appeler `aiGateway.run` ou `aiGateway.session`. Rien d'autre : le quota, la clé, le délai et l'usage suivent, et le test de quota par feature la couvre d'office.

#### BYOK : limité au copilote, et pourquoi

La passerelle sait router **n'importe quelle** feature sur la clé de l'organisation ; `AI_FEATURES_WITH_BYOK` (`shared/constants/ai.ts`) ne contient pourtant que `assistant`. C'est un choix produit, pas une contrainte technique :

- **facturation** — les réglages IA disent à l'admin que sa clé sert au copilote (`settings.ai.apiKeys.description`, `settings.ai.activeProvider.description`). L'étendre ferait porter les analyses, les diagnostics et le job quotidien de suggestions sur son compte fournisseur sans qu'il l'ait décidé ;
- **qualité** — les prompts d'analyse, de diagnostic et de recherche de pièces sont calibrés sur Mistral, et leurs sorties JSON sont analysées sans relance corrective (seul le copilote en a une) ;
- **outils publics** — un anonyme ou un `starter` n'a pas de clé d'organisation.

**Usage BYOK hors quota** (#1132) : les tokens d'un appel payé par la clé de l'org sont émargés dans `ai_token_usages.byok_tokens_used`, pas dans `tokens_used`. Le quota de l'app et la notification 80 % / 100 % ne lisent que `tokens_used` : un copilote très utilisé sur la clé de l'org ne prive donc pas l'organisation des analyses, du diagnostic ou des suggestions, qui restent sur la clé de l'app. Le back-office affiche les deux compteurs.

Ouvrir une feature tient en une ligne (l'ajouter à `AI_FEATURES_WITH_BYOK`), plus la mise à jour des deux textes des réglages IA et de l'entrée `settings-ai-byok` de la base de connaissance du copilote. Le test `ai_gateway.spec.ts` vérifie les deux côtés : une feature ouverte part sur la clé de l'org hors quota, une feature fermée reste sur la clé de l'app et le quota s'applique.

**Garde-fous** : `tests/unit/hygiene/ai_gateway_only.spec.ts` relit `app/` et échoue si un fichier hors de `app/services/ai/` importe un SDK de fournisseur, un adaptateur ou l'annuaire, réserve ou émarge des tokens, ou résout une clé BYOK ; il vérifie aussi que chaque feature déclarée a un site d'appel. `tests/integration/services/ai_gateway.spec.ts` exerce la vraie passerelle pour **chaque** feature (quota épuisé → refus avant tout appel ; sous le quota → usage émargé, réservation rendue).

**En test** : `swapFakeAiProvider(script, tokensUsed)` (`tests/support/fakes.ts`) remplace l'annuaire par un faux `AiProviderAdapter`. La passerelle reste la vraie : un test fonctionnel exerce donc le quota, la résolution de clé et l'émargement réels, seul l'appel réseau est simulé. Il remplace `swapAiService`, qui court-circuitait toute la façade.

**Erreurs** : inchangées — `QuotaExceededError('ai_tokens')`, `PublicAiDailyBudgetExhaustedError`, `AiProviderTimeoutError`, `AiProviderKeyMissingError`. Elles ne sont pas encore des `DomainError` (#1061).

**Ordre du prompt système** : le prompt de l'organisation est préfixé **avant** le prompt interne. Cela permet à l'organisation de poser son contexte métier en premier, les instructions de format restant en second.

**Langue du prompt (#460)** : le prompt interne n'est plus une constante française mais le résultat de `buildSystemPrompt(locale)`, et le message utilisateur celui de `buildFleetUserMessage` / `buildBoatUserMessage`. Les deux moitiés basculent ensemble — traduire la seule consigne finale laisserait un contexte entièrement français, que le modèle suit. Le prompt de l'organisation, lui, n'est pas traduit : il est écrit par l'exploitant et reproduit tel quel.

La locale utilisée est celle de la requête (`i18n.locale`, donc profil > cookie > `Accept-Language`), normalisée par `toAppLocale()`. Elle est stockée sur `ai_analyses.locale` et les lectures (`getLatestFleetAnalysis`, `getLatestBoatSuggestions`) filtrent dessus : une analyse générée en français n'est jamais servie à une UI anglaise, le panneau retombe sur son état vide et propose de relancer la génération.

---

### 2.4 Prompts et sorties du modèle (`app/ai/`, #1064)

Les modules de prompts sont des fonctions pures, pas des services : ils vivent dans `app/ai/prompts/` (alias `#ai/*`), un fichier par feature.

```
app/ai/
  llm_output.ts                   extraction du JSON + validation VineJS → AiInvalidResponseError
  prompts/
    suggestions_prompt.ts         analyses flotte/bateau (#460) + parseSuggestionsResponse
    engine_suggestions_prompt.ts  suggestions moteur
    engine_diagnosis_prompt.ts    diagnostic de panne (#516) + parseEngineDiagnosisResponse
    public_diagnosis_prompt.ts    diagnostic public (#602) + parsePublicDiagnosisReply
    spare_part_chat_prompt.ts     recherche de pièces (#634) + parseSparePartChatReply
    assistant_prompt.ts           copilote + parseAssistantReply
app/validators/ai_output.ts       un schéma VineJS par forme de réponse
```

**Lire une réponse de modèle** : `extractLlmJsonObject` / `extractLlmJsonArray` sortent le JSON du texte brut, puis `validateLlmOutput(schéma, données, libellé)` le valide. Toute sortie non conforme lève `AiInvalidResponseError` : rien n'est persisté (invariant #602/#634). Le message nomme le champ et la règle en défaut ; il est journalisé, jamais affiché.

**Briques de schéma** (`llm_output.ts`) — mêmes règles qu'avant, écrites une fois :

| Brique              | Accepte                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| `llmText`           | chaîne non vide après rognage                                                   |
| `llmOptionalText`   | chaîne, `null` ou absent ; une chaîne vide devient `null`                       |
| `llmId`             | entier strictement positif — jamais une chaîne numérique (`number({ strict })`) |
| `llmOptionalAmount` | nombre strictement positif, décimales admises, ou `null`                        |
| `llmIsoDate`        | date/heure que `DateTime.fromISO` accepte (pas `Date.parse`)                    |
| `llmLenientEnum`    | vocabulaire fermé, valeur hors liste ramenée à `null` au lieu d'être fatale     |
| `llmTextList`       | tableau dont au moins une entrée est un texte non vide (les autres ignorées)    |

`compileLlmObject` ramène à `null` les champs optionnels absents, comme le veulent les types du domaine.

**Ce qui reste dans le parseur** : ce qui dépend du contexte et non de la forme — dispatch par `type`, dégradation en `answer` d'une proposition incomplète (copilote), fiche hors motorisation (diagnostic), type de réponse étranger à la phase (pièces). L'appartenance des ids à l'organisation reste au service.

**Suggestions** : seule sortie non fatale. Un JSON illisible donne une liste vide, une entrée non conforme est écartée.

`tests/unit/hygiene/ai_output_schemas.spec.ts` refuse un `JSON.parse` dans `app/ai/prompts/` et un parseur qui ne passe pas par `#ai/llm_output`.

## 3. Fichiers clés

| Fichier                                                                                                                                                | Rôle                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| [`shared/types/plan.ts`](../../shared/types/plan.ts)                                                                                                   | `canCustomizeAI: boolean` dans `PlanQuotas` + `PLAN_LIMITS`                                                                 |
| [`shared/types/ai.ts`](../../shared/types/ai.ts)                                                                                                       | `AI_PROVIDERS`, `AI_MODELS_BY_PROVIDER`, `AI_FEATURES`, `AiProviderAdapter`, `AiPayer`                                      |
| [`shared/constants/ai.ts`](../../shared/constants/ai.ts)                                                                                               | `AI_FEATURE_TIMEOUT_MS`, `AI_FEATURES_WITH_BYOK`                                                                            |
| [`database/migrations/1790000000000_add_ai_settings_to_organizations.ts`](../../database/migrations/1790000000000_add_ai_settings_to_organizations.ts) | Colonnes `ai_system_prompt` + `ai_model_override`                                                                           |
| [`database/schema.ts`](../../database/schema.ts)                                                                                                       | `OrganizationSchema` — colonnes déclarées                                                                                   |
| [`app/models/organization.ts`](../../app/models/organization.ts)                                                                                       | Modèle Lucid (hérite du schema)                                                                                             |
| [`app/validators/user.ts`](../../app/validators/user.ts)                                                                                               | `updateAiSettingsValidator`                                                                                                 |
| [`app/services/ai/ai_gateway.ts`](../../app/services/ai/ai_gateway.ts)                                                                                 | Passerelle unique : clé, quota, délai, usage (#1064)                                                                        |
| [`app/services/ai/providers/`](../../app/services/ai/providers/)                                                                                       | Un adaptateur par fournisseur (Mistral/Anthropic/OpenAI/Google)                                                             |
| [`app/services/organization_ai_key_service.ts`](../../app/services/organization_ai_key_service.ts)                                                     | Clés BYOK par fournisseur + fournisseur actif                                                                               |
| [`app/services/ai_analysis_service.ts`](../../app/services/ai_analysis_service.ts)                                                                     | `generateFleetAnalysis(..., locale, orgSystemPrompt?, orgModelOverride?)`                                                   |
| [`app/ai/prompts/suggestions_prompt.ts`](../../app/ai/prompts/suggestions_prompt.ts)                                                                   | Prompts localisés (#460) : `buildSystemPrompt`, `buildFleetUserMessage`, `buildBoatUserMessage`, `parseSuggestionsResponse` |
| [`app/ai/llm_output.ts`](../../app/ai/llm_output.ts)                                                                                                   | Lecture des sorties de modèle : extraction du JSON, briques de schéma, `validateLlmOutput` (#1064)                          |
| [`app/validators/ai_output.ts`](../../app/validators/ai_output.ts)                                                                                     | Schémas VineJS des réponses de modèle (#1064)                                                                               |
| [`app/controllers/ai_controller.ts`](../../app/controllers/ai_controller.ts)                                                                           | Passe `aiSystemPrompt` + `aiModelOverride` aux calls                                                                        |
| [`app/controllers/settings_controller.ts`](../../app/controllers/settings_controller.ts)                                                               | `ai()` + `updateAiSettings()`                                                                                               |
| [`app/policies/organization_policy.ts`](../../app/policies/organization_policy.ts)                                                                     | `configureAI()` — retourne `false` (admins autorisés via `before()`)                                                        |
| [`start/routes/settings.ts`](../../start/routes/settings.ts)                                                                                           | `GET/PUT /settings/ai`                                                                                                      |
| [`inertia/pages/settings/ai.vue`](../../inertia/pages/settings/ai.vue)                                                                                 | Page Inertia                                                                                                                |
| [`inertia/components/settings/tabs/SettingsAiTab.vue`](../../inertia/components/settings/tabs/SettingsAiTab.vue)                                       | Formulaire (textarea + select modèle)                                                                                       |
| [`inertia/components/settings/SettingsShell.vue`](../../inertia/components/settings/SettingsShell.vue)                                                 | Nav conditionnelle Enterprise                                                                                               |

---

## 4. Base de données

### Table `organizations` — colonnes ajoutées

| Colonne             | Type           | Nullable | Défaut |
| ------------------- | -------------- | -------- | ------ |
| `ai_system_prompt`  | `TEXT`         | oui      | `NULL` |
| `ai_model_override` | `VARCHAR(100)` | oui      | `NULL` |

`NULL` signifie "utiliser le comportement par défaut" dans les deux cas :

- `ai_system_prompt NULL` → seul le `SYSTEM_PROMPT` interne est envoyé
- `ai_model_override NULL` → modèle issu de la variable d'env `AI_MODEL` (défaut : `mistral-small-latest`)

### Rollback

```ts
// down()
table.dropColumn('ai_system_prompt')
table.dropColumn('ai_model_override')
```

---

## 5. Validation

`updateAiSettingsValidator` (`app/validators/user.ts`) :

```ts
{
  aiSystemPrompt: vine.string().maxLength(2000).nullable().transform((v) => v || null),
  aiModelOverride: vine.enum(['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest']).nullable().optional(),
}
```

Points notables :

- **Transform `"" → null`** : une textarea vidée envoie `""`, qui serait stocké tel quel sans ce transform. Le transform garantit que la colonne reste à `NULL` quand le prompt est effacé.
- **`aiModelOverride` absent** : `.optional()` accepte les payloads sans la clé ; le controller normalise `undefined → null` via `?? null`.
- **Enum = union de tous les fournisseurs** : le validator accepte tout modèle de `ALL_AI_MODELS` (`shared/types/ai.ts`) ; l'appartenance au **fournisseur actif** de l'org est vérifiée dans `updateAiSettings` (erreur de champ `validator.settings.aiModelWrongProvider` sinon).

---

## 6. ACL — OrganizationPolicy

```ts
// app/policies/organization_policy.ts

async before(user: User) {
  // Court-circuite pour les admins → autorisé sans appeler la méthode
  if (user.organizationId && (await user.isAdminOf(user.organizationId))) {
    return true
  }
  // Retourne undefined pour les non-admins → méthode appelée
}

configureAI(_user: User): AuthorizerResponse {
  return false  // Non-admins refusés
}
```

**Séquence d'autorisation pour un admin :**

1. `before()` → retourne `true` → Bouncer autorise, `configureAI()` **non appelée**

**Séquence d'autorisation pour un membre :**

1. `before()` → retourne `undefined` → Bouncer appelle `configureAI()`
2. `configureAI()` → retourne `false` → **403**

Ce pattern est identique à `manageMembers()` — c'est la convention ACL du projet.

---

## 7. Fournisseurs et modèles disponibles

Définis dans `shared/types/ai.ts` (source de vérité) — `AI_MODELS_BY_PROVIDER` :

| Fournisseur (`AiProvider`) | Marque (UI) | Modèles                                                                 |
| -------------------------- | ----------- | ----------------------------------------------------------------------- |
| `mistral`                  | Mistral     | `mistral-small-latest`, `mistral-medium-latest`, `mistral-large-latest` |
| `anthropic`                | Claude      | `claude-haiku-4-5`, `claude-sonnet-5`, `claude-opus-5`                  |
| `openai`                   | ChatGPT     | `gpt-5.1`, `gpt-5`, `gpt-5-mini`                                        |
| `google`                   | Gemini      | `gemini-2.5-flash`, `gemini-2.5-pro`                                    |

Le select de la page settings ne propose que les modèles du **fournisseur actif** de l'org (`organizations.ai_provider`, `null` = Mistral). Le modèle par défaut sans override : env `AI_MODEL` pour Mistral (défaut `mistral-small-latest`), `DEFAULT_AI_MODEL_BY_PROVIDER` pour les autres. Les clés i18n des labels sont **sanitizées** (`gpt-5.1` → `settings.ai.models.gpt-5-1` via `aiModelI18nKey` — un point casserait la résolution par chemin).

Les fournisseurs non-Mistral n'existent qu'en **BYOK** : la clé API de l'org (table `organization_ai_keys`, une ligne par couple org/fournisseur, chiffrée) est consommée **uniquement par le copilote FleetAi** — limite voulue et motivée au §2.3 (`AI_FEATURES_WITH_BYOK`), cf. changelog `2026-09-06-0110-byok-multi-fournisseurs-ia.md`.

La clé est chiffrée au repos avec `ENCRYPTION_KEY` (encrypteur `data`, via `DataEncryptionService`), **pas** avec `APP_KEY` — les deux tournent indépendamment, procédure dans `docs/dev/encryption-keys.md` (#786). Une clé indéchiffrable ramène l'org au défaut de l'app (clé Mistral + quota) mais émet `AiKeyUndecryptable`, journalisé en `error` avec `event: "ai_key_undecryptable"`.

---

## 8. Frontend

### Nav conditionnelle

`SettingsShell.vue` lit `page.props.currentPlan` (partagé par `InertiaMiddleware.share()`) et n'affiche l'onglet « Personnalisation IA » que si `PLAN_LIMITS[plan].canCustomizeAI === true`.

```ts
const VALID_PLANS = new Set<string>(['starter', 'pro', 'enterprise'])

const canCustomizeAI = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].canCustomizeAI
})
```

Le type guard évite un accès `PLAN_LIMITS[undefined]` sur les pages guest où `currentPlan` n'est pas défini.

### Formulaire

`SettingsAiTab.vue` — composant `<Form>` Inertia (`PUT /settings/ai`) :

- Textarea : `name="aiSystemPrompt"`, 6 lignes, max 2 000 car.
- Select : `name="aiModelOverride"`, option vide = modèle par défaut

L'URL hardcodée `/settings/ai` est conforme au pattern du reste des formulaires settings (`SettingsOrgTab.vue`, `SettingsMeTab.vue`) — le composant `<Form>` d'Inertia ne supporte pas les routes nommées.

### i18n

Clés dans `resources/lang/{fr,en}/settings.json` sous le namespace `settings.ai` :

| Clé                                    | Usage                           |
| -------------------------------------- | ------------------------------- |
| `settings.ai.title`                    | Titre de la section             |
| `settings.ai.description`              | Description sous le titre       |
| `settings.ai.systemPromptLabel`        | Label textarea                  |
| `settings.ai.systemPromptPlaceholder`  | Placeholder textarea            |
| `settings.ai.systemPromptHint`         | Hint "max 2 000 car."           |
| `settings.ai.modelOverrideLabel`       | Label select                    |
| `settings.ai.modelOverridePlaceholder` | Option vide (modèle par défaut) |
| `settings.ai.models.*`                 | Labels des 3 modèles            |
| `settings.ai.save`                     | Bouton de soumission            |
| `settings.sections.ai`                 | Label onglet dans le nav        |

Flash : `flash.settings.aiSettingsUpdated` (FR + EN).

---

## 9. Variables d'environnement

| Variable          | Rôle                                 | Défaut                 |
| ----------------- | ------------------------------------ | ---------------------- |
| `MISTRAL_API_KEY` | Clé API Mistral (obligatoire)        | —                      |
| `AI_MODEL`        | Modèle utilisé si aucun override org | `mistral-small-latest` |

L'override de l'organisation prend la priorité sur `AI_MODEL` mais ne remplace pas `MISTRAL_API_KEY` (toujours le compte de la plateforme) — sauf pour le copilote quand l'org a un fournisseur actif BYOK (`organizations.ai_provider` + `organization_ai_keys`).

---

## 10. Extension future

### Fine-tuning Mistral

La colonne `ai_model_override` accepte n'importe quel identifiant de modèle (varchar 100). Un modèle fine-tuné Mistral peut être référencé directement via cet identifiant sans modifier le code — il suffit de l'ajouter à `AI_MODELS_BY_PROVIDER.mistral` dans `shared/types/ai.ts` : le validateur (`ALL_AI_MODELS`) et la résolution de modèle de `AiGateway` suivent automatiquement.

Procédure Mistral fine-tuning :

1. Préparer un dataset JSONL au format `{ messages: [{role, content}] }`
2. Uploader via `mistral.files.upload()`
3. Créer un job : `mistral.fineTuning.jobs.create({ model, trainingFiles })`
4. Récupérer l'ID du modèle fine-tuné et l'ajouter à `AI_MODEL_OVERRIDES`

### Prompt par fonctionnalité

Actuellement, un seul prompt s'applique à toutes les analyses. Une évolution possible : prompt distinct par type d'analyse (`fleet_analysis`, `boat_suggestions`, `chat`) stocké dans une table `organization_ai_settings` dédiée.
