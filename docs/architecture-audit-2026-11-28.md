# Audit d'architecture — FleetAi — 2026-11-28

Audit transversal par revue de code statique, complété par des mesures (tailles,
comptages) et par un test de reproduction lancé sur PostgreSQL pour le seul bug
de correction trouvé. Repo : https://github.com/MaloLebrin/boat-management

**Périmètre** : backend AdonisJS, frontend Vue/Inertia, données et performances,
infra, CI et tests. **Hors périmètre** : le domaine instruments / Signal K /
« Boîte FleetAi » (encore en spike).

**Calibrage** : un développeur seul. Chaque piste est chiffrée en effort (S < ½
journée, M ≈ 1–2 jours, L > 2 jours) et privilégie les **cliquets** (une règle
qui empêche la dette de grossir) sur les grands chantiers.

Chaque constat a été vérifié dans le code avant d'être retenu. Les pistes
écartées sont listées en fin de document avec la raison, comme les sujets déjà
tranchés par une issue fermée.

**17 issues ouvertes : #1058 → #1074** (A-01 → A-17, dans l'ordre).

---

## Ce qui est déjà solide

La base est saine. L'audit cherchait des faiblesses structurelles et en a trouvé
moins que prévu pour une application de cette taille (≈ 190 services, 124
controllers, 103 modèles, 597 composants, 107 pages) :

- **Données** : chaque clé étrangère est indexée, et un test le garantit
  (`tests/integration/db/fk_indexes.spec.ts`). Il existe des index dédiés au
  tableau de bord. La liste des bateaux est paginée, avec colonnes explicites
  et badges en lot.
- **Tests** : 2 557 tests fonctionnels répartis en shards générés
  automatiquement (`scripts/ci_test_shards.mjs`), avec un test d'hygiène qui
  vérifie la couverture des shards. Des fakes existent pour Cloudinary, l'IA et
  Stripe, et un compteur de requêtes anti-N+1 (`tests/utils/query_counter.ts`).
  La restauration de sauvegarde est testée en CI.
- **Conventions tenues** : aucun `response.json` sur une route Inertia, aucune
  exception hors `app/exceptions/`, aucun import circulaire entre services,
  `@inject` sur 122 controllers sur 124. Aucune ancre interne brute, aucun
  appel de date interdit.
- **Multi-tenancy** : filet cross-org exhaustif livré par #855, et
  `OrgScopedPolicy` en fail-closed. Aucune fuite trouvée pendant l'audit.
- **Frontend** : pages chargées à la demande côté client, Leaflet importé
  dynamiquement, fiche bateau en props `defer`. Le design system est
  réellement adopté : 628 `<BaseButton>` contre 132 `<button>` bruts.
- **Webhooks Stripe** : idempotence par `ON CONFLICT` puis traitement dans la
  même transaction (`stripe_webhook_service.ts:55`). C'est le modèle à suivre
  pour la file de jobs (A-03).

---

## Tableau récapitulatif

| ID            | Priorité | Axe                         | Titre                                                                                                | Effort | Issue |
| ------------- | -------- | --------------------------- | ---------------------------------------------------------------------------------------------------- | ------ | ----- |
| [A-01](#a-01) | 🔴 P0    | Perf                        | Le dictionnaire i18n (≥ 320 Ko) repart à chaque réponse Inertia, partial reloads compris             | M      | #1058 |
| [A-02](#a-02) | 🔴 P1    | Bug                         | Un bateau en corbeille reste dans « À traiter » et « Sorties en cours » du tableau de bord           | S      | #1059 |
| [A-03](#a-03) | 🟠 P1    | Fiabilité                   | Écritures multiples sans transaction et effets externes dans une transaction                         | M      | #1060 |
| [A-04](#a-04) | 🟠 P1    | Vélocité                    | Erreurs métier traduites en HTTP à la main : 280 `catch` dans les controllers                        | L      | #1061 |
| [A-05](#a-05) | 🟠 P1    | Vélocité                    | Aucun contrat de types entre transformers et pages Inertia                                           | L      | #1062 |
| [A-06](#a-06) | 🟠 P1    | Perf / vélocité             | `BoatsController.show` : 34 dépendances, catalogues relus en série sans cache                        | M      | #1063 |
| [A-07](#a-07) | 🟠 P1    | Vélocité                    | Passerelle IA : 4 fournisseurs dans une classe, quota/usage recopiés sur 6 sites                     | L      | #1064 |
| [A-08](#a-08) | 🟡 P2    | Vélocité                    | La règle `max-lines` n'est qu'un avertissement : 15 `.vue` au-delà, rien ne bloque                   | S → M  | #1065 |
| [A-09](#a-09) | 🟡 P2    | Vélocité                    | Controllers fourre-tout : `boat_equipment` (758 l.) et `settings` (614 l., ORM direct)               | M      | #1066 |
| [A-10](#a-10) | 🟡 P2    | Vélocité                    | Services géants : `email_queue_service` (1 163 l.) et `marketing_content_service` (1 939 l.)         | M      | #1067 |
| [A-11](#a-11) | 🟡 P2    | Fiabilité                   | Jobs batch « toutes les organisations » en un seul job                                               | M      | #1068 |
| [A-12](#a-12) | 🟡 P2    | Perf                        | Listes non bornées sur des tables qui grossissent avec l'âge du bateau                               | M      | #1069 |
| [A-13](#a-13) | 🟡 P2    | Tests                       | Services à risque sans test direct, réseau sortant ouvert en test                                    | M      | #1070 |
| [A-14](#a-14) | 🔵 P3    | CI                          | Pas de `concurrency` ni de `timeout-minutes`, Vitest non shardé, image Docker testée après merge     | S      | #1071 |
| [A-15](#a-15) | 🔵 P3    | Config                      | `start/env.ts` n'exige ni Stripe ni VAPID en production                                              | S      | #1072 |
| [A-16](#a-16) | 🔵 P3    | Hygiène                     | Petites dérives : `new` hors conteneur, helpers dupliqués, `select('*')`, docs périmées              | S      | #1073 |
| [A-17](#a-17) | 🟡 P2    | Fiabilité / confidentialité | État de module partagé en SSR : notifications et conversation assistant d'un utilisateur (plausible) | S      | #1074 |

---

## Feuille de route proposée

1. **Quick wins (≈ 1 semaine)** : A-02 (bug), A-17 (état SSR partagé), A-01 en version minimale (sortir
   `appT` des props `always`), A-08 (cliquet), A-14, A-15. Ces chantiers ont un
   impact immédiat et peu de risque.
2. **Chantiers structurants** : A-04 (erreurs), puis A-05 (contrat de props).
   Ce sont les deux leviers de vélocité les plus forts : ils retirent du code
   répété à chaque nouvelle feature. Viennent ensuite A-06, A-07, A-03.
3. **Au fil de l'eau**, quand on touche le fichier concerné : A-09, A-10, A-11,
   A-12, A-13, A-16.

---

## Constats

### A-01

**Le dictionnaire i18n repart à chaque réponse Inertia, partial reloads compris**
— 🔴 P0, perf, effort M

- **Constat** : `app/middleware/inertia_middleware.ts:199` partage `appT` en
  `ctx.inertia.always(...)`. Le paquet contient 41 namespaces, tous sauf
  `flash`, `marketing`, `validator` et `csv`.
- **Mesure** :

  | Locale | Minifié      | gzip     | brotli  |
  | ------ | ------------ | -------- | ------- |
  | FR     | **≥ 320 Ko** | ≈ 100 Ko | ≈ 83 Ko |
  | EN     | ≥ 294 Ko     | ≈ 92 Ko  | ≈ 76 Ko |

  Mesure faite sur les JSON imbriqués. C'est une borne basse : le middleware
  envoie des clés aplaties (`ns.key`), qui sont plus longues. Caddy compresse
  (`encode zstd gzip`).

- **Pourquoi c'est un problème** :
  - Une prop `always` est renvoyée même sur un partial reload (`only: [...]`).
    Or CLAUDE.md impose ce motif pour toutes les mutations ponctuelles (27
    appels `only:` côté front, dont le panneau Assistant qui recharge après
    chaque message). Chaque coche, glisser-déposer ou message assistant
    retélécharge le dictionnaire entier.
  - En SSR, le dictionnaire est aussi embarqué dans le HTML initial.
  - La plupart des pages n'utilisent pas les trois plus gros namespaces :
    `diagnostic` (41 Ko), `boats` (38 Ko) et `settings` (32 Ko).
- **Même middleware** : environ 15 autres props sont en `always()`, dont 6 à 8
  lectures en base à chaque requête (organisation, plan, modules, branding,
  notifications ×2, permissions, l.180-193). Elles sont relancées elles aussi
  sur chaque partial reload.
- **Piste** :
  1. **Minimum (S)** : passer `appT` en prop partagée simple (non-`always`).
     Elle reste dans les visites complètes et disparaît des partial reloads.
     Vérifier que `useT()` (`inertia/composables/use_t.ts`) conserve la valeur
     déjà chargée : c'est le cas puisque Inertia fusionne les props.
  2. **Complet (M)** : envoyer seulement les namespaces dont la page a besoin
     (table page → namespaces, plus `common`/`nav` toujours), ou servir des JSON
     statiques versionnés par locale et namespace, chargés par `useT()`.
  3. Passer `notifications` et `permissions` en props non-`always`, et
     mémoïser par requête ce qui reste.
- **Critère de réussite** : un partial reload `only: ['x']` ne contient plus
  `appT`, ce que vérifie un test fonctionnel avec les en-têtes
  `X-Inertia-Partial-Data`.

### A-02

**Un bateau en corbeille reste dans « À traiter » et « Sorties en cours »** —
🔴 P1, bug, effort S

- **Constat** : `BoatTrashService.trash()` (`app/services/boat_trash_service.ts:42`)
  pose seulement `deleted_at` et libère la place. Les incidents, documents,
  alertes et sorties du bateau restent intacts, ce qui est voulu puisque la
  restauration doit les retrouver. Mais plusieurs lectures du tableau de bord
  filtrent sur `organizationId` sans exclure le bateau en corbeille :
  - `dashboard_attention_service.ts` : `fetchIncidents` (l.150), `fetchDocuments`
    (l.192), `fetchInstrumentAlerts` (l.291) ;
  - `dashboard_fleet_activity_service.ts:38` : `getActiveTrips`.

  Le hook de corbeille de `Boat` fait revenir le `preload('boat')` à `null`, et
  l'affichage se rabat alors sur `#<id>`. À comparer avec
  `dashboard_service.ts:107`, qui fait bien
  `whereHas('boat', q => q.whereNull('deletedAt'))`.

- **Reproduit** sur PostgreSQL avec un test jetable : un bateau avec un
  incident ouvert et un document expiré est mis en corbeille. Le service
  renvoie toujours 2 lignes :

  ```json
  [
    { "kind": "document", "boatName": "#1", "href": "/boats/1?tab=documents" },
    { "kind": "incident", "boatName": "#1", "href": "/boats/1/incidents/1" }
  ]
  ```

  Les liens pointent vers un bateau invisible, donc une 404. Les compteurs
  (agrégat `boat_documents`, fonctions fenêtre) sont faux eux aussi.

- **Piste** : un helper partagé « bateau vivant » (un `whereHas` ou une jointure
  sur `boats.deleted_at IS NULL`), appliqué aux 4 lectures et à leurs agrégats.
  Le test ci-dessus devient un test de non-régression. Vérifier au passage les
  autres lectures « par organisation » des tables enfants (`grep
"where('organizationId'"` sur les modèles enfants).

### A-03

**Écritures multiples sans transaction, et effets externes dans une
transaction** — 🟠 P1, fiabilité, effort M

- `boat_maintenance_task_service.ts:427` `markDone` :
  - il sauvegarde la tâche (l.474), émet `OwnerBoatChanged` (l.477), puis crée
    l'occurrence suivante d'une tâche récurrente (l.499) ;
  - il n'y a ni transaction ni `forUpdate` ;
  - un double envoi (double-clic, rejeu de la file hors-ligne) peut créer deux
    occurrences suivantes, et l'événement peut partir alors que la deuxième
    écriture échoue.
- `media_service.ts:268` `replaceAvatar` :
  - il supprime l'ancien fichier Cloudinary _dans_ la transaction (l.278),
    avant d'envoyer le nouveau (l.282) ;
  - si l'envoi échoue, la base revient en arrière mais l'image n'existe plus
    chez Cloudinary : la ligne `Media` pointe alors sur un fichier inexistant ;
  - **piste** : envoyer d'abord, valider la transaction, puis supprimer
    l'ancien fichier après le commit.
- `queue_dedup_service.ts:29` `enqueueUnique` :
  - il dispatch le job _dans_ la transaction qui crée la clé, mais sur une
    autre connexion ;
  - un worker rapide peut exécuter `markRunning`/`markCompleted` avant le
    commit : ces mises à jour ne touchent aucune ligne, et la clé reste
    `pending` pour toujours ;
  - **piste** : dispatcher après le commit (`trx.after('commit')`), ou passer
    le `trx` au dispatch si le driver de queue le permet.
- `jobs/send_email.ts:36` : si `mail.send` réussit mais que `markCompleted`
  échoue, le retry renvoie l'e-mail. La fenêtre est étroite, c'est acceptable
  en livraison au moins une fois. On peut simplement ignorer l'exécution quand
  la clé est déjà `completed`.
- **Modèle à suivre** : `stripe_webhook_service.ts:55`.

### A-04

**Erreurs métier traduites en HTTP à la main** — 🟠 P1, vélocité, effort L
(migration progressive)

- **Constat** :
  - 213 classes d'exception étendent `Error` sans statut ni code, et une seule
    définit `handle()` ;
  - les controllers contiennent 280 `catch` et 498 `instanceof` ;
  - exemple : `invoices_controller.ts` a 12 blocs `catch`, et le bloc
    `InvoiceNotFoundError` → flash + redirection y est répété 5 fois
    (l.141, 196, 216, 249, 276) ;
  - `app/exceptions/handler.ts` ne connaît que 9 types.
- **Impact** : chaque nouvelle action recopie son try/catch, et un oubli
  produit une 500 au lieu d'un flash. C'est le premier poste de code répété du
  backend.
- **Piste** :
  - une classe de base `DomainError` avec `kind` (`not_found`, `conflict`,
    `validation`, `forbidden`, `quota`) et une clé i18n `flash.*` ;
  - le handler la traduit une seule fois : redirection en arrière avec flash
    sur les routes Inertia, JSON sur `/api/**` ;
  - migration domaine par domaine, une PR par domaine, en commençant par
    `invoices` ;
  - cliquet : un test d'hygiène qui compte les `catch` dans `app/controllers`
    et refuse toute hausse.

### A-05

**Aucun contrat de types entre transformers et pages Inertia** — 🟠 P1,
vélocité, effort L

- **Constat** :
  - aucune page sur 107 ne type ses props depuis le backend (props inférées
    ou générées) ; 78 pages déclarent leurs props à la main ;
  - `inertia/types/` (9 fichiers, 617 lignes) recopie des formes backend, par
    exemple `boat_show.ts` pour ce que renvoie `boat_transformer.ts` ;
  - trois noms entrent en collision avec `shared/types` : `MaintenanceEventRow`,
    `AiSuggestion` et `BoatOption` ;
  - `inertia/types/boat_form.ts` redéfinit `EngineKind`, `SailType` et
    `RigType`, alors qu'ils existent dans
    `shared/constants/boats/boat_form_options.ts` ;
  - les props partagées sont typées en 16 endroits différents, avec 18 casts
    `page.props as any` / `as Record<…>`, y compris dans `useT`.
- **Impact** : un champ renommé dans un transformer n'est détecté ni par
  `pnpm typecheck` ni par le linter. C'est la classe de régression qui n'apparaît
  qu'en recette.
- **Piste** :
  1. Donner aux transformers un type de retour explicite tiré de
     `shared/types/*`.
  2. Créer un composable `useSharedProps()` typé, une seule fois, et supprimer
     les 18 casts.
  3. Réduire `inertia/types/*` à des ré-exports, puis le supprimer.
  4. Option : props inférées d'Adonis pour les nouvelles pages.

  Migration progressive, en commençant par la fiche bateau.

### A-06

**`BoatsController.show` : un agrégateur de page qui fait tout** — 🟠 P1,
perf et vélocité, effort M

- **Constat** :
  - `app/controllers/boats_controller.ts` fait 637 lignes, avec 34 dépendances
    injectées ; `show()` en occupe à lui seul environ 270 ;
  - les catalogues moteurs, équipements et voilerie (`formProps`) sont
    attendus l'un après l'autre après un premier `Promise.all`, suivis de deux
    autres lots en série ;
  - ces catalogues ne changent qu'au déploiement (seeders) mais sont relus à
    chaque affichage de fiche ;
  - le seul cache de l'application est une `Map` en mémoire dans
    `organization_module_service.ts`.
- **Piste** :
  - un `BoatShowPageService` qui construit les props de la page, et un
    controller qui ne fait plus qu'autoriser et rendre ;
  - un seul `Promise.all` ;
  - les catalogues en `inertia.optional()` (ils ne servent qu'aux formulaires)
    et/ou en cache en mémoire du process (TTL, invalidé au démarrage).
  - Même traitement ensuite pour `home_controller.ts` `index()` (17 services).

### A-07

**Passerelle IA** — 🟠 P1, vélocité et préparation de la suite, effort L

- **Constat** :
  - `app/services/ai_service.ts` (594 lignes) est le seul fichier qui importe
    `@mistralai/mistralai`, ce qui est bien ;
  - mais il contient aussi les branches Anthropic, OpenAI et Google, avec
    leurs convertisseurs de messages, sans interface d'adaptateur ;
  - la séquence « contrôle de quota → `chat` → `recordUsage` » est recopiée
    dans 6 fichiers : `ai_analysis_service` (3 fois),
    `assistant_chat_service`, `spare_part_chat_service`,
    `public_diagnosis_service`, `public_part_search_service` et le job
    `run_ai_chat` ;
  - le contrôle de quota se fait tantôt dans les controllers (`ai_controller`,
    `assistant_controller`, `spare_part_chat_controller`), tantôt dans les
    services, parfois aux deux étages (`ai_proactive_suggestion_service.ts:91`
    puis `ai_analysis_service`) ;
  - les clés BYOK ne sont branchées que sur l'assistant ;
  - les sorties LLM sont analysées par des fonctions de coercition écrites à
    la main (`assistant_prompt_service.ts:204-289`).
- **Impact** : ajouter une feature IA, c'est recopier trois appels sans en
  oublier un. Changer de fournisseur ou brancher BYOK partout, c'est toucher
  ces sites un par un.
- **Piste** :
  - une interface `AiProvider` avec un adaptateur par fournisseur ;
  - un `AiGateway.run(org, feature, messages)` qui prend en charge la
    résolution de clé (BYOK), le quota, le timeout et l'enregistrement de
    l'usage ;
  - des sorties validées par un schéma VineJS ;
  - les modules `*_prompt_service.ts` (fonctions, pas services) rangés dans
    `app/ai/prompts/`.

### A-08

**La règle de taille ne bloque rien** — 🟡 P2, vélocité, effort S (règle) puis M
(découpages)

- **Constat** : `eslint.config.js:25` déclare `max-lines` en `warn`, et
  `pnpm lint` (`eslint .`) n'a pas d'option `--max-warnings`. CLAUDE.md
  présente la règle comme bloquante (« enforced »), mais en pratique :
  - 15 fichiers `.vue` dépassent 250 lignes brutes et 26 autres sont entre 220
    et 250 ;
  - les composables n'ont aucune limite. `use_offline_queue.ts` fait 714 lignes
    et est importé par 21 fichiers ; il mélange IndexedDB, rejeu, résolution
    des dépendances et conflits ;
  - `BoatShowTabContent.vue` déclare 40 props et lie 78 props ou événements.
    C'est un point de passage obligé de toute la fiche bateau.
- **Piste** :
  1. Passer la règle en `error`, avec une liste d'exceptions figée (cliquet) :
     on peut retirer un fichier de la liste, pas en ajouter.
  2. Fixer une limite de lignes pour `inertia/composables/**`.
  3. Découper `use_offline_queue` en modules sans Vue (store, rejeu,
     dépendances) sous une façade fine.
  4. Remplacer les props qui transitent par `BoatShowTabContent` par un
     `provide`/`inject` de contexte par groupe d'onglets.

### A-09

**Controllers fourre-tout** — 🟡 P2, vélocité, effort M

- `boat_equipment_controller.ts` (758 lignes) contient 18 actions qui couvrent
  le CRUD moteurs, voiles et gréement. **Piste** : un controller par ressource.
- `settings_controller.ts` (614 lignes, 21 actions) appelle l'ORM directement
  (`user.save()`, `org.save()`, `user.load('organization')`), à l'encontre de
  la règle « controllers fins ». **Piste** : déplacer ces écritures dans
  `AccountService` / `OrganizationService`.
- `Model.query()` apparaît encore dans 6 controllers, dont 5 fois dans
  `csv_import_controller.ts` (`PendingImportModel`) : à déplacer dans un
  service.

### A-10

**Services géants** — 🟡 P2, vélocité, effort M

- `email_queue_service.ts` (1 163 lignes) contient 32 méthodes `sendX` et une
  trentaine de types `params` en ligne, hors de `shared/types`. **Piste** : un
  module de gabarits par domaine (facturation, réservations, rappels,
  équipe…), avec une façade commune pour la mise en file.
- `marketing_content_service.ts` (1 939 lignes) est du contenu statique écrit
  en TypeScript. **Piste** : le déplacer en données (JSON ou namespace
  `marketing`), pour que le service redevienne un simple lecteur.

### A-11

**Jobs batch « toutes les organisations » en un seul job** — 🟡 P2,
fiabilité, effort M

- **Constat** : `scan_fleet_notifications`, `generate_ai_suggestions` et
  `generate_mooring_contract_invoices` traitent toutes les organisations dans
  un seul job, avec `maxRetries` de 1 à 2. Un retry rejoue tout le lot, et
  l'idempotence ne repose que sur les fenêtres de déduplication.
  `generate_ai_suggestions.ts:10` note lui-même qu'un retry consomme à nouveau
  des tokens.
- **Piste** : un job qui ne fait que distribuer (un dispatch par organisation,
  avec une clé de déduplication `job:org:jour`), et un job unitaire par
  organisation. Un échec n'affecte alors qu'une seule organisation.

### A-12

**Listes non bornées sur des tables qui grossissent** — 🟡 P2, perf, effort M

- `boat_reservation_service.ts:81` `listForOrg` (page des réservations de
  l'organisation) charge toutes les réservations jamais créées.
- Historiques par bateau sans limite : `navigation_log_service.ts:62` (avec
  préchargement de l'équipage), `boat_maintenance_service.ts:81` (avec les
  pièces), `boat_fuel_log_service.ts:13`, incidents et inspections. Ils sont
  `defer` sur la fiche, mais leur taille croît avec l'âge du bateau.
- **Piste** : une fenêtre de dates par défaut (saison en cours, plus un bouton
  « plus ancien ») ou une pagination, en commençant par les réservations. Un
  test avec `query_counter` sur la page.

### A-13

**Services à risque sans test direct, réseau ouvert en test** — 🟡 P2, tests,
effort M — complète #860 (seuils de couverture)

- **Constat** : 56 services ne sont importés par aucun test. Les tests HTTP en
  couvrent une partie indirectement, mais les plus risqués méritent des tests
  directs :
  - `online_payment_service` (387 lignes, Stripe) et
    `reservation_payment_service` ;
  - `credit_note_service` (comptabilité) ;
  - `user_session_service` (381 lignes, sécurité) ;
  - `assistant_actions_service` (647 lignes, écritures déclenchées par l'IA).
- Rien ne bloque les appels réseau sortants dans `tests/bootstrap.ts`. Un test
  qui oublie `swapAiService` appelle réellement Mistral avec la clé `test`, et
  le spec cross-org exclut déjà les routes IA pour cette raison.
- **Piste** :
  - bloquer les connexions sortantes dans le bootstrap Japa (par exemple un
    `MockAgent` undici avec `disableNetConnect`, en autorisant localhost) ;
  - des tests unitaires ciblés sur les 5 services cités.

### A-14

**CI : garde-fous de base** — 🔵 P3, CI, effort S

- **Constat** :
  - `ci.yml` n'a ni `concurrency`/`cancel-in-progress` ni `timeout-minutes` ;
    une poussée successive laisse tourner l'ancien pipeline jusqu'au bout ;
  - Vitest (420 fichiers) tourne dans un seul job ;
  - environ 11 jobs refont chacun `pnpm install` (le store est mis en cache,
    pas `node_modules`) ;
  - `docker.yml` ne se déclenche qu'après un CI vert sur `main` : un
    Dockerfile cassé ne se voit qu'après le merge.
- **Piste** :
  - `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }` ;
  - un `timeout-minutes` par job ;
  - `vitest --shard=i/n` sur 2 à 3 jobs ;
  - un job « build Docker uniquement » (sans push) sur les PR qui touchent
    `Dockerfile`, `pnpm-lock.yaml` ou `docker/**`.
- _L'automatisation du déploiement (#850) a été écartée : elle n'est pas
  reprise ici._

### A-15

**Validation d'environnement trop permissive en production** — 🔵 P3, config,
effort S

- **Constat** : `start/env.ts` déclare toutes les clés Stripe (secret, secrets
  de webhook, l.69-87) et VAPID (l.93-95) en `optional()`, même en production.
  Une clé manquante ne se voit qu'au premier paiement ou au premier envoi push.
  `QUEUE_DRIVER` accepte `redis` (l.56) sans aucune configuration Redis, et
  `SESSION_DRIVER` accepte `memory` (l.53).
- **Piste** : un contrôle supplémentaire quand `NODE_ENV=production`, qui fait
  échouer le démarrage si un secret Stripe ou VAPID manque, ou si le driver de
  session ou de queue n'est pas utilisable en production. Retirer `redis` de
  l'enum tant qu'il n'est pas branché.

### A-16

**Petites dérives (une seule issue d'hygiène)** — 🔵 P3, effort S

- Instanciation hors conteneur par paramètre par défaut :
  `notification_service.ts:21-22`, `notification_scan_service.ts:97-98`,
  `boat_maintenance_service.ts:65`, `notification_dispatcher_service.ts:102`.
  Résultat : `container.swap` n'atteint pas ces dépendances en test.
- Helpers dupliqués :
  - `roundMoney` dans `shared/helpers/reporting.ts:15` et
    `invoice_lifecycle.ts:79` ;
  - `resolveEngineFamily` dans `engine_family.ts:74` et
    `maintenance_operations.ts:20` ;
  - des `Math.round(x * 100) / 100` à la main dans 3 services.
- `select('*')` dans les services du tableau de bord
  (`dashboard_attention_service.ts:157, 264, 298`,
  `dashboard_fleet_activity_service.ts:45`), à l'encontre de la règle « jamais
  de `SELECT *` ».
- Composants moteur répartis dans 3 dossiers (`components/engine/`,
  `components/engines/`, `components/boats/engine/`). Les dossiers mélangent
  kebab-case et snake_case.
- `inertia/composables/use_notifications.ts:12` lit le cookie `XSRF-TOKEN` et
  pose `X-XSRF-TOKEN` à la main pour l'abonnement Transmit. C'est
  probablement une exception légitime (Transmit n'est pas une visite
  Inertia), mais elle n'est pas documentée dans CLAUDE.md, qui interdit ce
  motif.
- Documentation périmée :
  - `docs/architecture/request-lifecycle.md` (sa liste de middlewares ne correspond plus à `start/kernel.ts`) ;
  - `docs/architecture/overview.md` (parle encore de SQLite) ;
  - CLAUDE.md parle de « bouncer + abilities », alors que
    `app/abilities/main.ts` est vide (seules les policies servent).

### A-17

**État de module partagé en SSR** — 🟡 P2, fiabilité et confidentialité,
effort S — **plausible, non reproduit**

- **Constat** : le SSR est actif sur toutes les pages (`config/inertia.ts:11`),
  et le bundle SSR est un module chargé une seule fois par process, dont l'état
  de module est donc partagé entre toutes les requêtes. Deux composables
  écrivent des données propres à l'utilisateur dans des `ref` de niveau module,
  depuis un `watch(..., { immediate: true })` qui s'exécute aussi pendant le
  rendu serveur :
  - `use_notifications.ts:6-7` et `:50-56` (`storedUnreadCount`,
    `storedRecent` : les 5 dernières notifications) ;
  - `use_assistant_panel.ts:16-23` et `:58-73` (`conversation`, `aiUsage`,
    `starters`).
- **Risque** : si deux rendus SSR s'entrelacent (une frontière asynchrone dans
  l'arbre entre l'écriture et la lecture), la requête A peut rendre l'état
  écrit par la requête B : les notifications ou la conversation IA d'un autre
  utilisateur, dans le HTML initial. Le rendu Vue d'un arbre synchrone ne
  s'entrelace pas en pratique, d'où le classement « plausible ». Mais rien dans
  l'architecture ne garantit cette propriété, et l'état d'un utilisateur reste
  en mémoire du serveur entre deux requêtes.
- **Piste** : ne jamais écrire d'état de module côté serveur. Sur le serveur,
  lire directement `page.props` ; garder le singleton côté client seulement
  (`import.meta.env.SSR`), ou passer par `provide`/`inject` au niveau de
  l'application. Ajouter un test Vitest en environnement SSR
  (`renderToString` de deux utilisateurs à la suite) qui vérifie que le second
  rendu ne contient rien du premier.

---

## Sujets déjà tranchés (pas d'issue)

Ces points sont réels mais ont déjà fait l'objet d'une décision explicite. Ils
sont rappelés ici pour qu'un prochain audit ne les ressorte pas.

| Sujet                                             | Issue | Décision                  |
| ------------------------------------------------- | ----- | ------------------------- |
| Suivi des erreurs, métriques, alertes             | #848  | not planned (2026-09-28)  |
| `/up` ne voit ni workers ni scheduler             | #849  | not planned               |
| Déploiement automatisé, smoke test                | #850  | not planned               |
| Durcissement image/compose (HEALTHCHECK, limites) | #851  | not planned               |
| Filet multi-tenant (test cross-org exhaustif)     | #855  | livré                     |
| Seuils de couverture en CI                        | #860  | ouvert, complété par A-13 |

**Point de vigilance lié** : le scheduler (≈ 23 crons) ne tourne que dans le
conteneur `web` (`adonisrc.ts:96`), et `web` ne peut pas être dupliqué tant que
Transmit n'a pas de transport (`docker-compose.prod.yml`). Ce n'est pas un
problème avec une seule instance. Ça le deviendra le jour où l'on voudra deux
instances web : il faudra alors sortir le scheduler dans son propre process et
brancher Redis, ensemble.

## Pistes écartées après vérification

- **Couleurs Tailwind par défaut dans les composants** : écarté. L'exploration
  automatique comptait 190 occurrences, dont `BaseAlert.vue`, mais elles
  utilisent toutes `sky`, `mint`, `peach`, `amber` ou `violet`, qui sont des
  palettes de marque définies dans `inertia/css/app.css`. Aucune couleur hors
  palette (`red`, `gray`, `slate`, `emerald`…) dans `inertia/`.
- **Fuite multi-tenant** : un scan heuristique a relevé 89 requêtes de service
  sans colonne de scope visible à proximité. Celles qui ont été inspectées sont
  scopées par leur parent (bateau résolu via l'organisation) ou portent sur des
  tables système ou catalogue. Aucune fuite, et #855 couvre ce risque.
- **Deux systèmes d'ACL concurrents** : non. `app/abilities/main.ts` est vide,
  seules les policies Bouncer servent (voir A-16 pour la doc).
- **Bundle front** : pas de problème structurel. Les pages sont chargées à la
  demande et chart.js n'est que dans les chunks des pages qui l'utilisent. Une
  optimisation mineure reste possible : `defineAsyncComponent` pour les
  composants lourds du layout par défaut (`AssistantPanel`,
  `ConflictResolutionModal`). Cela ne justifie pas une issue à part.
- **État global en SSR pour `use_push_notifications` et `use_pwa_install`** :
  leurs `ref` de niveau module ne sont alimentées que derrière
  `typeof window !== 'undefined'`, donc jamais sur le serveur. Les deux autres
  composables du même motif posent un vrai risque : voir A-17.
