# Tests

## Suites

| Suite            | Répertoire          | Commande            | Isolation DB                             |
| ---------------- | ------------------- | ------------------- | ---------------------------------------- |
| `unit`           | `tests/unit`        | `pnpm test`         | aucune (pas de DB)                       |
| `integration`    | `tests/integration` | `pnpm test`         | `testUtils.db().withGlobalTransaction()` |
| `functional`     | `tests/functional`  | `pnpm test`         | `truncateDb()` (`tests/utils/db.ts`)     |
| `browser`        | `tests/browser`     | `pnpm test:e2e`     | `truncateDb()`                           |
| Inertia (Vitest) | `tests/inertia`     | `pnpm test:inertia` | —                                        |

`pnpm test` lance `unit`, `integration` et `functional`. **La suite `browser` n'en fait pas
partie** : elle demande Chromium (`pnpm exec playwright install chromium`) et se lance à part
avec `pnpm test:e2e`. En CI elle tourne en shards parallèles, agrégés par le job `test-e2e`.

La base de test est le service `postgres_test` du `docker-compose.yml` (profil `test`, port
hôte `5432`) : `pnpm test:db:up` avant, `pnpm test:db:down` après. Voir `docs/dev/setup.md`.

### Fuseau des tests (#1356)

Les suites Japa tournent à l'heure de Paris, comme la production : `bin/test.ts` importe
`start/time_zone.ts` en premier. La CI garde `TZ: UTC` exprès, pour vérifier que cette variable
n'a pas d'effet. Conséquences pour un test :

- un `DateTime` lu en base ou construit sans fuseau s'écrit avec le décalage de Paris :
  comparer à une valeur littérale de Paris, ou passer par `.toUTC()` ;
- pour prouver qu'un code convertit lui-même un instant, le construire dans un autre fuseau
  (`DateTime.fromISO('…Z', { setZone: true })`), sinon le fuseau du process fait le travail.

Vitest (`tests/inertia`) ne passe pas par `bin/test.ts` : il joue le navigateur, dont le fuseau
est quelconque. Un test qui en dépend pose `process.env.TZ` et le rétablit.

### Une base jetable, en mémoire (#1116)

`postgres_test` garde ses données dans un **tmpfs de 2 Gio monté sur `/var/lib/postgresql`**,
et tourne avec la durabilité coupée (`fsync=off`, `synchronous_commit=off`,
`full_page_writes=off`, `wal_level=minimal`, `max_wal_size=128MB`, `checkpoint_timeout=30s`).
Rien n'y a à survivre à un crash.

- **Le point de montage est le parent, pas `data/`.** Depuis Postgres 18, l'image range ses
  données dans `/var/lib/postgresql/18/docker` (`PGDATA`) et déclare le volume
  `/var/lib/postgresql`. L'ancien tmpfs sur `/var/lib/postgresql/data` restait vide : les
  données partaient dans un volume anonyme, sur le disque de la VM Docker, partagé avec les
  images et les volumes des autres projets. La suite complète y échouait par centaines sur
  `No space left on device`, puis en cascade (les `TRUNCATE` de `truncateDb()` échouaient, les
  données passaient d'un test à l'autre). Si l'image change encore de `PGDATA`, vérifier avec
  `docker exec 3d-website-postgres-test df -h /var/lib/postgresql` que la ligne dit `tmpfs`.
- **Pourquoi couper le WAL.** Chaque `TRUNCATE` recrée les fichiers de ses tables : la suite
  complète produisait ~750 Mo de WAL avec les réglages par défaut. Avec `wal_level=minimal`
  et un `max_wal_size` bas, `pg_wal` reste sous 200 Mo.
- **Mémoire de la VM Docker.** Le tmpfs ne consomme que ce qu'il contient (quelques centaines
  de Mo en fin de suite), mais il est plafonné à 2 Gio : prévoir **au moins 4 Gio** pour la VM
  Docker (Docker Desktop → Settings → Resources), la base de dev et les autres conteneurs
  tournant à côté.
- **CI.** Les services Postgres des workflows n'ont pas de tmpfs : leurs données vont sur le
  disque du runner (plusieurs dizaines de Go libres) ; les shards backend ne lancent de plus
  qu'une partie des tests. Ils ne sont pas exposés à ce plafond ; un service GitHub Actions ne peut de toute
  façon pas recevoir d'arguments `postgres -c …`.

### Pourquoi `truncateDb()` et pas une transaction globale

Pour `functional` et `browser`, le serveur HTTP tourne bien dans le même process, mais ses
handlers passent par des **connexions DB distinctes** : une transaction globale ouverte côté
test leur est invisible, et les données créées par le test n'existent pas pour le handler.
D'où le truncate entre chaque test. `tests/bootstrap.ts` porte ce choix dans `configureSuite`.

## Réseau sortant bloqué (#1070)

Aucun test ne sort de la machine. `tests/bootstrap.ts` appelle `installNetworkGuard()`
(`tests/support/network_guard.ts`) avant le premier test, pour les suites `unit`,
`integration`, `functional` et `browser`. Sans lui, un test qui oubliait `swapFakeAiProvider()`
appelait vraiment Mistral avec la clé `test`, et le résultat dépendait du réseau de la CI.

Deux verrous, parce qu'aucun ne suffit seul :

| Verrou                         | Ce qu'il couvre                                                                   | Erreur reçue                                                  |
| ------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `globalThis.fetch`             | SDK Mistral et tout client `fetch`                                                | `OutboundNetworkBlockedError`, immédiatement                  |
| `net.Socket.prototype.connect` | `http`/`https`/`tls` (SDK Stripe, Cloudinary, web-push, SMTP) et l'undici de Node | la socket est détruite avec l'erreur, comme un `ECONNREFUSED` |

L'erreur porte le code `ERR_TEST_OUTBOUND_NETWORK_BLOCKED` et nomme la cible
(`fetch https://api.mistral.ai`, `api.stripe.com:443`) : un SDK l'emballe (`fetch failed`,
`StripeConnectionError`), mais elle reste dans `cause` / `detail`.

**Restent joignables** : `localhost`, `127.0.0.0/8`, `::1`, `*.localhost`, les sockets Unix, et
les hôtes de `DB_HOST` et `REDIS_HOST` (la base de test peut être un service nommé). Rien d'autre,
et il n'y a pas d'échappatoire : un service externe se remplace par un fake de
`tests/support/fakes.ts` (`swapFakeAiProvider`, `swapStripeConnectService`,
`swapCheckoutStripeService`, `swapFakeCloudinary`…). Un nouveau service externe arrive avec son
fake.

**Un test qui avale l'erreur reste visible.** Certains services tolèrent une panne du tiers (une
purge de médias Cloudinary, un e-mail) : le test passe, mais l'appel a quand même été tenté.
Chaque refus est écrit sur stderr au moment où il a lieu, à côté du test fautif, puis récapitulé
en fin de run :

```
[network-guard] connexion refusée : api.cloudinary.com:443
[network-guard] 1 connexion(s) sortante(s) refusée(s) : api.cloudinary.com:443
```

Une ligne `[network-guard]` dans un run est un fake manquant, à ajouter : un run propre n'en
affiche aucune. Pour trouver le test, relancer avec `--reporters=spec` — le refus apparaît
juste après le dernier test terminé, donc **pendant le test suivant**. Le cas typique : une
suppression (bateau, moteur, incident, état des lieux, client) purge les médias chez Cloudinary ;
le groupe pose alors `swapFakeCloudinary()` en `group.each.setup` et `restoreCloudinary()` en
`group.each.teardown`.

`tests/unit/support/network_guard.spec.ts` prouve le blocage par chaque chemin (fetch, `https`,
SDK Stripe, adaptateur Mistral réel) et que la boucle locale reste ouverte. Ses refus sont
voulus : `expectBlockedConnections(true)` les range à part (`expectedBlockedAttempts()`), hors
du rapport.

Le spec cross-org (`tests/functional/security/cross_org_routes.spec.ts`) sonde désormais les
routes IA (message du copilote, démarrage et message du chat pièces) avec un vrai message : le
faux fournisseur doit n'avoir reçu **aucun** appel, et les conversations de la victime restent
intactes.

## Tests directs des services à risque (#1070)

Les tests HTTP couvrent ces services de loin ; leurs règles se testent au plus près, en suite
`integration`, sur une instance tirée du conteneur (`app.container.make(Service)`), avec les
seuls appels externes remplacés :

| Service                     | Spec                                                             | Ce qui y est verrouillé                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `OnlinePaymentService`      | `tests/integration/services/online_payment_service.spec.ts`      | onboarding idempotent, jeton de paiement stable, reste dû net des avoirs, webhook rejoué sans effet, facture d'une autre organisation ignorée |
| `ReservationPaymentService` | `tests/integration/services/reservation_payment_service.spec.ts` | acompte/solde/remboursement en centimes, transitions de caution refusées, réservation d'une autre organisation                                |
| `CreditNoteService`         | `tests/integration/services/credit_note_service.spec.ts`         | somme des avoirs bornée par le total, solde à `credited`, pièces non avoirables                                                               |
| `UserSessionService`        | `tests/integration/services/user_session_service.spec.ts`        | révocation (et remember-me) d'une session, « partout sauf ici », contrôle `revoked`/`foreign`, alerte nouvel appareil                         |
| `AssistantActionsService`   | `tests/integration/services/assistant_actions_service.spec.ts`   | kinds permis par rôle et plan, ids hors roster refusés, plan revérifié à l'exécution, entité disparue                                         |

`UserSessionService` reçoit une doublure de requête et de session (un objet avec `header`,
`ip`, `encryptedCookie`, `get`, `put`) : c'est tout ce qu'il lit du `HttpContext`.

## CI — shards générés depuis l'arborescence

Le job `test-backend` tourne en shards parallèles, chacun avec son propre conteneur Postgres
éphémère. Un job d'agrégation `test-backend` (`needs` sur la matrice et sur les shards) reste
l'unique check requis pour la protection de branche.

La matrice **n'est pas écrite à la main** : le job `test-backend-matrix` exécute
`scripts/ci_test_shards.mjs`, qui balaie `tests/functional/` et répartit les specs. Avant
(#687), les filtres `--files` étaient une allowlist de répertoires — créer
`tests/functional/reservations/` produisait des tests qui passaient en local et ne tournaient
jamais en CI, sans qu'aucun job n'échoue.

```bash
node scripts/ci_test_shards.mjs --explain     # la répartition, lisible
node scripts/ci_test_shards.mjs               # le JSON consommé par la CI
node scripts/ci_test_shards.mjs --shards=6    # simuler un autre découpage
```

**Répartition au fichier près, pas au répertoire.** `tests/functional/boats/` pèse à lui seul
~40 % des tests fonctionnels : tant qu'il était l'unité indivisible d'un shard, il fixait le
chemin critique quel que soit le nombre de shards. Le packing se fait donc fichier par
fichier, pondéré par le nombre de `test(...)` de chaque fichier, par LPT.

**Si la CI devient trop longue** : augmenter `FUNCTIONAL_SHARD_COUNT` dans
`scripts/ci_test_shards.mjs`. Rien d'autre à toucher — la matrice, les noms de jobs et les
filtres suivent. Le plancher reste l'installation des dépendances et le démarrage de Postgres
par shard (~1 min), donc au-delà d'une poignée de shards le gain se tasse.

**La suite navigateur suit le même générateur (#1268).** `node scripts/ci_test_shards.mjs --e2e`
répartit `tests/browser/` en `E2E_SHARD_COUNT` shards (`test-e2e-matrix` → `test-e2e-shards`) ; le
job d'agrégation `test-e2e` garde le nom du check. Un spec dont le nombre de tests ne dit pas la
durée déclare son poids par une ligne `// shard-weight: 40`.

`tests/unit/hygiene/ci_shards.spec.ts` garde l'invariant : il rejoue l'algorithme de filtrage
de Japa sur les filtres émis et échoue en **nommant** tout spec qui ne serait couvert par
aucun shard (ou par plusieurs).

### Sémantique de `--files`

Japa (`FilesManager#grep`) retient un fichier si son chemin absolu `endsWith()` le filtre, ou
si chaque segment du filtre, lu depuis la fin, est un **suffixe** du segment correspondant du
chemin privé de son `.spec.ts`. Deux conséquences :

- un chemin relatif complet (`tests/functional/boats/engines.spec.ts`) désigne exactement un
  fichier — c'est ce qu'émet le générateur ;
- un filtre par segment déborde : `boats/engines` matche aussi `boats/boat_engines`, et
  `dossier/*` ne couvre qu'**un seul niveau** (pas de glob récursif `**`).

## CI — Vitest shardé, annulation et délais (#1071)

**Vitest en 3 shards.** Le job `test-frontend-shards` lance `pnpm test:inertia --shard=i/3`
sur une matrice `[1, 2, 3]` ; Vitest répartit lui-même les fichiers de `tests/inertia/`
(≈ 140 fichiers par shard). Comme pour le backend, un job d'agrégation `test-frontend`
(`needs` sur la matrice, `if: always()`) garde le nom du check d'avant : c'est lui qu'une
protection de branche doit exiger, pas un shard. Pour changer le découpage, modifier la
matrice **et** le `n` de `--shard` dans `.github/workflows/ci.yml`. En local :

```bash
pnpm test:inertia --shard=1/3   # rejouer un shard précis
```

**Couverture et shards.** Un shard ne voit qu'un tiers des fichiers : un seuil de couverture
posé shard par shard serait faux. Pour une couverture globale, chaque shard sort un rapport `blob`
(`vitest run --shard=i/3 --coverage --reporter=blob`, téléversé en artefact) et un job unique
les fusionne (`vitest --merge-reports --coverage`) avant d'appliquer le seuil.

**Annulation des runs obsolètes.** `ci.yml` déclare
`concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: … }` : une nouvelle poussée
sur une PR annule le pipeline précédent de la même branche. Jamais sur `main` — l'image GHCR
est construite par `docker.yml` sur `workflow_run` d'un CI **vert** de `main`, et un run
annulé n'en produirait aucune. Sur `main`, le groupe porte donc le SHA
(`ci-${{ github.ref == 'refs/heads/main' && github.sha || github.ref }}`) : chaque run a son
propre groupe et tourne en parallèle des autres, comme avant. Un groupe commun avec
`cancel-in-progress: false` **ne suffit pas** : il protège le run en cours, mais GitHub ne
garde qu'un run en attente par groupe et annule le précédent.

Les jobs d'agrégation (`test-backend`, `test-frontend`) portent `if: ${{ !cancelled() }}`
et pas `always()` : un run annulé les saute au lieu de les faire échouer.

**`timeout-minutes` sur chaque job.** Sans lui, un job bloqué (Postgres qui ne répond plus,
navigateur Playwright figé) consomme jusqu'aux 6 h par défaut. Les valeurs valent environ trois
fois la durée observée : 5 min pour les jobs d'agrégation et de matrice, 10 pour `lint` et
`typecheck`, 15 pour `build`, `backup-restore` et les shards Vitest, 20 pour les shards backend,
25 pour `test-e2e`, 30 pour les builds Docker. Un nouveau job en déclare un aussi.

## Couverture et seuils plancher (#860)

La couverture est mesurée **à chaque CI**, et un recul la fait échouer.

| Côté     | Outil                          | Où vivent les seuils                                 | En local                     |
| -------- | ------------------------------ | ---------------------------------------------------- | ---------------------------- |
| Backend  | c8 (`.c8rc.json`)              | `THRESHOLDS` de `scripts/check_backend_coverage.mjs` | `pnpm test:coverage`         |
| Frontend | Vitest (`@vitest/coverage-v8`) | `coverage.thresholds` de `vitest.config.ts`          | `pnpm test:inertia:coverage` |

Chaque côté a un seuil **global** et un seuil par **dossier critique** : `app/services` et
`app/policies` côté backend, `inertia/composables` côté frontend. Les quatre métriques
(`lines`, `statements`, `functions`, `branches`) sont vérifiées.

**Backend, en CI.** Les shards tournent avec `NODE_V8_COVERAGE` : Node écrit sa couverture V8
brute à la sortie du process, sans coût de rapport par shard. Chaque shard publie ce dump en
artefact (`backend-coverage-<shard>`, 1 jour) ; le job `coverage-backend` les fusionne, lance
`c8 report` puis `scripts/check_backend_coverage.mjs`. `c8 check-coverage` ne connaît qu'un
seuil global : le script lit `coverage/backend/coverage-summary.json` et applique aussi les
seuils par dossier. Un dossier de la liste qui ne contient plus **aucun** fichier mesuré
(renommage) est une erreur, pas un 100 % vert. Le check requis `test-backend` attend
`coverage-backend`.

**Frontend, en CI.** Chaque shard `test-frontend-shards` lance
`pnpm test:inertia --shard=i/3 --reporter=blob --coverage` et publie son rapport `blob`
(`vitest-blob-<i>`, 1 jour), qui embarque sa couverture. Sous `--shard`, `vitest.config.ts`
**coupe les seuils** : un shard ne voit qu'un tiers des tests (~35 % de lignes) et échouerait
toujours. Le job d'agrégation `test-frontend` vérifie les shards, puis fusionne
(`pnpm vitest --merge-reports --coverage`) : la couverture reconstruite est identique à celle
d'un run non shardé (vérifié : 70,21 % de lignes dans les deux cas), et c'est là que les seuils
s'appliquent. En local, pour rejouer la fusion :

```bash
for i in 1 2 3; do pnpm test:inertia --shard=$i/3 --reporter=blob --coverage; done
pnpm vitest --merge-reports --coverage
```

**Ce que mesure le chiffre backend.** C'est la couverture V8 de `app/**` et `shared/**`
(`all: true` : un fichier jamais chargé compte à 0 %) par les suites `unit`, `integration` et
`functional`. Les tests HTTP traversent presque tout le code : un service à 93 % peut n'avoir
**aucun** test qui le nomme. Le seuil empêche le recul, il ne remplace pas les tests directs des
calculs sensibles (devis, tarifs, états des lieux).

**Lancer la couverture sur une partie des tests.** Les seuils portent sur la suite entière :
`pnpm test:inertia:coverage tests/inertia/foo.spec.ts` échoue forcément sous les seuils
globaux. Pour lire la couverture d'un sous-ensemble, neutraliser les seuils le temps du run :
`pnpm vitest run --coverage --coverage.thresholds.lines=0 --coverage.thresholds.statements=0
--coverage.thresholds.functions=0 --coverage.thresholds.branches=0 tests/inertia/foo.spec.ts`
(les seuils par dossier s'appliquent encore : lire le rapport, ignorer l'échec). Côté backend,
`pnpm exec c8 node ace test unit --files=…` produit le rapport sans lancer le contrôle des
seuils, que seul `pnpm test:coverage` enchaîne.

**Arrondi.** `check_backend_coverage.mjs` arrondit par défaut au centième (93,03 % là où c8
affiche 93,04 %) : une valeur juste sous un seuil ne passe jamais à l'arrondi près.

**Rapports.** Le résumé de chaque job affiche le tableau mesuré/seuil ; le rapport HTML est
publié en artefact (`coverage-backend-html`, `coverage-frontend-html`, 14 jours).

### Règle du plancher

Les seuils ont été posés le 2026-12-08 **juste sous** la couverture mesurée sur `main` après
#1070 (marge de 1 à 2 points). Côté backend, la référence est la mesure du job
`coverage-backend` (shards fusionnés, Node 24), pas un run local : les fonctions y comptent
environ 1 point de moins (90,2 % contre 91,1 % en local non shardé). Relever un seuil backend
se fait donc d'après le résumé de ce job. Le tableau ne montre que les lignes ; les quatre métriques et leurs seuils sont dans
les deux fichiers de configuration.

| Périmètre             | Lignes mesurées | Seuil lignes |
| --------------------- | --------------: | -----------: |
| Backend global        |          93,3 % |         92 % |
| `app/services`        |          93,0 % |         92 % |
| `app/policies`        |           100 % |         98 % |
| Frontend global       |          70,2 % |         69 % |
| `inertia/composables` |          89,7 % |         88 % |

- **On monte, on ne baisse pas.** Une PR qui fait monter la couverture remonte le seuil d'autant
  (toujours sous la valeur mesurée). Un seuil qu'on ne monte jamais ne protège que le jour où il
  a été posé.
- **Une PR qui fait échouer un seuil ajoute des tests**, elle ne baisse pas le seuil. Supprimer du
  code mort testé fait mécaniquement baisser la couverture : c'est le seul cas où l'on discute
  d'une baisse, motivée dans la PR.
- Ajouter un dossier critique : une entrée dans `THRESHOLDS` (backend) ou une clé glob dans
  `coverage.thresholds` (frontend), à sa valeur mesurée moins une marge.

## Tester l'ACL : deux niveaux, et pourquoi (#690)

Une policy se teste à **deux** endroits, et confondre les deux donne des tests qui passent sans
rien prouver.

### Niveau 1 — les méthodes de policy, en suite `unit`

Une policy ne touche jamais la base : `OrgScopedPolicy.can()` ne lit que `user.organizationId`
puis appelle `user.hasPermission()`, et tous les modèles y sont importés en `import type` (donc
effacés à la compilation). Un faux utilisateur littéral suffit —
`policyUser()` / `userWithCapabilities()` de `tests/support/policy_user.ts`, adossés au vrai
`ROLE_PERMISSIONS` plutôt qu'à des capabilities recopiées.

La matrice commune (capability exigée, refus sans elle, isolation entre organisations, compte
sans organisation) est générée par `testPolicyMatrix()` (`tests/support/policy_matrix.ts`) :
chaque spec **déclare** ses actions. Les particularités — argument optionnel, règle métier,
scope via une relation — restent écrites en clair dans leur spec, pas dans la matrice.

### Niveau 2 — le hook `before()`, en suite `integration`

**`before()` n'est jamais exécuté quand on instancie une policy à la main.** Seul le
`PolicyAuthorizer` de Bouncer l'appelle, et un retour booléen y court-circuite entièrement la
méthode de policy :

```js
hookResponse = await policyInstance.before(this.#user, action, ...args)
if (typeof hookResponse === "boolean" || …) return …   // la méthode n'est jamais atteinte
```

Conséquence : un `assert.isFalse(await new XPolicy().edit(admin, ressourceÉtrangère))` teste un
chemin d'appel qui n'existe pas en production. Il vérifie `sameOrg`, pas l'autorisation réelle.

Ce qu'un admin obtient vraiment se teste donc à travers un vrai `Bouncer` —
`tests/integration/permissions/policy_before_hook.spec.ts` :

```ts
const bouncer = new Bouncer(() => user, abilities, policies)
assert.isFalse(await bouncer.with(PortPolicy).allows('edit', portDUneAutreOrg))
```

Suite `integration` et non `unit` : `isAdminOf` fait une requête SQL.

### La garde

`tests/unit/hygiene/policies_covered.spec.ts` vérifie que toute policy a son spec et que toute
action publique y est nommée. Comme la garde des shards, elle **relit le disque** au lieu
d'importer une liste depuis le code testé : une garde qui partage sa source avec sa cible hérite
de ses angles morts.

### Les middlewares

`makeCtx()` (`tests/support/http_context.ts`) fournit un faux `HttpContext` qui **enregistre** ce
qu'on lui fait — flashes, redirections, appels d'authentification — au lieu de l'exécuter. Les
assertions portent sur ces journaux, ce qui rend visible aussi bien ce qui a été fait que ce qui
ne l'a pas été (`assert.equal(nextCalled, 0)`).

Ses journaux sont des **références vivantes**, jamais des accesseurs : un spec les déstructure
(`const { ctx, redirects } = makeCtx()`), ce qui figerait la valeur d'un getter au moment de la
déstructuration — le tableau resterait vide quoi que fasse le middleware, et le test passerait au
vert pour de mauvaises raisons.

## Tester les refus de validation (#688)

### `assertHasValidationError()` ne fonctionne pas — ne pas la chercher

`@adonisjs/session/plugins/api_client` expose bien la macro, mais elle lit le flash **`errors`** :

```js
ApiResponse.macro('assertHasValidationError', function (field) {
  this.assert.property(this.flashMessage('errors'), field) // → undefined
})
```

AdonisJS v7 range les erreurs de validation dans **`inputErrorsBag`**, et c'est ce sac que le
middleware Inertia relit pour construire la prop `errors` des pages. Passer par
`tests/support/validation.ts`, c'est donc asserter exactement ce que le formulaire Vue recevra.

### Deux familles d'échec, à ne pas confondre

| Nature               | Levée par                                  | Flash            | Rendu         | Assertion                     |
| -------------------- | ------------------------------------------ | ---------------- | ------------- | ----------------------------- |
| Contrainte de schéma | VineJS, avant le contrôleur                | `inputErrorsBag` | sous le champ | `assertFieldErrors`           |
| Règle métier         | le service (`ReservationValidationError`…) | `error`          | toast         | `assertBusinessRuleRejection` |

Une règle qui migre d'une couche à l'autre change donc de rendu pour l'utilisateur. Un test qui
confond les deux ne le verrait pas.

### Le patron : un témoin, puis une mutation par cas

```ts
const VALID = { name: 'Sea Breeze' }

test('the reference payload passes the validator and creates the boat', async ({
  client,
  assert,
}) => {
  assertNoFieldErrors(assert, await post(client))
  assert.lengthOf(await Boat.all(), 1)
})

test('rejects a navigationCategory outside A-D', async ({ client, assert }) => {
  assertFieldErrors(assert, await post(client, { navigationCategory: 'E' }), ['navigationCategory'])
})
```

Le témoin est ce qui rend les autres cas probants : il prouve que `VALID` franchit le validateur,
donc que tout refus qui suit vient de la seule mutation. Et `assertFieldErrors` exige l'**égalité
stricte** du jeu de champs fautifs — sans quoi un payload cassé ailleurs passerait pour la preuve
d'une contrainte jamais atteinte.

### Le piège des gardes en amont

Une route d'écriture traverse `auth`, la garde de plan ou de module, la policy et le quota **avant**
le validateur. Un utilisateur mal choisi produit alors une 302 sans la moindre erreur de champ, et
un test qui n'asserterait que le statut passerait au vert sans avoir jamais atteint le schéma.
C'est arrivé en écrivant `ports_validation.spec.ts` : `createEnterprisePlanUser()` n'a pas de
membership, donc pas la capability `ports.create` — il fallait `createEnterpriseAdminUser()`. Les
deux assertions ci-dessus le détectent ; un `assertStatus(302)` seul, non.

## Épingler une page Inertia (#689)

### Lire les props ne prouve pas quelle page a répondu

`@japa/api-client` délègue à superagent, qui suit **cinq redirections par défaut**. Un GET protégé
qui redirige vers `/login` est donc suivi, les en-têtes `x-inertia` sont rejoués sur la destination,
et le test reçoit un **200 Inertia parfaitement valide pour `auth/login`** :

```ts
// Sans loginAs() : 302 → /login, suivi, puis 200.
const response = await client.get('/settings/org').withInertia()
response.assertStatus(200) // ✅ passe
response.inertiaProps // ✅ des props, mais celles de la page de login
response.assertInertiaComponent('settings/org') // ❌ seule assertion qui le voit
```

C'est pour ça qu'une page se teste par son **composant**, pas seulement par ses props.

### La fabrique : `assertPageContract`

```ts
import { assertPageContract } from '#tests/support/inertia_page'

const response = await client.get('/boats').loginAs(user).withInertia()
assertPageContract(assert, response, 'boats/index')
```

Elle exige un 200, épingle le composant, puis **lit le `defineProps` de `inertia/pages/boats/index.vue`
sur le disque** et vérifie que le serveur envoie bien chaque prop requise. Le contrat vient donc de
la page elle-même : renommer `boats` en `items` côté contrôleur casse le test sans qu'on ait touché
au spec. Le nom de page est typé `keyof InertiaPages` — une faute de frappe ne compile pas.

Deux options, chacune à justifier à l'appel :

- `{ derive: false }` — n'épingle que le composant. Réservé aux pages marketing, seules à déclarer
  leurs props via un type nommé ; leurs props sont déjà figées, plus strictement, par les snapshots
  de `props_snapshot.spec.ts`.
- `{ ignore: [...] }` — pour une prop que le contrôleur omet légitimement.

Les props **différées** (`inertia.defer`, #463) sont lues dans `body().deferredProps` et jamais
exigées : elles sont absentes de la réponse initiale par construction.

### `assertInertiaPropsContains` ne prouve pas la présence d'une clé

Elle s'appuie sur `containSubset` de chai, dont la comparaison finale est
`actualValue === expectedValue`. Donc `{ maProp: undefined }` passe **même quand la clé est
absente**, et `assertInertiaPropsContains({})` est une tautologie. Sur un tableau, c'est un
`every`/`some` non ordonné et non exhaustif : `{ engines: [{ id: 3 }] }` passe contre
`[{id:9},{id:3},{id:7}]`. Elle reste bonne pour asserter une **valeur** ; pour une présence, utiliser
`assertPageContract` ou `Object.prototype.hasOwnProperty`.

### La garde

`tests/unit/hygiene/inertia_pages_covered.spec.ts` croise les `inertia.render('…')` de `app/` et les
`renderInertia('…')` de `start/` avec les pages épinglées dans `tests/`, et échoue en listant les
orphelines. Elle échoue aussi sur un rendu ou un épinglage **non littéral** : un nom construit à
l'exécution échappe au scan statique et la rendrait muette. C'est pourquoi un nom de page s'écrit en
toutes lettres au point d'appel, sans passer par une variable ni par un helper intermédiaire.

Trois pages sont exemptées, chacune avec son motif dans le code : les deux pages d'erreur ne sont
rendues qu'en production (`renderStatusPages`), et `home` est une branche morte.

## Tester un job et un listener (#699)

### Le piège : tester le service, croire tester le cron

Les sept crons de `start/scheduler.ts` **délèguent** tous à un service, et les services sont bien
couverts. Mais un spec qui instancie le service à la main —
`new NotificationScanService(new NotificationService())` — ne passe jamais par le job. Un
`execute()` vidé de son corps passerait alors toute la suite, et personne ne recevrait plus rien.

Un job se teste donc **par le conteneur**, comme la production l'exécute :

```ts
const job = await app.container.make(PurgeAuditLogs)
await job.execute()
```

Les jobs vivent dans `tests/integration/jobs/`, les listeners dans `tests/integration/listeners/` :
pas de serveur HTTP à démarrer, et la transaction globale de la suite suffit.

### Le piège de la suite `integration` : une transaction pour tout le fichier

`withGlobalTransaction()` est posé par `configureSuite`, donc **une** transaction enveloppe la suite
entière — pas un test. Les lignes insérées par un test restent visibles des suivants. Un test qui
réutilise une clé unique posée par son voisin mesure alors autre chose que ce qu'il croit (vécu sur
`queue_dedup.spec.ts` : le second `enqueueUnique` échouait sur la contrainte, et le tableau
d'appels observé restait vide). Donner à chaque test ses propres clés.

### Un listener se juge à son effet observable

Un événement est émis puis oublié : rien, côté appelant, ne constate qu'un listener a travaillé. On
asserte donc la trace — une `Notification` en base, un e-mail mis en file, un job dispatché — et
**pour qui** :

```ts
const listener = await app.container.make(OnOrganizationMemberJoined)
await listener.handle(new OrganizationMemberJoined(membership, org))

assert.sameMembers(
  notified.map((n) => n.userId),
  admins.map((a) => a.id)
)
```

Quand l'effet est une mise en file plutôt qu'une ligne, échanger le service par le conteneur
(`app.container.swap(EmailQueueService, …)`) et observer les appels ; ne pas oublier
`app.container.restore(…)` en `teardown`.

### La garde

`tests/unit/hygiene/scheduled_jobs_covered.spec.ts` vérifie que tout job est nommé par un spec, que
tout cron l'est aussi, et que l'ordre des deux crons IA est respecté. Une exemption est tolérable sur
un job à la demande, **jamais sur un cron** : personne ne constate l'absence de résultat d'une tâche
planifiée.

## Tester un téléchargement et son en-tête (#692)

### L'assertion utile porte sur l'en-tête, pas sur l'octet

`@japa/api-client` **n'expose pas le corps binaire** d'une réponse. Un test de téléchargement se juge
donc sur trois choses : le statut, `Content-Type`, et `Content-Disposition`. Le corps sert au mieux à
distinguer un vrai document d'une réponse vide, via `Content-Length` — et encore : le fake Cloudinary
renvoie 13 octets, donc un seuil de taille n'a de sens que sur un PDF réellement généré
(`crew_role_pdf.spec.ts`), pas sur un média servi par le fake.

Le `Content-Type` d'un média stocké vient de `media.format`
(`contentTypeForMediaFormat`), pas du fake : `downloadAsBuffer` ne renvoie qu'un
tampon (#784). Pour le prouver, passer un tampon HTML alors que `format` vaut
`pdf` (ou `jpg`) et affirmer le type de l'allowlist — un format hors table
(`html`) doit sortir en `application/octet-stream`.

### Le nom de fichier vient de l'utilisateur

Tout endpoint qui écrit `attachment; filename="${…}"` à partir d'une donnée stockée expose un
_header splitting_. `contentDisposition()` (`shared/helpers/content_disposition.ts`) est le seul
point qui a le droit de construire cet en-tête : il remplace les caractères de contrôle, le
guillemet et l'antislash par `_` dans `filename`, et transmet le nom complet percent-encodé dans
`filename*`.

Son test unitaire ne suffit pas : il prouve que le helper est correct, pas que la route l'appelle.
Le cas à écrire côté HTTP est un média dont le `originalFilename` contient `\r\n`, un guillemet et
des accents — et l'assertion est que l'en-tête ne contient **ni CR ni LF** et qu'aucun en-tête
parasite n'apparaît dans la réponse.

⚠️ À savoir avant d'écrire la mutation de contrôle : **Node refuse lui-même un en-tête contenant un
CRLF** (`ERR_INVALID_CHAR`). Remplacer le helper par une interpolation brute ne produit donc pas une
réponse corrompue mais une requête qui meurt — et, dans une suite Japa, une exécution qui **se
bloque** au lieu d'échouer. Pour une mutation à l'échec lisible, altérer plutôt l'argument passé au
helper (retirer l'extension, par exemple).

### Observer le service externe, pas seulement le statut

Un `assertStatus(200)` ne dit pas **quel** média a été servi : un scoping cassé renvoie 200 sur le
document d'autrui. `swapFakeCloudinary()` (`tests/support/fakes.ts`) enregistre les `publicId`
téléchargés et supprimés — c'est là que se prouvent l'IDOR fermé (`downloaded` vide) et la
suppression effective (`deletedPublicIds`).

### Le piège du plan sans membership

`createStarterPlanUser()` ne crée **pas** de membership. Sur une route gardée par une policy _puis_
par le plan, un tel utilisateur est refusé par la policy — le test passe au vert sans jamais
atteindre la garde de plan qu'il prétend vérifier. Utiliser `createStarterAdminUser()`. Même famille
de piège que « le piège des gardes en amont » plus haut (#688).

## Écrire un test qui ne se confirme pas lui-même (#693)

### Assertion littérale plutôt que formule rejouée

Un test qui calcule sa valeur attendue avec **la même expression que le code** ne teste que sa propre
arithmétique. `markDone` calcule la prochaine échéance par `doneAt.plus({ months: n })` ; un test qui
assert `doneAt.plus({ months: 12 })` reste vrai quelle que soit la valeur réelle de `doneAt`. Écrire
la date en clair (`'2027-02-10'`) coûte une ligne et donne un échec qui **nomme** la date lue et la
date voulue.

Le contre-exemple utile : ce test-là attrapait bien un changement de base de calcul
(`dueAt` au lieu de `doneAt`), parce que les deux dates diffèrent dans sa fixture. Mais il ne le doit
qu'à sa fixture, pas à son assertion.

### Vérifier le seuil, pas le milieu

Un test d'échéance « dans 3 jours → bientôt dû » reste vert si le seuil passe de 30 à 60 jours. Les
cas qui valent d'être écrits sont **les deux côtés de la borne** : J+30 et J+31, 50 heures et 51.
Vérifié par mutation — décaler `soonDateThreshold` d'un jour ne doit faire tomber **qu'un** test,
celui de la borne.

### Se placer dans le bon état amont

`TaskGroupingService` ne reçoit que `plannedTasks`. Deux tâches à J+3 et J+5, même bateau et même
sujet, sont donc dans `soon` et ne forment **aucun groupe** : un test de regroupement écrit avec ces
dates passe au vert en ne prouvant rien. Même famille que « le piège des gardes en amont » (#688) :
avant d'asserter un mécanisme, s'assurer que la donnée l'atteint.

Le contrôle qui le prouve : faire passer `tasks` au lieu de `plannedTasks` au grouper. Si **aucun**
test ne tombe, c'est que les tests de regroupement ne regardent rien.

### Une redirection identique des deux côtés ne sépare rien

`/settings/import/preview` redirige vers `/settings/import` en cas de succès **comme** d'erreur
d'en-têtes. Asserter la seule `location` ne distingue donc pas les deux — deux tests du dépôt
validaient ainsi un « CSV valide » qui était en réalité rejeté, faute d'être écrit avec le bon
séparateur. Ce qui sépare les deux cas, c'est l'effet : ici, la présence de `pendingImport` en
session (`response.session('pendingImport')`).

## Éprouver une garde (#694)

### Une garde prouvée sur des GET d'index ne prouve rien des écritures

Le refus du module Location était testé sur quatre pages d'index. C'est le cas où le refus coûte le
moins : une redirection sur un écran n'écrit rien de toute façon. Les treize routes d'**écriture** du
même sous-groupe n'étaient jamais éprouvées, alors que ce sont elles qui créent des réservations, des
états des lieux et des contrats.

### Le témoin qui sépare « refusé » de « redirigé »

Un test qui assert la seule `location` prouve une redirection. Il ne prouve pas que rien n'a été
écrit : la requête aurait pu écrire, **puis** rediriger. Le témoin tient en trois lignes — photographier
la base avant, après, et comparer :

```ts
const before = await domainState() // compte les six tables du domaine
const response = await face.call(client, user, ctx)
response.assertStatus(302)
assert.deepEqual(await domainState(), before, `« ${face.name} » a écrit malgré le refus`)
```

### Une garde posée sur un groupe se teste sur la table de routage

Les vingt-deux routes du domaine réservations n'ont pas leur garde : elles en **héritent** du groupe.
Une route déclarée d'un cran trop haut serait ouverte à tout le monde, et aucun test du domaine ne le
dirait — ils emploient tous un acteur qui a le module. La table de routage, elle, sait : les
middlewares **nommés** y restent introspectables avec leurs arguments.

```ts
router.commit()
for (const entry of route.middleware.all()) {
  if (entry.name === 'requireModulePlan') console.log(entry.args) // { feature: 'reservations' }
}
```

`tests/unit/hygiene/charter_routes_gated.spec.ts` s'en sert pour que la route ajoutée demain soit
couverte sans que personne n'y pense.

### Deux refus qui se ressemblent n'ont pas la même cause

Sur ces routes, la garde de module passe **avant** la policy. Tester la frontière d'un rôle dans une
organisation qui n'a pas le module mesure donc le module en croyant mesurer le rôle. Les deux refus ne
se ressemblent d'ailleurs qu'en apparence : un rôle sans capacité obtient **403** en lecture et
**302 vers `/`** en écriture, un module manquant **302 vers `/settings/billing`**.

### Un buffer de texte n'est pas une image

Le bodyparser détecte le type **réel** du fichier, pas le `contentType` déclaré :
`.file('files[]', Buffer.from('fake-jpeg'), { contentType: 'image/jpeg' })` est rejeté par le
validateur, et le test compte zéro envoi sans qu'aucune assertion ne dise pourquoi. Écrire les octets
magiques : `Buffer.from('\xff\xd8\xff\xe0 fake jpeg', 'binary')`.

## Mesurer avant d'asserter (#695)

### Une issue décrit une intention, pas un comportement

Sur #695, trois des scénarios demandés décrivaient un code qui n'existe pas : « place d'une autre
organisation → 403/404 » (c'est un **302 vers `/ports`**, sans flash), « member → création autorisée,
suppression refusée » (le member est refusé **sur les trois**), « place déjà occupée → refus » (c'est
une **éviction**). Les écrire de mémoire aurait produit trois tests rouges, puis la tentation de
« corriger » un code qui n'avait rien demandé.

La parade tient en un fichier jetable : une spec `zz_probe.spec.ts` qui appelle les routes visées et
`console.info` le statut, la `location`, le flash et l'état de la base. Dix minutes, puis
`rm`. Ce que la sonde renvoie devient l'assertion ; ce qu'on croyait savoir reste dehors.

### Nommer la couche qui tient vraiment l'invariant

Tester que l'`organizationId` d'une place ne se lit pas du payload semblait couvrir le service. La
mutation le dément : faire lire `payload.organizationId` au service ne change **rien** — VineJS ne
laisse passer que les clés déclarées. L'invariant est tenu par le **validateur**.

Même famille que l'unicité `(réservation, kind)` tenue par un index Postgres (#694). Dans les deux
cas, la bonne réaction n'est pas de retirer le test — il vérifie le comportement de bout en bout,
qui est ce qui compte — mais d'écrire dans le test **quelle couche** le porte, pour que la prochaine
personne ne déplace pas la garde en croyant la dupliquer.

### Un test de rôle a besoin de son contre-exemple

Un fichier qui n'assemble que des refus reste vert si l'organisation est mal montée, si un middleware
refuse trop large, ou si l'acteur n'a simplement pas de session. Le cas passant joué **dans le même
décor** — ici l'admin qui crée la place que le member n'a pas pu créer — est ce qui distingue « le
rôle est refusé » de « tout le monde est refusé ».

Attention au contre-exemple qui n'en est pas un : asserter qu'un member **lit** la page du port ne
prouve pas que sa capacité `ports.view` est lue, puisque cette route n'autorise rien du tout (#723).
Un contre-exemple doit porter sur le mécanisme qu'on prétend mesurer.

## Un flash ne franchit pas deux appels client (#696)

`SESSION_DRIVER=memory` en test. Le store vit le temps d'une requête : poser un flash puis appeler
`client.get(...)` pour lire `page.props.flash` renvoie **un objet vide**, même en reportant le cookie
`adonis-session` d'un appel à l'autre. C'est `response.assertFlashMessage(...)` — qui lit le store de
_cette_ réponse — qui existe pour ça.

Conséquence pratique : un test ne peut pas jouer « le contrôleur flashe, la page suivante le lit ».
Cette traversée se teste **là où elle est observable**, en appelant
`InertiaMiddleware.share()` sur un contexte dont la session porte les clés voulues
(`tests/unit/middleware/inertia_offline_protocol.spec.ts`). Sans utilisateur authentifié, tous les
résolveurs de plan, branding, notifications et assistant se court-circuitent, et les props
paresseuses ne sont pas évaluées : le contexte factice tient en vingt lignes.

Deux pièges dans ce contexte factice, tous deux rencontrés :

- `flashMessages.get(key, fallback)` prend un **second argument**. `getValidationErrors` du
  middleware de base appelle `get('inputErrorsBag', {})` et fait un `Object.entries` du résultat :
  un faux `get` à un seul argument fait tomber tout le fichier sur une cause sans rapport ;
- `request.header()` et `request.cookie()` sont appelés par le même chemin — les omettre donne la
  même erreur opaque.

### Asserter la présence d'une clé n'est pas asserter son contenu

`response.assertFlashMessage('conflictData')` prouve que la clé est là. Le front, lui, fait
`JSON.parse` dessus et y lit des champs nommés. Mesuré : remplacer la charge utile par
`JSON.stringify({})` laisse **23 tests de journal de bord verts** et n'en fait tomber que ceux qui
ouvrent réellement le JSON. Quand une valeur est consommée par du code, l'assertion doit la
consommer aussi.

### Un refus sans témoin ne prouve rien (#697)

`response.assertFlashMessage('error', 'Access denied')` prouve qu'un message a été posé. Il ne
distingue **pas** « le Bouncer a arrêté l'action » de « l'action a écrit, puis la réponse a
redirigé » : les deux rendent le même 302 et le même flash. Un refus doit donc toujours s'accompagner
d'un **témoin en base**, relevé avant et comparé après :

```ts
const before = await ledger(decor) // un cliché de tout ce que l'action peut écrire
const response = await confirm(client, token, user)
response.assertFlashMessage('error', ACCESS_DENIED)
assert.deepEqual(await ledger(decor), before, 'l’action a écrit malgré le refus')
```

Le cliché vaut mieux qu'un compteur sur la seule table attendue : une action mal rangée écrirait
ailleurs, et un compteur ciblé ne la verrait pas. Le journal d'audit en fait partie — une écriture
sans ligne d'audit est un bug distinct, et l'inverse aussi.

### Une matrice de refus a besoin de son contre-exemple

Neuf refus d'affilée sont compatibles avec une route cassée, un middleware trop large ou un décor
qui n'a jamais été valide. Il faut donc, **dans le même décor et avec les mêmes données**, au moins
un cas qui passe. Dans `action_confirmation_guard.spec.ts`, c'est le `mechanic` : il confirme
`create_task` — sa seule capability — et se fait refuser les huit autres. Sans lui, la matrice
resterait verte sur un `/assistant/conversations/:token/action/confirm` renvoyant 302 pour tout le
monde.

C'est la même règle que la mesure de #695 avait imposée : un refus vérifié sur un seul rôle n'est pas
une règle ACL, c'est une observation.

## Navigateur (Japa + Playwright)

Script : `pnpm test:e2e` (alias `node ace test browser`). Répertoire : `tests/browser`.

### Ce qu'on met dans cette suite — et ce qu'on n'y met pas (#700, élargi par #1273)

La suite navigateur porte trois choses :

1. **Chaque page s'ouvre.** `every_page.spec.ts` visite toutes les entrées de
   `tests/browser/pages_registry.ts` : bon composant, bon statut, application Vue montée, aucune
   erreur JavaScript ni écart d'hydratation. Une page ajoutée sans entrée fait échouer
   `tests/unit/hygiene/e2e_pages.spec.ts`, qui la nomme. Une page qu'une simple visite n'atteint
   pas va dans `PAGES_WITHOUT_DIRECT_VISIT`, avec la raison.
2. **Les parcours clés de chaque feature** : un à trois par feature (créer, modifier, supprimer,
   action principale). Le test agit sur l'écran, puis vérifie l'écran **et** la base.
3. **Ce qu'aucun autre niveau ne prouve** :

| Ce que ça prouve                                                       | Exemple dans la suite                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------- |
| Un état du navigateur qu'aucun client HTTP n'a                         | `offline_queue.spec.ts` — `navigator.onLine`, IndexedDB |
| Un flash qui doit survivre d'une requête à l'autre                     | le conflit hors-ligne, ci-dessous                       |
| Une jointure de session entre deux contrôleurs                         | `simulator_to_signup.spec.ts`                           |
| Un geste (glisser-déposer, sélecteur de fichier caché, téléchargement) | `marina_canvas.spec.ts`, `rental_navigation.spec.ts`    |
| Qu'un humain **atteigne** un écran depuis un autre                     | `rental_navigation.spec.ts`                             |

**Ce qui n'y va pas** : les refus d'ACL, les gardes de module et de plan, les IDOR, les validations
champ par champ et les transitions de statut. Ils se démontrent plus vite et plus précisément en
fonctionnel ; les redoubler ici coûte des minutes de CI pour zéro information.

### Le conflit hors-ligne n'est mesurable qu'ici

`use_offline_queue` détecte un conflit en relisant un **flash Inertia** (`conflictData` +
`conflictType`) posé sur une 302, dans `onSuccess` du rejeu. La suite `functional` tourne avec
`SESSION_DRIVER=memory` : le flash ne survit pas d'une requête à l'autre, et c'est précisément
pourquoi `tests/unit/middleware/inertia_offline_protocol.spec.ts` se rabat sur un test unitaire du
middleware. Dans un vrai navigateur, le cookie de session porte le flash — la couture devient
observable, et seulement là.

Les deux moitiés du protocole restent prouvées ailleurs (≈39 cas Vitest sur le composable avec
`fake-indexeddb`, le verrou optimiste côté serveur par `offline_conflict_payload.spec.ts`). La
suite navigateur ne prouve que le raccord : `navigator.onLine` → IndexedDB → événement `online` →
rejeu → base.

### Quatre pièges mesurés

**`locator.dragTo()` ne marche pas sur le plan de port.** Il émet `mousedown/mousemove/mouseup` ;
`MarinaCanvas` écoute `pointerdown/pointermove/pointerup`. Il faut passer par `page.mouse`, que
Chromium traduit en événements pointeur, avec au moins un pas intermédiaire — sans `pointermove`,
`onSvgPointerUp` n'a aucune position à émettre.

**Un test qui prouve qu'il ne s'est rien passé ne peut pas se contenter de lire la base.** Le
contre-exemple du mode lecture (« le même geste ne déplace rien ») passait même la garde
`editMode` retirée : le PATCH mettait une seconde à arriver, l'assertion courait avant. On observe
donc les **requêtes sortantes** (`page.on('request', …)`) plutôt qu'un état à un instant choisi.
C'est le pendant, côté navigateur, de la règle du témoin en base de #697.

**axe mesure une modale qui s'ouvre encore.** `BaseModal` entre en fondu (`modalIn`, qui joue
sur l'opacité) : `getByRole('dialog').waitFor()` rend la main dès que la modale est visible, en
pleine animation, et axe calcule alors le contraste sur des couleurs mélangées au fond. Le bouton
danger tombait à 4,25:1 au lieu de 4,8:1, et le test échouait à tous les coups sur une machine
rapide (4,8:1 laisse peu de marge au-dessus du seuil de 4,5:1). Avant d'auditer une modale, on
attend que son panneau animé, parent du `role="dialog"`, n'ait plus d'animation
(`getAnimations()`, `DIALOG_SETTLED` dans `tests/browser/a11y.spec.ts`). Cette condition ne
dépend pas du nom de la `<Transition>` : un renommage ne la rend pas vraie d'office.

**`loginAs()` n'attendait pas la session.** Le décorateur d'`@adonisjs/auth` lance
`context.setSession()` sans `await` : sur une machine chargée, `visit()` partait avant la pose du
cookie, en anonyme (404 sur `/admin/*`, `/login` ailleurs). `tests/support/browser_login.ts`,
enregistré en dernier dans `tests/bootstrap.ts`, attend cette promesse pour tous les contextes ;
`login_as_session.spec.ts` ralentit la pose du cookie pour le prouver. Devant un élément
introuvable par intermittence, vérifier d'abord quelle page a répondu, avant d'ajouter une attente.

### Mesurer une cible tactile : un contexte dédié, le temps d'un test (#736)

Le contexte injecté dans chaque test par `@japa/browser-client` est créé **une fois pour toute la
suite** : ses `contextOptions` valent pour tous les specs. Y activer `isMobile`/`hasTouch`
émulerait un téléphone partout, y compris là où on mesure des écrans desktop. C'est cela, la
limite — pas l'absence d'option. Conséquence par défaut : le pointeur reste `fine`, les variantes
`pointer-coarse:` ne s'activent jamais, et `mobile_field.spec.ts` ne valide que des breakpoints
CSS.

`tests/browser/touch_targets.spec.ts` ouvre donc **son propre contexte**, le temps d'un test :

```ts
const context = await browser.newContext({
  baseURL: BASE_URL,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
try {
  await context.loginAs(user)
  const page = await context.visit('/dashboard')
  // …
} finally {
  await context.close()
}
```

**Les deux difficultés annoncées par #736 n'existent pas** — à condition de partir du navigateur
de la suite (`browser`, injecté dans le test) plutôt que d'un second `chromium.launch()` :
`decorateBrowser()` enveloppe `browser.newContext()`, donc tout contexte créé depuis lui reçoit
les décorateurs des plugins — `loginAs()` de `authBrowserClient`, `visit()` du client navigateur.
Ne reste que le cycle de vie du seul contexte, fermé en `finally` (avec `forceExit: true`, une
fuite passerait inaperçue). Le navigateur, lui, reste celui de la suite : il n'est ni relancé ni
à fermer, et l'échappatoire `PLAYWRIGHT_CHROMIUM_EXECUTABLE` de `tests/bootstrap.ts` continue de
s'appliquer.

### Ce qu'on mesure quand on mesure 44 px

La pseudo-zone tactile de #494 est un `::before` absolu : invisible, et **hors** de la boîte que
retourne `getBoundingClientRect()`. Un `boundingBox()` Playwright sur un `BaseButton` `size="sm"`
renvoie donc 32 px, quel que soit l'état de la zone. La cible réelle est l'union de la boîte
visible et de la boîte du pseudo-élément, lue par `getComputedStyle(el, '::before')` — les
utilitaires `-inset-*` la centrent sur le contrôle, les deux boîtes sont concentriques.

Cette union seule se confirmerait elle-même : elle décrit ce que le CSS déclare, pas ce qu'un
doigt atteint. Le contrôle qui la rend probante est un `elementFromPoint` sur les quatre bords de
l'union — une zone recouverte par un voisin, ou neutralisée par `pointer-events`, mesurerait
44 px sans rien recevoir.

**Périmètre volontairement étroit** : les onglets de la bottom nav (#492) et le bouton de saisie
d'une sortie en mer (`/navigation/logbook`, 32 px visuels). Tout le reste des cibles tactiles se
prouve moins cher en Vitest (`touch_targets.spec.ts`, assertions de classes).

Le fichier porte enfin sa propre date de péremption : un cas asserte que le contexte de la suite,
lui, reste en pointeur `fine`. Le jour où `@japa/browser-client` émulera le tactile, il tombe — il
n'y aura alors plus qu'à mesurer depuis `mobile_field.spec.ts` et à supprimer le fichier.

### Viewport mobile (#500)

`tests/browser/mobile_field.spec.ts` valide les écrans terrain en 390×844 : absence de
débordement horizontal, bottom nav visible sous `lg` seulement, replis carte des tableaux,
drawer pleine hauteur.

**Limite à connaître** : le `browserContext` injecté dans le test est partagé par toute la suite,
on n'y règle donc ni `viewport` ni `hasTouch` pour un spec seul. La voie fiable ici est
`page.setViewportSize({ width, height })` après `visit()`. Conséquence : ce fichier valide les
breakpoints CSS, mais **le tactile n'y est pas émulé** — le pointeur reste `fine` et les variantes
`pointer-coarse:` ne s'activent pas. Les cibles tactiles (#494) se mesurent donc ailleurs, dans le
contexte dédié de `touch_targets.spec.ts` (ci-dessus).

## Typecheck / lint

- `pnpm typecheck`
- `pnpm lint`
