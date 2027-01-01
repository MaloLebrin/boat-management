# Domaine — Import / Export CSV

## Objectif fonctionnel

Permettre aux gestionnaires de flotte d'importer et d'exporter des données tabulaires au format CSV.

- **Export** : téléchargement direct depuis le controller, pour les maintenance, avitaillements et journal de bord d'un bateau (avec période, #879) ; exports **flotte** et **comptables** (journal des ventes, FEC, réservations, clients, historique de maintenance), générés en arrière-plan au-delà de 5 000 lignes (#879)
- **Import** : upload d'un fichier CSV **ou d'un classeur Excel (`.xlsx`)**, dry-run avec rapport d'erreurs ligne par ligne, puis confirmation pour persister les données — deux types : l'historique de maintenance et les dépenses du budget. Au-delà de 500 lignes, l'import confirmé tourne en arrière-plan (#934)
- **Quota** : fonctionnalité réservée aux plans Pro et Enterprise (`canExport`)

## Routes → controllers → services → UI

### Export CSV

Routes (`start/routes/boats.ts`) → controller `app/controllers/csv_export_controller.ts` → service `app/services/csv_export_service.ts`

| Route                                       | Action                               | Données exportées                      |
| ------------------------------------------- | ------------------------------------ | -------------------------------------- |
| `GET /boats/:id/export/maintenance.csv`     | `CsvExportController.maintenance`    | Événements de maintenance + coût total |
| `GET /boats/:id/export/fuel-logs.csv`       | `CsvExportController.fuelLogs`       | Avitaillements                         |
| `GET /boats/:id/export/navigation-logs.csv` | `CsvExportController.navigationLogs` | Journal de bord                        |

**Format de sortie** : UTF-8 BOM (`﻿`) + séparateur `;` (compatibilité Excel FR), `\r\n` entre les lignes.

**Vérifications** : quota export (`QuotaService.assertCanExport`) + appartenance du bateau à l'organisation de l'utilisateur + policy de la donnée exportée, dans le helper privé `resolveExportBoat` qui l'exige en paramètre (#845) :

- `maintenance.csv` → `MaintenancePolicy.view` (un `mechanic` l'exporte) ;
- `fuel-logs.csv`, `navigation-logs.csv`, `budget.csv` → `BoatPolicy.view` (`boats.view`).

Un `boat_owner` reçoit 403 sur les quatre, même pour un bateau qui est le sien : son accès passe par le portail `/owner/boats/:id`.

#### En-têtes par type

Les en-têtes suivent la **locale de l'utilisateur** (#863) — namespace
backend-only `csv` (`resources/lang/{en,fr}/csv.json`). Ils restaient en
français quelle que soit la langue. Ce sont des identifiants techniques en
`snake_case`, pas des libellés rédigés (contrairement au budget, dont les
en-têtes viennent de `budget.csv.headers.*`).

**Choix retenu pour le ré-import** : l'import de maintenance garde ses en-têtes
**stricts et anglais** (`MAINTENANCE_CSV_HEADERS`). Les en-têtes EN de
`maintenance.csv` en sont une copie exacte, si bien qu'un export anglais se
ré-importe tel quel ; un export français, lui, doit être renommé avant import,
comme avant #863. Aucun alias n'a été ajouté à l'import : ses en-têtes restent un
contrat technique unique.

**maintenance.csv**

```
fr : date;titre;sujet;notes;légende_moteur;légende_voile;coût_total
en : date;title;subject;notes;engine_caption;sail_caption;cost
```

**fuel-logs.csv**

```
fr : date;quantité_litres;prix_par_litre;coût_total;heures_moteur;carburant;fournisseur;notes
en : date;quantity_liters;price_per_liter;total_cost;engine_hours;fuel;supplier;notes
```

> `carburant` (#585) reprend le vocabulaire de `boat_engines.fuel`
> (`diesel` | `essence` | `electric` | `other`) et reste **vide** pour les pleins
> antérieurs, qui n'en portaient pas.

**navigation-logs.csv**

```
fr : date_départ;date_arrivée;port_départ;port_arrivée;distance_nm;heures_moteur_départ;heures_moteur_arrivée;carburant_consommé_L;vent_beaufort;état_mer;nb_équipiers;statut;notes
en : departed_at;arrived_at;departure_port;arrival_port;distance_nm;engine_hours_start;engine_hours_end;fuel_consumed_l;wind_beaufort;sea_state;crew_count;status;notes
```

#### Période (#879)

Les quatre exports d'un bateau acceptent `?from=YYYY-MM-DD&to=YYYY-MM-DD`
(bornes incluses, `exportPeriodValidator`, `to` antérieur à `from` → 422).
Sans période, l'export couvre tout l'historique comme avant. La date qui fait
foi : `performed_at` (maintenance), `done_at` à défaut `due_at` (tâches),
`fueled_at` (avitaillements), `departed_at` (journal de bord) ; une ligne sans
date n'entre que dans un export sans période (`isInPeriod()`). Sur
`/settings/import`, deux champs de date alimentent les quatre liens.

### Exports flotte et comptables (#879)

Une ligne par entité de **toute l'organisation**, avec une période.
Controller `app/controllers/fleet_exports_controller.ts` → service
`app/services/fleet_export_service.ts` (un type sait se **compter** et se
**construire**) ; FEC dans `app/services/fec_service.ts`.

| Route                            | Garde (en plus de `canExport`)                                              | Contenu                                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /invoices/export.csv`       | module CRM & Facturation **ou** pièces existantes ; `InvoicePolicy.view`    | Journal des ventes : factures et avoirs émis (`from`/`to` sur `issued_at`, `kind`, `status`, `detail=lines`) |
| `GET /invoices/export/fec?year=` | idem                                                                        | FEC de l'exercice — voir `docs/domain/invoicing.md` §7 quinquies                                             |
| `GET /reservations/export.csv`   | module Location (groupe de routes) ; `BoatPolicy.view`, pas de propriétaire | Réservations qui **chevauchent** la période ; `boatId`, `status`, `paymentStatus`                            |
| `GET /clients/export.csv`        | module CRM **ou** fiches existantes ; `ClientPolicy.update`                 | Fiches créées sur la période, **hors anonymisées** ; journal `client.export_bulk`                            |
| `GET /maintenance/history.csv`   | `MaintenancePolicy.view`, pas de propriétaire                               | Historique de la flotte avec les filtres de l'écran (`q`, `subject`, `boatId`, `dateFrom`, `dateTo`)         |

- **Journal des ventes** : devis et brouillons exclus ; les **avoirs en
  négatif** pour que les colonnes se somment en chiffre d'affaires net ;
  type, statut et moyen de paiement traduits (`invoices.kind/status/paymentMethods`).
  `detail=lines` : une ligne par ligne de facture (`sales-journal-lines_…csv`).
- **Nom de fichier** : `<base>_<from>_<to>.csv`, ou `<base>_<date du jour>.csv`
  sans période (`fleetExportFilename()`).
- **Journal d'audit** : chaque export écrit `export.run` (type, `from`, `to`,
  `rowCount`, `async`, paramètres), synchrone ou non.
- **Gros volumes** : au-delà de `EXPORT_ASYNC_THRESHOLD` (5 000) lignes — pour
  le FEC, 5 000 **pièces** —, la route ne répond pas le fichier : elle crée une
  ligne `data_exports`, dispatch `GenerateExport` (file `exports`) et revient
  sur l'écran avec `flash.exports.queued`. Le job construit le même fichier,
  le garde **compressé en base** (le worker et le serveur web ne partagent pas
  de disque en production), puis notifie le demandeur (`export.ready`, ou
  `export.failed` avec l'erreur gardée sur la ligne). `/settings/exports`
  liste les exports **du demandeur seul**, avec un lien signé
  (`GET /exports/:id/download`, `purpose: data_export`) valable jusqu'à
  l'expiration ; le lien exige aussi la session du demandeur. Purge à
  `expires_at` (7 jours) par `PurgeExpiredExports` (01:30).
- **Un seul passage à la fois (#1365)** : `DataExportService.generate()` tient la
  ligne verrouillée (`FOR UPDATE SKIP LOCKED`) pendant la génération. Le fichier
  s'enregistre dans un point de sauvegarde : si PostgreSQL le refuse, l'export
  passe quand même en échec et le demandeur est notifié.

### Suivi et relance par le support (`/admin/data-transfers`, #1365)

Réservé aux admins plateforme. L'écran montre les `pending_imports` et les
`data_exports` de toutes les organisations (démo exclue) : type, organisation,
demandeur, nombre de lignes, dates, état. **Jamais le contenu** : ni lignes, ni
fichier, ni lien de téléchargement, ni paramètres, ni message d'erreur.

- **Bloqué** : en file depuis plus de 15 minutes
  (`ADMIN_DATA_TRANSFERS_STALLED_MINUTES`).
- **Ce que l'écran ne montre pas** : les imports réussis (la ligne disparaît) ;
  l'échec d'un import de 500 lignes ou moins, joué dans la requête, qui reste
  « à confirmer » ; les exports RGPD (compte, client), servis dans la réponse
  HTTP sans rien garder en base.
- **Relance** (`AdminDataTransferRetryService`) : seulement un échec, ou un
  blocage sans job vivant dans `queue_jobs`. Sous verrou, l'état est relu, la
  ligne repasse en file et l'action est consignée ; le job part après le commit.
  Si la file ne répond pas, l'état précédent est rétabli.
- **Refus** (`AdminDataTransferNotRetryableError`, un flash par raison) :
  traitement disparu, en cours, état changé, job encore en file, export expiré,
  demandeur parti ou actif dans une autre organisation, demandeur suspendu ou sans
  les droits requis, bateau supprimé, plan ou plafond de bateaux insuffisant, flag `csvImport` coupé, file indisponible. Pour
  un import, droits (`import.run`), plan et flag passent par
  `CsvImportQueueService.assertAllowed()`, commun avec le job ; pour un export, le
  plan et la capability du type (`EXPORT_CAPABILITIES`). Une relance vouée à
  l'échec ne notifie pas le client une seconde fois.
- **Pas de double import** : `CsvImportReplayGuardService` refuse si une ligne du
  fichier figure parmi les données créées depuis l'aperçu ; le client refait
  alors un aperçu, qui marque les doublons ligne à ligne.
- **Un import à confirmer ne se relance pas** : le support ne valide pas à la
  place du client.
- Un export relancé garde son numéro et repart pour 7 jours ; seul le demandeur
  peut toujours le télécharger.

#### En-têtes des exports flotte

```
invoices      fr : numéro;type;date;échéance;client;facture_avoirée;montant_ht;taux_tva;montant_tva;montant_ttc;devise;statut;date_paiement;moyen_paiement
invoiceLines  fr : numéro;type;date;client;libellé;quantité;prix_unitaire_ht;montant_ht;taux_tva;devise
reservations  fr : bateau;prestation;statut;début;fin;client;email;téléphone;prix_total;acompte;encaissé;statut_paiement;moyen_paiement;acompte_reçu_le;solde_reçu_le;caution;statut_caution
clients       fr : nom;prénom;email;téléphone;adresse;numéro_permis;type_permis;statut;consentement_rgpd_le;créé_le
maintenance   fr : date;bateau;titre;sujet;notes;légende_moteur;légende_voile;pièces;coût_total
```

Les versions anglaises sont dans `resources/lang/en/csv.json`.

### Import CSV

Routes (`start/routes/settings.ts`) → controller `app/controllers/csv_import_controller.ts` → service `app/services/csv_import_service.ts`

| Route                                 | Action                              | Description                                                                                 |
| ------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /settings/import`                | `CsvImportController.show`          | Page import/export, passe `boats[]`, `preview`, `hasPendingImport`, `importInProgress`      |
| `POST /settings/import/preview`       | `CsvImportController.preview`       | Dry-run — parse + valide, écrit un `pending_imports`, redirige                              |
| `POST /settings/import/confirm`       | `CsvImportController.confirm`       | Import effectif depuis le `pending_imports` de l'utilisateur, en file au-delà de 500 lignes |
| `POST /settings/import/cancel`        | `CsvImportController.cancel`        | Supprime le `pending_imports` de l'utilisateur, redirige                                    |
| `GET /settings/import/template/:type` | `CsvImportTemplatesController.show` | Modèle `.xlsx` du type (#872), en-têtes + une ligne d'exemple, langue de l'utilisateur      |
| `GET /settings/import/guide`          | `CsvImportController.guide`         | Guide de préparation d'un fichier de flotte (#872), prop `canOpenImport`                    |

#### Lecture du fichier (`table_file_parser_service`)

- **CSV** : séparateur `;`, BOM toléré, `""` pour un guillemet. Une cellule
  entre guillemets peut contenir un `;` **ou un retour à la ligne** (adresse
  sur deux lignes exportée par Excel) : le découpage suit les guillemets d'une
  ligne à l'autre.
- **Numéros de ligne** : les lignes vides sont sautées, mais `ParsedTable.lines`
  garde le numéro réel de chaque ligne (en-têtes en ligne 1) ;
  `tableLineNumber()` le donne à l'aperçu, qui désigne donc la bonne ligne du
  fichier.
- **Modèles de flotte** : les colonnes dont l'exemple est du texte sont au
  format Texte (`numFmt '@'`), sinon Excel lit `0612345678` comme un nombre et
  perd le zéro de tête (téléphone, immatriculation, HIN).

#### Import en arrière-plan (#934)

Au-delà de `CSV_IMPORT_ASYNC_THRESHOLD` lignes (500, strictement), le
`confirm` ne joue plus l'import dans la requête HTTP.

- **Pas de fichier stocké.** Les lignes validées sont déjà en base depuis le
  `preview` (`pending_imports.rows`, #774). Le `confirm` passe l'attente à
  `status = 'queued'` (avec `queued_at`) et `CsvImportQueueService.queue()`
  met en file `ProcessCsvImport` (file **`imports`**, déduplication
  `import:<orgId>:<pendingImportId>` via `QueueDedupService`). Flash
  `flash.csv.queued`.
- **Exécution.** `CsvImportQueueService.process()` revérifie les
  droits du demandeur (compte actif, `import.run`) et le plan (`assertCanImport`),
  qui ont pu baisser pendant l'attente, joue le même
  `runImport()` que le chemin synchrone — même transaction unique, même
  rollback global — dans la locale du demandeur, puis supprime l'attente.
  L'attente est **verrouillée** du début à la fin (`FOR UPDATE SKIP LOCKED`) et
  les lignes sont validées avec sa suppression : un job livré deux fois
  n'importe qu'une fois (#1365).
- **Notification.** `import.completed` (succès) ou `import.failed` (échec,
  rien n'est écrit) au demandeur, lien `/settings/import`. Le job ne retente
  pas (`maxRetries: 0`).
- **Échec.** L'attente passe à `status = 'failed'`, avec `failed_at` et un code
  `failure_reason` (#1365). Côté client, rien ne change : elle ne se confirme
  plus et un nouvel aperçu la remplace. Le support la voit sept jours dans
  `/admin/data-transfers` et peut la relancer ; `PurgeFailedImports` (01:45)
  l'efface ensuite. Un bateau mis à la corbeille pendant l'attente donne le même
  échec (`boatUnavailable`), sans notification.
- **Pendant l'attente.** L'écran affiche un encart à la place du formulaire
  (`importInProgress`). `preview` et un second `confirm` sont refusés
  (`flash.csv.importInProgress`) — un `preview` effacerait les lignes que le
  job s'apprête à insérer.
- **Sortie de secours.** `cancel` refuse une attente `queued` récente (le job
  peut être en pleine transaction), mais l'accepte au-delà de
  `CSV_IMPORT_QUEUED_STALE_HOURS` (1 h) : le worker est alors probablement
  arrêté, et l'écran resterait bloqué sans elle.
- **Worker.** La file `imports` est servie par le service `worker` de
  `docker-compose.prod.yml` (voir `docs/dev/hosting.md`). En test,
  `QUEUE_DRIVER=sync` exécute le job dans le `dispatch`.

#### Format attendu (maintenance)

```
date;title;subject;notes;engine_caption;sail_caption;cost
2024-01-15;Vidange moteur;engine;;Volvo D2-40;;350.00
2024-03-01;Remplacement foc;sail;;;Foc 120%;
```

Colonnes requises : `date`, `title`, `subject`  
Colonnes optionnelles : `notes`, `engine_caption`, `sail_caption`, `cost`

| Colonne          | Règle                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `date`           | Format `YYYY-MM-DD`, date valide                                                             |
| `title`          | Non vide                                                                                     |
| `subject`        | `boat \| hull \| engine \| sail \| rig \| electrical \| plumbing \| safety \| deck \| other` |
| `engine_caption` | Obligatoire si `subject=engine`                                                              |
| `sail_caption`   | Obligatoire si `subject=sail`                                                                |
| `cost`           | Décimal (`,` ou `.` acceptés), optionnel                                                     |

#### Bornes du fichier (#774)

| Borne                         | Valeur               | Où                                                  |
| ----------------------------- | -------------------- | --------------------------------------------------- |
| `CSV_IMPORT_MAX_FILE_SIZE_MB` | `2` Mo               | `csvPreviewValidator` (VineJS, refus multipart)     |
| `CSV_IMPORT_MAX_ROWS`         | `2 000` lignes       | `parseMaintenanceCsv()`, **avant** toute validation |
| `CSV_IMPORT_INSERT_CHUNK`     | `200` lignes par lot | `importMaintenanceRows()`                           |

Les trois vivent dans `shared/constants/csv_import.ts` et sont reprises telles
quelles par l'UI (`settings.import.fileHint`, `settings.import.help.step2`) :
l'aide annonçait 5 Mo sans plafond de lignes, c'est-à-dire une limite que le
code n'appliquait pas.

La taille de fichier est calée sur le plafond de lignes, pas l'inverse : un
`5mb` accepté par le validateur puis systématiquement refusé au parse est un
piège. Le refus de lignes est prioritaire sur le contrôle d'en-têtes — sur un
fichier hors bornes, on ne parse rien de plus que le comptage.

#### Flux preview → confirm

L'attente vit dans la table `pending_imports`, **pas en session** (#774) :
avec `SESSION_DRIVER=cookie` (la valeur de `.env.example`, donc de la
production), quelques centaines de lignes dépassaient les ~4 Ko d'un cookie.
L'aperçu s'affichait correctement, puis le `confirm` ne retrouvait rien et
servait « votre prévisualisation a expiré » pour un fichier parfaitement
valide. La session ne porte plus que `pendingImportId`.

1. `POST /preview` : parse le CSV, supprime l'éventuelle attente précédente de
   l'utilisateur, crée un `PendingImport` (`rows` en `jsonb`), met son `id`
   dans `session.put('pendingImportId', …)` et le résumé d'affichage dans
   `session.flash('importPreview', json)`
2. `GET /settings/import` : lit `session.flashMessages.get('importPreview')`
   pour afficher l'aperçu ; `hasPendingImport` est dérivé de la **table**, pas
   de la session — un `confirm` joué dans un autre onglet laissait sinon
   l'écran proposer de confirmer un import déjà consommé
3. `POST /confirm` : charge le `PendingImport` **par `id` et par `userId`**,
   écrit via `importMaintenanceRows()`, puis supprime la ligne et oublie la clé
   de session

> Le scope `userId` du point 3 n'est pas décoratif : sans lui, un identifiant
> recopié suffirait à consommer la prévisualisation d'un collègue de la même
> organisation — la vérification du bateau, elle, ne tranche pas ce cas
> puisque les deux y ont accès.

> Une seule attente par utilisateur (contrainte d'unicité sur `user_id`) : une
> nouvelle prévisualisation remplace la précédente. Seuls les échecs d'un
> import en arrière-plan sont purgés, au bout de sept jours (#1365).

> Si l'utilisateur ferme l'onglet entre preview et confirm, la ligne reste
> jusqu'à sa prochaine prévisualisation, mais la clé de session expire avec la
> session (TTL 5 jours par défaut). Il faut alors re-uploader le fichier.

#### Comportement de l'import (maintenance)

`importMaintenanceRows()` (`app/services/csv_import_service.ts`) :

- Wrappé dans une transaction Lucid — rollback global si une ligne échoue
- Insère **par lots** de `CSV_IMPORT_INSERT_CHUNK` (`createMany`), au lieu de
  deux `INSERT` par ligne : la transaction reste unique, mais sa durée et son
  volume de WAL sont bornés par le plafond de lignes
- Crée un `BoatMaintenanceEvent` par ligne valide
- Si `cost` est renseigné : crée un `BoatMaintenancePart` nommé `"Coût total"` avec `quantity=1` et `unitPrice=cost`
- `boatEngineId`, `boatSailId`, `boatRigId`, `boatSafetyEquipmentId` sont laissés à `null` (le CSV ne référence que des libellés)

#### Import — dépenses (`type=expenses`)

Écrit dans `boat_budget_entries` (les dépenses libres de la page budget d'un
bateau). Le formulaire de `/settings/import` propose le type « Dépenses
(budget) », et la page budget porte un bouton « Importer des dépenses » qui y
mène présélectionné : `GET /settings/import?type=expenses&boatId=N` →
props `initialType` / `initialBoatId` (un type inconnu ou un bateau hors de la
flotte de l'utilisateur sont ignorés). Même garde que la maintenance : plan
Entreprise + capability `import.run`.

```
date;label;amount;category;description
2024-01-15;Antifouling;350.00;maintenance;Carénage annuel
15/02/2024;Plein gasoil;120,50;carburant;
```

Colonnes requises : `date`, `label`, `amount`  
Colonnes optionnelles : `category`, `description`

Contrairement à la maintenance, les **en-têtes sont tolérantes** : la
comparaison passe par `normalizeImportToken()` (minuscules, sans accent) et
`EXPENSE_HEADER_ALIASES` (`shared/constants/csv_import.ts`) — « Libellé »,
« Montant », « Coût », « Catégorie », « Commentaire »… sont reconnus, la
première colonne qui correspond à une clé la prend, les colonnes inconnues
sont ignorées.

| Colonne       | Règle                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `date`        | `YYYY-MM-DD`, `DD/MM/YYYY` ou `DD-MM-YYYY`, date valide (`31/02/2024` refusé). Une cellule date Excel arrive déjà en ISO                                                 |
| `label`       | Non vide, 255 caractères max                                                                                                                                             |
| `amount`      | `1 234,56`, `1234.56`, `1.234,56`, `1 234,56 €` acceptés ; quand `,` et `.` coexistent, le dernier est le décimal ; arrondi au centime ; négatif accepté (remboursement) |
| `category`    | Slug (`fuel`…) ou alias FR/EN (`EXPENSE_CATEGORY_ALIASES` : carburant, entretien, escale, équipement, autre…) ; vide → `other` ; inconnu → erreur                        |
| `description` | Texte libre, optionnel                                                                                                                                                   |

**Doublons.** Une ligne dont la clé `date | libellé (casse ignorée) | montant`
existe déjà sur le bateau prend le statut `duplicate` : l'aperçu la signale
(« Déjà présente », badge `amber`), elle n'est ni comptée en erreur ni
importée. La seconde occurrence d'une même ligne dans le fichier est traitée
pareil. La détection tient en **une requête** (`markExpenseDuplicates`) : les
dépenses du bateau aux dates concernées (au plus 2 000 dates distinctes), puis
comparaison en mémoire.

`importExpenseRows()` (`app/services/expense_import_service.ts`) insère par
lots de `CSV_IMPORT_INSERT_CHUNK` dans une transaction unique, montant stocké
en chaîne comme le fait `BoatBudgetEntryService.create`.

#### Import — flotte : bateaux et clients (`type=boats`, `type=clients`, #872)

Les types `maintenance` et `expenses` s'écrivent sur **un bateau** choisi
dans le formulaire (`BOAT_SCOPED_IMPORT_TYPES`). `boats` et `clients`
s'écrivent sur **l'organisation** du demandeur : pas de `boatId` (le
validateur ne l'exige que pour les types rattachés à un bateau —
`requiredWhen`), `pending_imports.boat_id` vaut `NULL` (migration
`1900000000000`), l'aperçu affiche le nom du type à la place du bateau.
`prepareImportPreview()` et `runImport()` reçoivent une cible
`CsvImportTarget` (`organizationId`, `userId`, `boatId | null`).

Même squelette que les dépenses, factorisé dans
`app/services/aliased_table_service.ts` : plafond de lignes, en-têtes
tolérantes (`resolveAliasedHeaders`, alias FR/EN normalisés), validation ligne
à ligne avec clés d'erreur `flash.csv.rowErrors.*`, doublons marqués
`duplicate` (`markDuplicatesByKeys`).

**Bateaux** — `app/services/boat_import_service.ts`, plan : **dès Starter**
(`canImportFleet`).

```
Nom;Marque;Modèle;Année;Longueur;Immatriculation;HIN;Port d'attache
Albatros;BENETEAU;Oceanis 40.1;2019;12,1;SM 123456;;La Trinité-sur-Mer
```

| Colonne                                             | Règle                                                                                                             |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `name` (requise)                                    | 2 à 120 caractères                                                                                                |
| `manufacturer`                                      | Rapprochée du catalogue (`BoatCatalogService.createBrandMatcher`, slug/nom/alias) ; hors catalogue : telle quelle |
| `model`, `home_port`                                | 120 caractères max                                                                                                |
| `year_built`                                        | Entier entre 1800 et 2200 (`2019.0` d'un tableur accepté)                                                         |
| `length_m`                                          | Mètres, virgule ou point, `m` toléré, > 0 et ≤ 500                                                                |
| `registration_number`, `hull_identification_number` | 64 caractères max                                                                                                 |

- **Doublons** : un bateau de l'organisation — **corbeille et bateaux vendus
  compris** — portant déjà ce nom (casse ignorée) ou cette immatriculation, ou
  une ligne répétée du fichier. Les bateaux d'une autre organisation ne
  comptent pas.
- **Plafond `maxBoats`** (quotas effectifs, add-on `extra_boats` compris)
  vérifié **à l'aperçu** : au-delà, flash `flash.csv.boatQuotaExceeded`
  (« 3 bateaux dans le fichier, votre plan n'en permet plus que 1 ») avec
  l'action vers la facturation, et aucune attente n'est écrite. Revérifié au
  `confirm` et dans le job (`QuotaService.assertCanAddBoats`).
- Insertion par lots, transaction unique, **sous verrou** de la ligne
  `organizations` (`SELECT … FOR UPDATE`) : le plafond `maxBoats` y est
  recompté (deux confirmations concurrentes — deux onglets, ou le job et un
  `confirm` — s'attendent au lieu de passer toutes deux), et les identités
  (nom, immatriculation, **corbeille comprise**, #858) y sont revérifiées. Un
  conflit apparu depuis l'aperçu lève `BoatImportConflictError` (DomainError,
  `conflict`) : rien n'est importé, un nouvel aperçu marquera la ligne.

**Clients** — `app/services/client_import_service.ts`, plan : le CRM
(`canManageClients`, Entreprise ou module `crm_invoicing`).

```
Prénom;Nom;E-mail;Téléphone;Adresse;Notes;Consentement RGPD
Camille;Martin;camille@example.com;06 12 34 56 78;;;oui
```

| Colonne                              | Règle                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `first_name`, `last_name` (requises) | 100 caractères max                                                                                                                          |
| `email`                              | Adresse valide, 255 caractères max                                                                                                          |
| `phone`, `address`, `notes`          | 50 / 1 000 / 5 000 caractères max                                                                                                           |
| `gdpr_consent`                       | **Explicite** : `oui`/`yes`/`1`/`x`/`vrai` horodatent `gdpr_consent_at` ; vide/`non` = pas de consentement ; autre valeur = erreur de ligne |

- **Doublons** : un client de l'organisation ayant déjà cet e-mail (casse
  ignorée) ou ce téléphone (normalisé : `+33 6…`, `0033 6…` et `06…` sont
  égaux).

**Organisation figée à l'aperçu.** `pending_imports.organization_id` retient
l'organisation contre laquelle l'aperçu a vérifié doublons et plafond. Si le
demandeur change d'organisation avant la confirmation,
`PendingImportService.assertSameOrganization` supprime l'attente et lève
`ImportOrganizationChangedError` (flash `flash.csv.organizationChanged`) ; le
job refuse de même et notifie l'échec. L'import ne s'écrit jamais dans une
autre flotte que celle de l'aperçu.

Les deux types laissent une entrée **`import.run`** au journal d'audit, avec
le type et le nombre de lignes (`withConsent` en plus pour les clients).

**Modèles téléchargeables.** `GET /settings/import/template/:type` rend un
classeur `.xlsx` (`ImportTemplateService`, contenu dans
`shared/constants/csv_import_templates.ts`) : en-têtes et une ligne d'exemple,
en FR ou EN. Les en-têtes FR des types tolérants sont des alias reconnus : un
modèle rempli et renvoyé tel quel passe toujours l'aperçu (test
`csv_import_fleet.spec.ts`). Même garde que l'import (type ouvert par le plan

- `import.run`).

**Reste à faire** (suite de #872) : moteurs et équipements de sécurité
(rattachés au bateau par nom/immatriculation), équipiers et certifications,
`fuel_logs` / `navigation_logs`, et l'entrée « Importez votre flotte » sur le
dashboard vide et dans le tunnel simulateur → inscription.

#### Fichiers Excel

`parseUploadedTable()` (`app/services/table_file_parser_service.ts`) est le
point d'entrée du `preview` : `.csv` → `parseCsvContent()` (BOM, guillemets,
`;`), `.xlsx` → `parseXlsxBuffer()` via `exceljs`. Les deux produisent la même
`ParsedTable` (`{ headers, rows }` en texte), et tout ce qui suit — validation,
aperçu, doublons — ignore le format d'origine. La maintenance accepte donc
aussi l'xlsx.

- Première feuille seulement, ligne 1 = en-têtes, lignes entièrement vides
  ignorées.
- `cellToString()` : `Date` → `YYYY-MM-DD` **en UTC** (exceljs construit ses
  dates en UTC ; sans `zone: 'utc'`, un serveur à l'ouest de Greenwich
  reculerait chaque date d'un jour) ; nombre → chaîne ; texte riche →
  concaténation ; formule → son `result` ; lien → son texte.
- Un classeur illisible (zip corrompu) lève `TableFileUnreadableError` →
  flash `flash.csv.fileUnreadable`. Un fichier texte simplement renommé en
  `.xlsx` est refusé plus tôt par le validateur d'extension (détection par
  en-tête binaire).
- `exceljs` n'est importé **que** depuis ce service : `shared/` et `inertia/`
  ne doivent jamais le faire, sinon Vite l'embarque dans le bundle client.
- Les plafonds (2 Mo, 2 000 lignes) s'appliquent à l'identique ; le classeur
  est lu en entier en mémoire, la taille du fichier borne le coût.

## Fichiers clés

| Fichier                                                   | Rôle                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `shared/types/csv.ts`                                     | Types partagés, `CSV_IMPORT_TYPES`, `MAINTENANCE_CSV_HEADERS`, `EXPENSE_CSV_HEADERS` |
| `app/exceptions/csv_errors.ts`                            | `CsvImportValidationError`, `TableFileUnreadableError`                               |
| `app/validators/csv_import.ts`                            | `csvPreviewValidator`, `csvConfirmValidator` (VineJS)                                |
| `app/services/table_file_parser_service.ts`               | Lecture CSV / xlsx (`exceljs`) → `ParsedTable`, `normalizeImportToken()`             |
| `app/services/csv_import_service.ts`                      | Validation maintenance, aiguillage `prepareImportPreview()` / `runImport()`          |
| `app/services/expense_import_service.ts`                  | Validation dépenses (alias, dates, montants, catégories), doublons, import           |
| `app/services/aliased_table_service.ts`                   | Squelette des imports à en-têtes tolérantes (#872) : alias, validation, doublons     |
| `app/services/boat_import_service.ts`                     | Import de la flotte (#872) : catalogue, doublons nom/immatriculation, insertion      |
| `app/services/client_import_service.ts`                   | Import des clients (#872) : consentement RGPD, doublons e-mail/téléphone             |
| `app/services/import_template_service.ts`                 | Modèles `.xlsx` téléchargeables (#872)                                               |
| `app/services/csv_export_service.ts`                      | `escapeCell()`, `buildCsv()`, `csvFilename()` — **seul** constructeur de CSV         |
| `app/controllers/csv_import_controller.ts`                | Attente en base + Inertia render, aiguillage synchrone / arrière-plan                |
| `app/services/csv_import_queue_service.ts`                | Import en arrière-plan (#934) : mise en file, exécution, notification                |
| `app/jobs/process_csv_import.ts`                          | Job de la file `imports` : joue une attente `queued`                                 |
| `app/models/pending_import.ts`                            | `pending_imports` — une attente par utilisateur, `status` / `queued_at` (#934)       |
| `app/jobs/purge_failed_imports.ts`                        | Purge des imports en échec (#1365)                                                   |
| `app/services/admin_data_transfer_service.ts`             | Liste et compteurs du back-office (#1365)                                            |
| `app/services/admin_data_transfer_retry_service.ts`       | Relance par le support (#1365)                                                       |
| `app/services/csv_import_replay_guard_service.ts`         | Refus d'une relance qui créerait des doublons (#1365)                                |
| `shared/constants/csv_import.ts`                          | Plafonds, extensions, alias d'en-têtes et de catégories des dépenses                 |
| `app/controllers/csv_export_controller.ts`                | Streaming CSV par type                                                               |
| `app/controllers/fleet_exports_controller.ts`             | Exports flotte et comptables (#879), aiguillage synchrone / arrière-plan             |
| `app/services/fleet_export_service.ts`                    | Comptage et construction des exports flotte                                          |
| `app/services/fec_service.ts`                             | FEC : `buildFecLines()`, `renderFec()` (ISO-8859-15)                                 |
| `app/services/data_export_service.ts`                     | Exports en arrière-plan : file, stockage, liens signés, purge                        |
| `app/jobs/generate_export.ts`, `purge_expired_exports.ts` | Génération d'un export volumineux, purge quotidienne                                 |
| `app/validators/export.ts`                                | Période, filtres, année du FEC, comptes                                              |
| `inertia/pages/settings/import.vue`                       | Page shell Inertia                                                                   |
| `inertia/components/settings/tabs/SettingsImportTab.vue`  | Composition : exports, formulaire, aperçu, aide                                      |
| `inertia/components/settings/import/*.vue`                | `ImportExportCard`, `ImportUploadForm`, `ImportPreviewPanel`                         |
| `inertia/utils/routes.ts`                                 | Helpers `routes.csv.*`                                                               |

## Échappement des cellules (#773)

`escapeCell()` (`app/services/csv_export_service.ts`) est le **seul**
échappement de CSV du repo, et `buildCsv()` son seul constructeur. Il y en
avait deux, avec deux implémentations divergentes de la même règle —
`boat_engine_spare_parts_service.ts` avait la sienne, qui mettait tout entre
guillemets. Ce n'était pas une protection : le tableur retire les guillemets à
l'import, puis évalue le contenu.

La règle, en deux temps :

1. **RFC 4180** — une valeur contenant `;`, `"`, CR ou LF est mise entre
   guillemets, les guillemets internes doublés.
2. **Neutralisation des formules (CWE-1236)** — une **chaîne** commençant par
   `=`, `+`, `-`, `@`, TAB ou CR est préfixée d'une apostrophe et mise entre
   guillemets. Le tableur consomme l'apostrophe comme marqueur « ceci est du
   texte » et n'évalue pas.

Deux exemptions, sans lesquelles l'échappement serait une régression
fonctionnelle :

- un `number` n'est **jamais** préfixé — sinon les colonnes de coûts cessent
  d'être sommables ;
- une chaîne qui est un littéral numérique exact (`^-?\d+(?:[.,]\d+)?$`) non
  plus : `-42` commence par un caractère de la liste noire et n'est pourtant
  pas une formule. L'ancrage est ce qui rend l'exemption sûre — `-1+1` ne
  matche pas, et se fait neutraliser.

Pourquoi à l'export et non à l'écriture : `=1+1` est une saisie légitime dans
un champ de notes. C'est la sortie vers un format évalué qui doit être
échappée, pas la base.

## Quota et ACL

- Les exports vérifient `QuotaService.assertCanExport(user.organization)` — lance `QuotaExceededError` si plan Starter
- L'import suit `CSV_IMPORT_PLAN_FLAGS`, lu sur les **quotas effectifs** (`QuotaService.importableTypes`, async depuis #872) : `maintenance` → `canImport` (Entreprise), `expenses` → `canImportExpenses` (Pro), `boats` → `canImportFleet` (dès Starter), `clients` → `canManageClients` (Entreprise ou module `crm_invoicing`) ; puis la capability `import.run` (admin)
- Comme tous les plans importent au moins leur flotte, la garde de plan sans type de `authorizeImport` ne refuse plus que l'utilisateur sans organisation : un non-admin (même Starter) est écarté par la capability `import.run` (refus de rôle Bouncer), plus par l'upsell vers la facturation
- Le lien « Import » apparaît dans `SettingsShell` si `canExport` **ou** si l'utilisateur a `import.run` (un admin Starter importe sa flotte) ; la carte d'export de la page n'est rendue qu'avec `canExport`
- L'appartenance du bateau à l'organisation est vérifiée via `BoatService.getForUserOrFail`

## Extension future

- Types suivants de #872 : `engines`, `safety_equipment`, `crew_members` — un service par type sur le modèle de `boat_import_service.ts` (descripteur passé à `parseAliasedTable`, doublons via `markDuplicatesByKeys`)
- Ajouter les types `fuel_logs` et `navigation_logs` à l'import (`CSV_IMPORT_TYPES`, un service de validation dédié, une branche dans `prepareImportPreview()` / `runImport()`, les colonnes d'aperçu dans `ImportPreviewPanel`)
