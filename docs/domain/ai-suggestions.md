# Suggestions IA — analyses `ai_analyses`, déclenchement proactif

## Les kinds de `ai_analyses`

| `kind`               | Scope                         | Contenu (`response_text`) | Généré par                            |
| -------------------- | ----------------------------- | ------------------------- | ------------------------------------- |
| `fleet_analysis`     | organisation (`boat_id NULL`) | `AiSuggestion[]`          | bouton dashboard                      |
| `boat_suggestions`   | `boat_id`                     | `AiSuggestion[]`          | bouton page bateau **+ job planifié** |
| `engine_suggestions` | `boat_engine_id`              | `AiSuggestion[]`          | bouton page moteur **+ job planifié** |
| `engine_diagnosis`   | `boat_engine_id`              | `EngineDiagnosisResult`   | page diagnostic (#516)                |

Chaque ligne est estampillée `locale` (#460 — un texte généré ne se traduit pas après coup) et, pour les kinds « suggestions », `context_hash`.

## `user_id` nullable : lignes personnelles vs lignes d'organisation

- Un refresh **manuel** crée une ligne `user_id = <déclencheur>`.
- Le **job planifié** crée des lignes `user_id NULL` : elles appartiennent à l'organisation.
- Les lectures (`getLatestBoatSuggestions`, `getLatestEngineSuggestions`) matchent `user_id = X OR user_id IS NULL` : tout membre voit les analyses planifiées.
- `getLatestForScope(kind, orgId, scope, locale)` ignore `user_id` : c'est la vue du job pour la cadence — un refresh manuel récent compte autant qu'une génération planifiée et repousse la prochaine régénération.

## Contexte et `context_hash`

`AiSuggestionContextService` est la **source unique** des inputs (`buildBoatInput`, `buildEngineInput`) pour le contrôleur ET le job : les deux chemins produisent le même objet, donc la même empreinte `computeContextHash` (sha256 du `JSON.stringify`, `app/utils/context_hash.ts`), persistée par `AiAnalysisService.generate*`.

L'analyse de flotte a son propre contexte, `AiFleetContextService.buildFleetInput(user)` (#1345) : elle n'a ni `context_hash` ni génération planifiée.

Signaux injectés :

- **Flotte** : par bateau, équipements, tâches ouvertes **dont en retard** (date dépassée ou heures moteur atteintes), pièces moteur en stock bas (5 nommées au plus dans le prompt), écarts Division 240 (bloquants, alertes, prochaine échéance) ; en flotte, les maintenances urgentes du tableau de bord et le décompte de conformité (contrôlés, conformes, avec écarts, sans zone d'armement).
- **Bateau** : identité, moteurs (famille, heures, `installHours`, pièces à remplacer, stock bas), voiles, gréement, équipements de sécurité avec expiration effective Division 240 (`resolveEffectiveExpiry`, #582), équipements divers, tâches (titre, échéance datée et en heures moteur, compteur du moteur visé) et 5 derniers événements. Le prompt détaille les `OPEN_TASKS_PROMPT_LIMIT` (15) tâches ouvertes les plus urgentes et décompte le reste.
- **Moteur** : identité/heures, pièces (usure, stock vs seuil, achat), tâches et événements du moteur, intervalles du catalogue d'opérations standard (#581) de sa famille de maintenance (`resolveMaintenanceEngineFamily(kind, fuel)` — distincte du vocabulaire catalogue `engine.family`). Même plafond de tâches que le bateau.

Les prompt builders (`app/ai/prompts/suggestions_prompt.ts`, `engine_suggestions_prompt.ts`) restent purs : les labels du catalogue arrivent déjà localisés dans l'input.

### Date du jour et échéances pré-calculées (#1345)

- La **date du jour** est un **paramètre** des trois builders (`buildFleetUserMessage`, `buildBoatUserMessage`, `buildEngineSuggestionsUserMessage`), lue par `AiAnalysisService` au moment de l'appel — le jour de **Paris** (`parisDay`), pas celui du serveur en UTC. Elle n'entre **jamais** dans l'input : son empreinte changerait chaque jour et le job régénérerait tout.
- Le modèle ne fait plus d'arithmétique : `app/ai/prompts/deadlines.ts` écrit le retard ou la marge à côté de chaque donnée brute — « échéance 2026-06-03 (en retard de 12 j) », « à 500h (reste 20h) », « expire 2026-03-01 (en retard de 106 j) », « 2025-06-15 (il y a 365 j) ». Sans compteur moteur ou avec une date illisible, la donnée brute reste seule.
- **Non calculé** : la prochaine échéance d'une opération du catalogue (#581). Les événements de maintenance ne portent pas de clé d'opération : rien ne relie « Vidange » du catalogue à un événement passé. Les intervalles restent donnés comme repères.
- **Ordre des tâches** (`selectTasksForPrompt`) : en retard, puis imminentes (14 jours ou 10 h, seuils du tableau de bord), puis plus tard, puis sans échéance. L'ordre de la base met les tâches en heures moteur en dernier : une vidange dépassée passerait sous le plafond. Le tri vit dans le builder, pas dans l'input.
- **Échéance franchie** (`hasCrossedDeadline`) : à contexte inchangé, le job régénère quand même si une tâche ouverte datée — ou, pour un bateau, une péremption d'équipement de sécurité — est entrée dans les 30 jours (`DEADLINE_ALERT_DAYS`) ou passée en retard depuis la dernière analyse. Sans cela, un « rien à signaler » aurait tu l'échéance pour toujours. Au plus deux régénérations par échéance (et par locale), et jamais avant 7 jours. Les échéances en heures n'en ont pas besoin : le compteur est dans l'empreinte.

### Consignes du prompt système (#1345)

- **Au plus 5** suggestions, de la plus urgente à la moins urgente — plus de minimum : imposer « 2 à 5 » faisait meubler le modèle.
- Chaque suggestion s'appuie sur une donnée fournie ; pas de conseil générique.
- Les retards et marges sont repris tels quels, sans recalcul.
- Une action **déjà couverte par une tâche ouverte** n'est pas reproposée ; une tâche ouverte ne peut être citée que pour signaler son retard ou sa proximité.
- L'exemple est un **gabarit neutre** (`<action concrète> — <donnée fournie qui la justifie>`) : l'ancien (antifouling, vidange à 490h) se retrouvait dans les réponses.

## Appel du modèle et sortie invalide (#1344)

`AiAnalysisService.#exchangeSuggestions` est le chemin unique des trois kinds « suggestions » :

- **Appel** : température `AI_SUGGESTIONS_TEMPERATURE` (0,2) et sortie JSON (`jsonOutput`, le JSON mode de Mistral).
- **Contrat** : le prompt demande `{"suggestions":[{"text":"…"}]}`. `parseSuggestionsResponse` lit cet objet, tolère un tableau nu, écarte les entrées non conformes ou au texte vide. `response_text` stocke toujours le tableau de `{text}`.
- **Liste vide valide (#1345)** : `{"suggestions":[]}` signifie « rien à signaler ». Le parseur rend `[]`, **sans relance** ; l'analyse est **enregistrée** (`response_text = []`, `context_hash` posé). À ne pas confondre avec une sortie illisible : un tableau nu vide `[]`, ou des entrées toutes non conformes, restent une sortie ratée.
- **Relance** : une sortie ratée est relancée **une fois**, dans la même session de passerelle (une réservation de quota, tokens des deux appels émargés). La relance demande de ne corriger que le format et **ne rappelle pas** la liste vide : elle servirait d'échappatoire.
- **Échec** : `AiInvalidResponseError`, **aucune ligne enregistrée**. Le refresh manuel affiche `flash.ai.analysisError` ; le job journalise l'erreur, ne compte ni ne notifie le scope, et le retente au run suivant.

| Sortie du modèle        | Ligne `ai_analyses` | Refresh manuel                                                                                    | Job planifié                                                    |
| ----------------------- | ------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| au moins une suggestion | oui                 | panneau rechargé                                                                                  | compté, notification                                            |
| `{"suggestions":[]}`    | oui, liste vide     | le panneau affiche « rien à signaler » ; bateau/moteur : flash `flash.ai.nothingToReport` en plus | compté (`generated`, `generatedEmpty`), **pas** de notification |
| illisible, deux fois    | non                 | flash `flash.ai.analysisError`                                                                    | journalisé, retenté au run suivant                              |

Un scope dont le modèle échoue durablement est donc retenté chaque jour (deux appels), dans la limite du quota de tokens de l'organisation.

## Job planifié `GenerateAiSuggestions`

- Cron `0 5 * * *` Europe/Paris (`start/scheduler.ts`), queue `ai`. Le job ne fait que **distribuer** (#1068) : un `GenerateAiSuggestionsForOrg` par organisation éligible (hors démo, `canUseAI`, quota de tokens restant), clé de dédup `generate_ai_suggestions:org:<id>:<jour>` (`OrganizationJobFanOutService`). Un second lancement le même jour ne remet en file que les organisations en échec.
- `GenerateAiSuggestionsForOrg` : queue `ai_batch`, servie par `worker-ai-batch` en **concurrence 1** — les organisations passent une à une, Mistral n'est pas sollicité en parallèle et la queue `ai` reste libre pour l'assistant. `maxRetries: 1` : un retry ne rejoue que son organisation, et les scopes déjà régénérés sont sautés (analyse < 7 j). Une organisation en échec n'affecte pas les autres ; sa clé passe `failed` avec la cause.
- `AiProactiveSuggestionService.run(organizationId?)` (une seule org depuis le job unitaire) :
  1. skip org démo (`DEMO_ORG_SLUG`), `!canUseAI`, quota mensuel de tokens épuisé ;
  2. une génération par (bateau|moteur) × **locale distincte des membres** ;
  3. skip si dernière analyse < `MIN_AGE_DAYS` (7 j) ou `context_hash` inchangé sans échéance franchie depuis ;
  4. une analyse vide (« rien à signaler », #1345) est enregistrée et comptée, mais son bateau n'est pas notifié — sauf si un autre de ses scopes a rendu des suggestions ;
  5. `QuotaExceededError` en cours de route → org abandonnée, run poursuivi ; toute autre erreur (dont `AiInvalidResponseError`) → log + scope suivant, sans ligne enregistrée ;
  6. plafond `MAX_GENERATIONS_PER_DAY` (200) **par jour, toutes organisations confondues** : chaque run en déduit les analyses proactives (`userId: null`) déjà créées depuis minuit (Paris).
- Notifications : une `ai.suggestions_ready` par bateau régénéré **avec au moins une suggestion** × admin, locale de l'admin, `createIfNotRecent` (`metadataKey: 'boatId'`, 6 jours) — cf. `docs/domain/notifications.md`.

## Affichage

- Page bateau : prop différée `aiSuggestions` (groupe `maintenance`), panneau `BoatOverviewAiPanel`.
- Page moteur : prop différée `aiSuggestions`, panneau `EngineAiSuggestionsPanel` (rail droit de l'onglet Aperçu). Un callback différé ne doit **jamais** résoudre `null` (#478) : la prop est un objet `AiSuggestionsPanelData` `{ analyzed, suggestions }` (`toAiSuggestionsPanel`).
- `analyzed: false` : aucune analyse (ou ligne illisible), le panneau invite à en lancer une. `analyzed: true` avec une liste vide : « Dernière analyse : rien à signaler. », y compris après le job planifié. Le panneau du tableau de bord (`DashboardAiPanel`) reçoit `null` sans analyse et fait la même distinction.

## Clé API

Les suggestions utilisent la clé Mistral de l'app — le BYOK par organisation reste limité au copilote (cf. changelog du 2026-09-05).
