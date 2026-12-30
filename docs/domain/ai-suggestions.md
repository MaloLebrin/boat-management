# Suggestions IA — analyses `ai_analyses`, déclenchement proactif

## Les kinds de `ai_analyses`

| `kind`               | Scope                         | Contenu (`response_text`) | Généré par                            |
| -------------------- | ----------------------------- | ------------------------- | ------------------------------------- |
| `fleet_analysis`     | organisation (`boat_id NULL`) | `AiSuggestion[]`          | bouton dashboard                      |
| `boat_suggestions`   | `boat_id`                     | `AiSuggestion[]`          | bouton page bateau **+ job planifié** |
| `engine_suggestions` | `boat_engine_id`              | `AiSuggestion[]`          | bouton page moteur **+ job planifié** |
| `engine_diagnosis`   | `boat_engine_id`              | `EngineDiagnosisResult`   | page diagnostic (#516)                |

Chaque ligne est estampillée `locale` (#460 — un texte généré ne se traduit pas après coup) et, pour les kinds « suggestions » (flotte comprise depuis #1346), `context_hash`.

## `user_id` nullable : lignes personnelles vs lignes d'organisation

- Un refresh **manuel** crée une ligne `user_id = <déclencheur>`.
- Le **job planifié** crée des lignes `user_id NULL` : elles appartiennent à l'organisation.
- Les lectures (`getLatestBoatSuggestions`, `getLatestEngineSuggestions`) matchent `user_id = X OR user_id IS NULL` : tout membre voit les analyses planifiées.
- `getLatestForScope(kind, orgId, scope, locale)` ignore `user_id` : c'est la vue du job pour la cadence — un refresh manuel récent compte autant qu'une génération planifiée et repousse la prochaine régénération.

## Contexte et `context_hash`

`AiSuggestionContextService` est la **source unique** des inputs (`buildBoatInput`, `buildEngineInput`) pour le contrôleur ET le job : les deux chemins produisent le même objet, donc la même empreinte (cf. « Empreinte » ci-dessous), persistée par `AiAnalysisService.generate*`.

L'analyse de flotte a son propre contexte, `AiFleetContextService.buildFleetInput(user)` (#1345) : elle a son `context_hash` (#1346) mais pas de génération planifiée.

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

### Empreinte (#1346)

`app/ai/prompts/context_fingerprint.ts` (`boatContextHash`, `engineContextHash`, `fleetContextHash`) ne condense pas l'input brut mais **ce qui peut changer la réponse du modèle** (sha256, `app/utils/context_hash.ts`) :

- **Champs écrits dans le prompt, et eux seuls.** `boat.id`, `installHours`, la date de fabrication d'une voile, la date de péremption brute (seule l'effective est écrite), les tâches closes ou le stock d'une pièce sans seuil d'alerte n'y entrent pas. ⚠️ **Tout champ ajouté à un prompt builder s'ajoute aussi ici**, sinon le modifier ne déclenche aucune analyse.
- **Heures moteur par tranche de 25 h** (`ENGINE_HOURS_STEP`) : 480 h et 499 h donnent la même empreinte.
- **Palier de chaque échéance** : l'empreinte change quand une échéance se rapproche ou se dépasse, pas chaque jour.

| Palier     | Date                             | Heures moteur |
| ---------- | -------------------------------- | ------------- |
| `overdue`  | dépassée                         | reste ≤ 0 h   |
| `imminent` | dans 14 j ou moins, ou jour même | reste ≤ 10 h  |
| `soon`     | dans 30 j ou moins               | reste ≤ 50 h  |
| `later`    | au-delà                          | au-delà       |

- **Consignes et modèle** : message système complet (`organizations.ai_system_prompt` compris) et `ai_model_override` s'il s'agit d'un modèle Mistral. Modifier le prompt système de l'app change donc toutes les empreintes une fois.

Les seuils `imminent` sont ceux du tableau de bord et de l'ordre des tâches (`IMMINENT_DAYS`, `IMMINENT_HOURS`). Quand le plafond de 15 tâches joue, l'empreinte suit les tâches réellement détaillées et le nombre des autres.

Une échéance donne au plus trois régénérations sur sa vie (bientôt, imminente, dépassée), toujours sous la cadence de 7 jours du job : un palier franchi moins de 7 jours après une analyse attend le run qui suit ce délai.

### Refresh manuel sans changement (#1346)

`AiAnalysisService.refreshFleetAnalysis` / `refreshBoatSuggestions` / `refreshEngineSuggestions` comparent l'empreinte du jour à celle de la **dernière** analyse, dans la langue de l'utilisateur. Identique → l'analyse est réutilisée : **aucun appel au modèle, aucun token, aucune réservation** (donc possible quota épuisé). Une empreinte absente ou une ligne illisible régénère.

- **Bateau, moteur** : la dernière analyse compte quel que soit son auteur. Celle d'un collègue, que les lectures d'écran ne montrent pas, est recopiée au nom de l'utilisateur **avec sa date d'origine**.
- **Flotte** : seule la dernière analyse de l'utilisateur compte — l'input dépend de lui.
- **Retour à l'écran** : flash d'information `flash.ai.unchanged` (ou `flash.ai.unchangedNothingToReport` si l'analyse était vide), avec la date de l'analyse réutilisée.
- **Limite** : il n'y a pas d'âge maximal. Un texte réutilisé garde les délais du jour où il a été écrit (« en retard de 12 j ») ; d'où la date dans le message.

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
  2. une génération par bateau et par moteur, dans la **langue unique de l'organisation** (#1350, ci-dessous) ;
  3. skip si dernière analyse < `MIN_AGE_DAYS` (7 j) ou empreinte inchangée (paliers d'échéance compris, #1346) ;
  4. une analyse vide (« rien à signaler », #1345) est enregistrée et comptée, mais son bateau n'est pas notifié — sauf si un autre de ses scopes a rendu des suggestions ;
  5. `QuotaExceededError` en cours de route → org abandonnée, run poursuivi ; toute autre erreur (dont `AiInvalidResponseError`) → log + scope suivant, sans ligne enregistrée ;
  6. plafond `MAX_GENERATIONS_PER_DAY` (200) **par jour, toutes organisations confondues** : chaque run en déduit les analyses proactives (`userId: null`) déjà créées depuis minuit (Paris).
- Notifications : une `ai.suggestions_ready` par bateau régénéré **avec au moins une suggestion** × admin **qui lit la langue générée** (#1350), `createIfNotRecent` (`metadataKey: 'boatId'`, 6 jours) — cf. `docs/domain/notifications.md`.

### Une seule langue par organisation (#1350)

Jusqu'ici, chaque scope était généré une fois par langue présente parmi les membres : une organisation mixte payait le double, même sans lecteur dans la seconde langue.

- **Règle** (`organizationLocale`) : langue de l'**admin dont l'adhésion est la plus ancienne** ; sans admin, celle du membre le plus ancien. À dates égales, le plus petit `id` d'adhésion. Sans membre, rien n'est généré. Le modèle n'a pas de propriétaire d'organisation (`boat_owner` désigne le propriétaire d'un bateau) ; il n'y a ni colonne ni réglage.
- **Autres langues** : à la demande, par le refresh manuel, qui génère toujours dans la langue de l'utilisateur. Sans analyse dans sa langue, le panneau affiche son état vide, qui invite à cliquer sur « Actualiser ».
- **Notifications** : un admin d'une autre langue n'est pas prévenu, le lien le mènerait à un panneau vide.
- **Analyses existantes** : rien n'est supprimé. Une analyse planifiée dans une autre langue reste lisible, mais le job ne la met plus à jour.
- **Changement de langue de référence** (l'admin change sa langue, quitte l'organisation ou perd son rôle) : les scopes sans analyse récente dans la nouvelle langue sont régénérés au run suivant.

## Affichage

- Page bateau : prop différée `aiSuggestions` (groupe `maintenance`), panneau `BoatOverviewAiPanel`.
- Page moteur : prop différée `aiSuggestions`, panneau `EngineAiSuggestionsPanel` (rail droit de l'onglet Aperçu). Un callback différé ne doit **jamais** résoudre `null` (#478) : la prop est un objet `AiSuggestionsPanelData` `{ analyzed, suggestions }` (`toAiSuggestionsPanel`).
- `analyzed: false` : aucune analyse (ou ligne illisible), le panneau invite à en lancer une. `analyzed: true` avec une liste vide : « Dernière analyse : rien à signaler. », y compris après le job planifié. Le panneau du tableau de bord (`DashboardAiPanel`) reçoit `null` sans analyse et fait la même distinction.

## Clé API

Les suggestions utilisent la clé Mistral de l'app — le BYOK par organisation reste limité au copilote (cf. changelog du 2026-09-05).
