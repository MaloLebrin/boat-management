# Domaine — Boats & equipment

## Objectif fonctionnel

Gérer une flotte de bateaux au sein d’une **organisation**:

- créer / lister / afficher / modifier / supprimer un boat
- gérer l’équipement associé:
  - moteurs (engines)
  - voiles (sails)
  - gréement (rig)

## ACL (qui a le droit ?)

Référence: `app/policies/boat_policy.ts`.

- `create` : capability `boats.create`
- `view`, `edit`, `delete` : même organisation et la capability correspondante (`boats.view`, `boats.edit`, `boats.delete`)

## Routes → controllers → pages (Inertia)

Référence routes: `start/routes/boats.ts`.

Les cinq routes de la ressource (`show`, `edit`, `update`, `destroy`, `assign`)
résolvent leur bateau par `BoatContextService` — `resolveBoat(ctx, 'id')`, ou
`resolveBoatDetail(ctx, 'id')` pour `show`, qui charge la fiche complète. Un
bateau inexistant ou étranger à l'organisation **redirige vers `/boats`** :
le service redirige et rend `null`, le contrôleur fait `if (!resolved) return`.
C'est le même contrat que pour les contrôleurs « sous » un bateau
(`/boats/:boatId/…`).

### Boats

- `GET /boats` (`boats.index`)
  - Controller: `app/controllers/boats_controller.ts` → `index`
  - Service: `app/services/boat_service.ts` → `listForUser`
  - Page: `inertia/pages/boats/index.vue`
  - Filtres: `?q=`, `?category=` (vocabulaire fermé `BOAT_CATEGORIES`, #571 — remplace `?type=`),
    `?propulsionType=`, `?status=` (#870), `?trashed=1` (#858, admin `boats.delete` seulement),
    `?sort=`, `?direction=`. Une `category` hors enum est ignorée.
  - Sans `?status=`, la liste montre la **flotte active** : les bateaux `sold` n'y reviennent
    qu'avec `?status=sold`. `?trashed=1` liste la corbeille (tous statuts) avec restauration
    et suppression définitive.
- `GET /boats/new` (`boats.create`)
  - Controller: `BoatsController.create`
  - ACL: `bouncer.authorize('boatCreate')`
  - Page: `inertia/pages/boats/new.vue`
  - Props catalogue (#571) : `brands` (`BoatCatalogService.listBrands`), `catalogModels` et
    `catalogBrandId`. `?brandId=` recharge `catalogModels` par visite Inertia partielle — pas de
    route `/api`, pas de `fetch`.
- `POST /boats` (`boats.store`)
  - Controller: `BoatsController.store` (validator `createBoatValidator`)
  - Service: `BoatService.createForUser`
  - Redirect: `/boats/:id`
- `GET /boats/:id` (`boats.show`)
  - Controller: `BoatsController.show` — **autorise et rend, rien d'autre** (#1063) : il résout
    le bateau (`BoatContextService.resolveBoatDetail`), vérifie `BoatPolicy.view`, demande les
    props à `BoatShowPageService.build(user, boat, { bouncer, inertia, request, i18n })`, ouvre
    `connect-src` vers la source d'instruments rendue par le service, puis rend la page.
  - Service: `app/services/boat_show_page_service.ts` — construit **toutes** les props de la
    page. Toute nouvelle prop de la fiche s'ajoute là, pas dans le contrôleur.
    - Les lectures de la réponse initiale (droits Bouncer, photos, historique de position, port
      d'attache, tarifs, source d'instruments, catalogues, disponibilité, historique de statut,
      batteries, réservoirs) partent dans **un seul `Promise.all`** : elles ne dépendent que du
      bateau et de l'utilisateur. Seul `user.load('organization')` les précède.
    - Les props différées sont réparties par groupe dans trois méthodes privées
      (`maintenanceProps`, `navigationProps`, `instrumentProps`) : rien n'y est lu avant que le
      client ne demande le groupe.
  - Catalogues (`engineBrands`, `engineCatalogModels`, `equipmentBrands`,
    `equipmentCatalogModels`, `sailLofts`…) : ils restent dans la réponse initiale, mais leurs
    listes complètes sortent du **cache du process** — voir « Cache des catalogues » plus bas.
    Deuxième affichage d'une fiche : 23 requêtes au lieu de 26, aucune sur `engine_brands`,
    `equipment_brands` ni `sail_lofts` (garde-fou : `tests/functional/boats/boat_show_queries.spec.ts`).
  - Props différées (#463) : la visite initiale ne renvoie que le **squelette**
    (`toShowShellProps` — bateau, photos, position, droits, tarifs, `initialTab`).
    Les données d'onglet sont chargées ensuite par `inertia.defer(…, groupe)`,
    en trois groupes parallèles :
    - `maintenance` : `maintenanceEvents`, `maintenanceTasks`, `maintenanceAssignees`,
      `maintenanceSheets`, `boatDocuments`, `equipmentActions`, `aiSuggestions`
    - `navigation` : `navigationLogs`, `fuelLogs`, `incidents`, `portOptions`,
      `crewMemberOptions`
    - `instruments` : `instruments`, `mappingProposals`, `inventory` (et `instrumentSeries` en
      `inertia.optional()`) — voir `docs/domain/instruments.md`
  - `initialTab` : valeur brute du `?tab=`, résolue côté serveur pour que le SSR
    rende directement le bon onglet (sinon flash d'Aperçu à l'hydratation)
  - Page: `inertia/pages/boats/show.vue`
  - Composants:
    - `inertia/components/boats/hull/BoatShowSpecsCard.vue`
    - `inertia/components/engines/boat/BoatShowEnginesCard.vue`
    - `inertia/components/boats/sail/BoatShowSailsCard.vue`
    - `inertia/components/boats/rig/BoatShowRigCard.vue`
    - `inertia/components/boats/show/tabs/BoatShowTabTasks.vue`
    - `inertia/components/boats/show/tabs/BoatShowTabHistory.vue`
    - `inertia/components/boats/show/tabs/BoatShowTabIncidents.vue` — voir `docs/domain/incidents.md`
- `GET /boats/:id/edit` (`boats.edit`)
  - Controller: `BoatsController.edit`
  - Page: `inertia/pages/boats/edit.vue`
- `PUT /boats/:id` (`boats.update`)
  - Controller: `BoatsController.update` (validator `updateBoatValidator`)
  - Service: `BoatService.updateForUser`
  - Redirect: `/boats/:id`
- `DELETE /boats/:id` (`boats.destroy`)
  - Controller: `BoatTrashController.destroy`
  - Service: `BoatTrashService.trash` — soft delete (`deleted_at`), la place est libérée,
    l'historique reste. Flash succès avec action « Annuler » (`POST /boats/:id/restore`).
  - Redirect: `/boats`
- `POST /boats/:id/restore` (`boats.restore`)
  - Controller: `BoatTrashController.restore`
  - Un bateau non vendu repasse par le quota. Redirect: `/boats/:id`
- `DELETE /boats/:id/force` (`boats.forceDestroy`)
  - Suppression physique (médias Cloudinary compris), uniquement depuis la corbeille.
  - Redirect: `/boats?trashed=1`
- Purge: job `PurgeTrashedBoats` à 04:15 Europe/Paris, 30 jours après `deleted_at`
  (`BOAT_TRASH_RETENTION_DAYS`). Le statut `sold` (#870) n'est pas la corbeille :
  l'historique d'un bateau vendu reste lisible.

### Equipment (engines/sails/rig)

Référence: un controller par ressource depuis #1066 — `app/controllers/boat_engines_controller.ts`,
`boat_sails_controller.ts` et `boat_rig_controller.ts` — et `app/services/boat_service.ts`. Les
noms de route `boat_equipment.*` hérités de l'ancien controller unique sont figés par `.as()`.

- **Engines**
  - `GET /engines` (`engines.index`, `start/routes/engines.ts`) — **inventaire transverse** (#598)
    - Controller: `app/controllers/engines_controller.ts` → `index`
    - Service: `app/services/engine_list_service.ts` → `listForUser`
    - Transformer: `app/transformers/engine_list_transformer.ts` → `toEngineListItem`
    - Page: `inertia/pages/engines/index.vue`
    - ACL: `bouncer.with(BoatPolicy).authorize('view')` — même capability que `/boats/:id` ;
      un `boat_owner` est redirigé vers `/owner/boats` (`boatOwnerPortalRedirect`).
    - Filtres: `?q=` (marque, modèle, n° de série **et nom du bateau**), `?boatId=`, `?kind=`,
      `?status=`, `?family=`, `?sort=` (`recent` | `brand` | `hours`), `?direction=`, `?page=`,
      `?perPage=`. Vocabulaires fermés : une valeur hors enum est ignorée. Un `boatId` d'une
      autre organisation est traité comme absent et le filtre renvoyé au front est remis à `0`.
    - Prop `summary` : compteurs par statut calculés sur **tout le périmètre**, pas sur la page —
      ils ne bougent ni au feuilletage ni à la recherche (`retired` compté avec `out_of_service`).
    - Scoping : `boat_engines` n'a pas d'`organizationId`, le service charge d'abord les bateaux
      de l'organisation puis borne la requête par `whereIn('boatId', …)` — pas de jointure, qui
      rendrait `id`, `name` et `updated_at` ambigus dans un `ModelQueryBuilder`.
  - `POST /boats/:boatId/engines` → `BoatEnginesController.storeEngine`
    - Service: `BoatService.createEngine`
  - `GET /boats/:boatId/engines/:engineId/edit` → `BoatEnginesController.editEngine`
    - Page: `inertia/pages/boats/engine_edit.vue`
  - `PUT /boats/:boatId/engines/:engineId` → `BoatEnginesController.updateEngine`
    - Service: `BoatService.updateEngine`
  - `DELETE /boats/:boatId/engines/:engineId` → `BoatEnginesController.destroyEngine`
    - Service: `BoatService.deleteEngine`
- **Sails** (`BoatSailsController`)
  - `POST /boats/:boatId/sails` → `storeSail` (create)
  - `GET /boats/:boatId/sails/:sailId/edit` → `editSail`
    - Page: `inertia/pages/boats/sail_edit.vue`
  - `PUT /boats/:boatId/sails/:sailId` → `updateSail`
  - `DELETE /boats/:boatId/sails/:sailId` → `destroySail`
- **Rig** (`BoatRigController`)
  - `GET /boats/:boatId/rig/edit` → `editRig`
    - Page: `inertia/pages/boats/rig_edit.vue`
  - `PUT /boats/:boatId/rig` → `upsertRig` (create or update)
    - Service: `BoatService.upsertRig`
  - `DELETE /boats/:boatId/rig` → `destroyRig`
    - Service: `BoatService.deleteRig`
- **Dates** : `equipmentDate()` (`app/validators/boat_equipment.ts`) exige une date réelle au format
  `YYYY-MM-DD`. Elle valide `manufacturedAt` (moteur, voile, gréement) et `purchasedAt` (équipement
  générique, équipement de sécurité, pièce moteur). Un champ vide ou absent efface la date.

### Budget

Référence: `app/controllers/budget_controller.ts`, `app/services/budget_service.ts`.

- `GET /boats/:id/budget` (`boats.budget.show`)
  - Controller: `BudgetController.show` (validator `budgetYearValidator` pour `?year=`)
  - Services: `BudgetService.getForBoat`, `BoatPortStayService.listForBoat`, `BoatBudgetEntryService.listForBoat`
  - Page: `inertia/pages/boats/budget.vue`
  - Props: `boat`, `budget` (totaux + mensuel), `year`, `portStays`, `entries`, `canManage`
  - Un document est compté à sa date d'émission (`issued_at`), sinon au jour de sa création **à Paris** (`DOCUMENT_COST_DATE_SQL`, #1369)

### Port stays

Référence: `app/controllers/boat_port_stay_controller.ts`, `app/services/boat_port_stay_service.ts`.

- `POST /boats/:id/port-stays` → `BoatPortStayController.store`
  - Validator: `boatPortStayValidator`
  - Service: `BoatPortStayService.create`
- `DELETE /boats/:id/port-stays/:stayId` → `BoatPortStayController.destroy`
  - Service: `BoatPortStayService.delete`

### Budget entries (dépenses libres)

Référence: `app/controllers/boat_budget_entry_controller.ts`, `app/services/boat_budget_entry_service.ts`.

- `POST /boats/:id/budget/entries` → `BoatBudgetEntryController.store`
  - Validator: `budgetEntryValidator`
  - Service: `BoatBudgetEntryService.create`
  - Catégories: `maintenance | fuel | documents | port | equipment | other`
  - `visibleToOwner` (booléen, faux par défaut) : partage la dépense dans le
    portail propriétaire (#890) ; absente d'une édition, la valeur est conservée
- `DELETE /boats/:id/budget/entries/:entryId` → `BoatBudgetEntryController.destroy`
  - Service: `BoatBudgetEntryService.delete`

### Portail propriétaire (`boat_owner`)

Référence: `app/controllers/boat_owner_portal_controller.ts`,
`app/services/boat_owner_service.ts`, `app/services/owner_portal_service.ts`.

> Le portail interactif (documents, dépenses partagées, incidents, sorties,
> demandes, accord sur un devis, notifications) est décrit dans
> [`owner-portal.md`](./owner-portal.md) (#890). La section ci-dessous garde
> l'historique des props bornées (#781).

- `GET /owner/boats` → `BoatOwnerPortalController.index`
  - Service: `BoatOwnerService.listOwnedBoats` (scoping par le pivot `boat_owners`)
  - Transformer: `toBoatOwnerSummary`
  - Page: `inertia/pages/owner/boats/index.vue`
- `GET /owner/boats/:id` → `BoatOwnerPortalController.show`
  - Services: `BoatOwnerService.getOwnedBoat`, `BoatMaintenanceService.listForBoat`,
    `BoatReservationService.listForBoat`, `BoatOwnerService.listInvoicesForBoat`
  - Transformers: `toBoatOwnerSummary`, `toBoatOwnerMaintenanceEvent`,
    `toBoatReservationRow`, `toInvoiceRow`
  - Page: `inertia/pages/owner/boats/show.vue`

**Les quatre props passent par un transformer, sans exception.** C'est l'écran
où la discipline compte le plus : `boat_owner` est le rôle le moins privilégié
du produit, souvent externe à l'organisation qui exploite la flotte.
`maintenanceEvents` partait en modèles Lucid bruts jusqu'à #781 — donc toute
colonne ajoutée à `boat_maintenance_events` ou `boat_maintenance_parts`
repartait automatiquement chez le propriétaire, `unitPrice` des pièces
compris. `BoatOwnerMaintenanceEventRow` (`shared/types/maintenance.ts`) fixe
désormais les sept champs que la page consomme, et
`tests/functional/organization/boat_owner_portal.spec.ts` les fige.

`BoatMaintenanceService.listForBoat(boat)` ne filtre que sur `boat.id` : **le
cloisonnement est de la responsabilité de l'appelant**. Elle recevait un
`_user` dont elle ne faisait rien ; le paramètre a été retiré plutôt
qu'honoré, un `assertBoatInUserOrg` y casserait le portail (un propriétaire
peut être membre d'une organisation autre que celle portée par son
`user.organizationId`).

## Règles métier notables

### Historiques bornés de la fiche bateau (#1069)

Quatre historiques de la fiche grossissent avec l'âge du bateau : journal de
bord (`navigationLogs`), entretien (`maintenanceEvents`), carburant
(`fuelLogs`) et incidents (`incidents`). Ils ne chargent plus que leurs lignes
**les plus récentes** :

| Liste               | Page par défaut | Paramètre d'URL          | Toujours chargé en plus |
| ------------------- | --------------- | ------------------------ | ----------------------- |
| `navigationLogs`    | 30              | `navigationLogsLimit`    | la sortie en cours      |
| `maintenanceEvents` | 50              | `maintenanceEventsLimit` | —                       |
| `fuelLogs`          | 50              | `fuelLogsLimit`          | —                       |
| `incidents`         | 30              | `incidentsLimit`         | tout incident non clos  |

- **Pourquoi un nombre de lignes et pas une fenêtre de dates.** Le rythme varie
  trop d'un bateau à l'autre (un bateau de location sort tous les jours, un
  bateau privé quelques fois par saison) : une fenêtre laisserait l'onglet —
  et la « dernière intervention » de l'Aperçu — vides pour un bateau peu
  actif. La page de N lignes garde toujours les plus récentes.
- **Fenêtre.** Chaque liste est servie avec une prop `<liste>Window` du même
  groupe différé (`BoatHistoryWindow` dans `shared/types/boat_history.ts`) :
  `limit`, `total` (toutes les lignes du bateau), `hasMore`, `nextLimit`. Le
  carburant y ajoute `totalLiters`, l'entretien `recentEventCount` /
  `recentPartCount` (12 derniers mois) : les en-têtes et compteurs des onglets
  portent sur tout l'historique, pas sur la page chargée. Liste et fenêtre
  sortent d'un seul chargement mémorisé (`BoatShowPageService.historyLoaders`).
- **Remonter dans le temps.** « Afficher plus ancien » (`BoatHistoryWindowBar`)
  fait `router.reload({ only: ['<liste>', '<liste>Window'], data: { <liste>Limit: nextLimit } })` :
  une page de plus à chaque clic, jusqu'à 2 000 lignes. La borne reste dans
  l'URL, donc une mutation qui redirige en arrière garde l'historique déplié.
  Une valeur absente, non entière ou inférieure à une page retombe sur la page
  par défaut (`parseBoatHistoryLimit`).
- **Requêtes.** Par liste : la page (la borne est une sous-requête
  `id IN (… LIMIT n)`, ce qui garde la sortie en cours / les incidents ouverts
  sans changer l'ordre d'affichage) et le total, plus les préchargements
  (équipage, pièces, cibles, photos) — nombre constant quel que soit l'âge du
  bateau (`tests/functional/boats/history_window.spec.ts`).
- **Hors fiche, rien n'est tronqué.** `listForBoat` sans `limit` reste
  l'historique complet pour l'export CSV, le PDF du carnet d'entretien et le
  portail propriétaire ; le copilote passe par ses propres requêtes
  (`NavigationService`, `getHistoryForOrg`), déjà bornées.
- **États des lieux.** Ils ne forment pas un historique par bateau : ils sont
  rattachés à une réservation, au plus un check-out et un check-in (index
  unique `reservation_id, kind`). Rien à borner.

### Statut de disponibilité (#870)

- `boats.status` : `available` (défaut) · `in_maintenance` · `out_of_service` · `sold`
  (`BOAT_STATUSES`, `shared/types/boat_status.ts`), avec `status_reason` et `status_changed_at`.
  Chaque changement écrit une ligne dans `boat_status_changes` (de → vers, motif, auteur, date).
- `PATCH /boats/:id/status` (`boats.status.update`) → `BoatStatusController.update`
  (validator `changeBoatStatusValidator`, policy `BoatPolicy.edit`) → `BoatStatusService.change`.
  Redirection arrière ; même statut = flash `flash.boat.statusUnchanged`.
- Chaque changement produit :
  - une ligne d'audit `boat.status_change` ;
  - l'événement `BoatStatusChanged`, qui notifie les admins (lien `/boats/:id`) et les
    propriétaires (lien `/owner/boats/:id`), jamais l'auteur. La notification est
    `boat.available_again` pour un retour à `available` (hors bateau vendu), sinon
    `boat.status_changed` ; les deux sont poussables.
- `sold` : le bateau sort du quota (`QuotaService.countBoats` l'exclut) et de la liste active.
  Le remettre en service repasse par `assertCanAddBoat`.
- **Indisponibilités calculées** — `BoatAvailabilityService` et le cœur pur
  `shared/helpers/boat_availability.ts` agrègent :
  - un statut immobilisant : fenêtre ouverte depuis `status_changed_at` ;
  - les tâches **ouvertes datées** : de l'échéance, à minuit UTC, sur la durée prévue arrondie
    au jour, une journée par défaut ;
  - les incidents **non clos** de type immobilisant (`IMMOBILIZING_INCIDENT_TYPES` : tout sauf
    `theft_vandalism` et `other`) : fenêtre ouverte depuis la survenue.
- La fiche (`availability`, `statusHistory`) affiche le badge, la modale « Changer le statut »
  avec l'historique et un bandeau d'indisponibilité. La liste affiche une colonne ou un badge.
- L'outil `get_boat` de l'assistant renvoie `availability`, et `list_boats` accepte `status`.

Référence: `app/services/boat_service.ts`.

- Si `propulsionType === 'sailboat'`, alors `mastHeightM` est requis (create + update).

### Catalogue de marques et modèles (#571)

Référence : `app/services/boat_catalog_service.ts`, corpus dans `database/data/boat_catalog/`.

- **La saisie libre reste acceptée, toujours.** `manufacturer` et `model` sont du texte libre sans
  clé étrangère vers le catalogue : une marque absente est enregistrée telle quelle. C'est
  l'invariant du lot, et les valeurs hors catalogue servent de file d'attente d'enrichissement.
- `listBrands({ category })` **priorise** la catégorie choisie, elle ne la filtre jamais : un
  chantier absent de la catégorie doit rester proposé.
- `resolveBrand(freeText)` rapproche une saisie libre d'une marque via son slug puis ses `aliases`
  (normalisation sans accent ni ponctuation), et renvoie `null` hors catalogue. Utilisé à l'édition
  pour charger d'emblée les modèles du constructeur déjà saisi.
- `boats.category` est un vocabulaire fermé (`BOAT_CATEGORIES`), nullable : un bateau sans catégorie
  reste valide. `boats.type`, le champ texte libre historique, reste en base mais n'est plus
  alimenté par le formulaire — une mise à jour ne l'écrase pas.
- Ne pas confondre avec `navigationCategory` (catégorie CE A/B/C/D).

### Batteries et réservoirs (#1037)

`boat_batteries` (`name`, `chemistry` ∈ `BATTERY_CHEMISTRIES`, `capacity_ah`, `nominal_voltage`, `low_voltage_v`, `position`) et `boat_tanks` (`name`, `type` ∈ `TANK_TYPES`, `capacity_l`, `low_level_pct`) appartiennent à un bateau (`Boat.batteries` / `Boat.tanks`, `CASCADE`). Tous les champs sauf le nom sont facultatifs. `instrument_key` (nullable, **unique par bateau**) les relie à Signal K : `<id>` pour une batterie, `<type>.<id>` pour une cuve.

Routes (toutes `BoatPolicy.edit`, réponses par redirection + flash) : `boats.batteries.store|update|destroy`, `boats.batteries.instrumentKey` (`PATCH …/batteries/:batteryId/instrument-key`), et les mêmes pour `boats.tanks.*`. Services `BoatBatteryService` / `BoatTankService` (même patron que `BoatEngineService`), erreurs `BoatBatteryInstrumentKeyTakenError` / `BoatTankInstrumentKeyTakenError`. Props `batteries` / `tanks` de `boats/show`, affichées dans l'onglet Équipements. Le rattachement automatique depuis l'inventaire et les seuils d'alerte liés sont décrits dans `docs/domain/instruments.md` (« Batteries, réservoirs et rattachement automatique »).

### Famille de motorisation (#574)

`boat_engines.family` (nullable, indexée) décrit le couple **moteur + transmission** :
`outboard_2t`, `outboard_4t`, `inboard_diesel_shaft`, `inboard_diesel_saildrive`, `inboard_petrol`,
`sterndrive`, `pod_drive`, `jet`, `electric_outboard`, `electric_inboard`, `hybrid`, `generator`,
`other` (`ENGINE_FAMILIES`). C'est elle, et non `kind`, qui décide de la nomenclature de pièces
détachées — voir `docs/domain/spare-parts.md`.

- **Facultative.** « Je ne sais pas » est une réponse valide : le moteur retombe sur la nomenclature
  générique. Le sélecteur du formulaire est vide par défaut et se pré-remplit — sans jamais écraser
  une saisie — quand un modèle du catalogue est retenu.
- **Déduite à défaut.** `engineFamilyFromSignals()` (`shared/helpers/engine_family.ts`) la déduit de
  `kind`/`fuel`/`strokeType` à la création comme au backfill (migration `1838000000000`). Elle
  renvoie `null` dès que la réponse serait une invention : un `kind` `electric` ne dit pas si le
  moteur est in-bord ou hors-bord. Deux défauts assumés : un hors-bord sans cycle est classé
  4 temps (cas dominant, et les deux familles hors-bord partagent presque toute la nomenclature),
  un in-bord diesel est classé ligne d'arbre (la variante saildrive n'est pas devinable).

### Statut d'un moteur, d'une voile, d'un gréement (#1256)

`status` vaut `operational` (défaut), `in_maintenance`, `out_of_service` ou `retired`
(`equipmentStatuses`, `app/validators/boat_equipment.ts`). Les formulaires d'ajout et de
modification l'enregistrent. Un `status` absent de la requête donne `operational` à la création et
laisse le statut inchangé à la modification. Pour un moteur, le sélecteur de la fiche
(`PATCH /boats/:boatId/engines/:engineId/status`) ne change que ce champ.

### Catalogue de marques et modèles moteurs (#573)

Référence : `app/services/engine_catalog_service.ts`, corpus dans `database/data/engine_catalog/`
(un fichier par famille de motorisation). Miroir du catalogue de bateaux ci-dessus.

- **La saisie libre reste acceptée, toujours.** `boat_engines.brand` et `boat_engines.model` restent
  du texte libre et restent alimentés ; `engine_model_id` n'est qu'un rattachement facultatif
  (nullable, `ON DELETE SET NULL`). Un moteur hors catalogue est parfaitement valide, et retirer un
  modèle du corpus ne fait perdre aucune saisie.
- `ENGINE_CATALOG_FAMILIES` (`shared/types/engine_catalog.ts`) : `outboard_thermal`,
  `outboard_electric`, `inboard_diesel`, `inboard_petrol`, `jet`, `generator`. Vocabulaire
  volontairement grossier — il classe des **gammes de modèles**, qui ne connaissent pas la
  transmission sous laquelle elles seront installées. À ne pas confondre avec `kind`, saisi sur le
  moteur, ni avec `ENGINE_FAMILIES` (#574, `boat_engines.family`), la famille de motorisation qui
  décide de la nomenclature de pièces. `engineFamilyFromCatalogModel()`
  (`shared/helpers/engine_family.ts`) fait le pont, en best-effort.
- `listBrands({ family })` **priorise** la famille, elle ne la filtre jamais.
- `resolveBrand(freeText)` **remplace** l'ancien `resolveSparePartsBrand()` et sa cascade de trois
  `if`. Résolution en deux passes sur le slug, le nom et les `aliases` en base : égalité stricte
  d'abord (seule capable de rattacher un alias qui n'est pas un mot de la saisie, `VP` → Volvo
  Penta), puis groupes de mots consécutifs du plus long au plus court — ce qui retrouve une marque
  noyée dans une saisie plus large (`EVINRUDE 6cv`, `Volvo Penta D2-40`) sans les faux positifs d'un
  `includes` sur un slug court comme `omc`. `Mercury MerCruiser` tombe sur MerCruiser, pas sur
  Mercury. Renvoie `null` hors catalogue.
- `formProps(rawBrandId, freeTextBrand)` assemble les props du formulaire ; à défaut de `brandId`
  dans l'URL, il rapproche la marque déjà saisie pour que la liste des modèles soit utile dès
  l'ouverture.
- **Pièces détachées (#517)** : `resolveBrand()` interroge la base, un composant Vue ne peut pas
  l'appeler. `BoatEngineSparePartsController.engineProps()` expose donc un `catalogBrandSlug` déjà
  résolu, que les écrans traduisent avec le helper pur `sparePartsBrandFromCatalogSlug()` — lequel
  ne fait plus que la **couverture** du corpus de pièces (trois marques). Un `Honda` est bien résolu
  comme marque du catalogue mais renvoie `null` côté pièces : repli sur `GENERIC_RETAILERS` et les
  aides plaque de toutes les marques, comme avant.
- `model_code` est le code de la **plaque signalétique**, jamais une reconstitution : renseigné
  quand le nom commercial en tient lieu (`D2-40`, `3YM30`), vide chez les hors-bord japonais dont le
  préfixe ne se déduit pas du nom.

### Catalogue de marques et modèles d'équipements (#577)

Référence : `app/services/equipment_catalog_service.ts`, corpus dans
`database/data/equipment_catalog/` (un fichier par catégorie d'équipement générique). Décalque du
catalogue moteur ci-dessus, appliqué à `boat_generic_equipment`.

- **La saisie libre reste acceptée, toujours.** `brand` et `model` restent du texte libre et
  restent alimentés ; `equipment_model_id` n'est qu'un rattachement facultatif (nullable,
  `ON DELETE SET NULL`). Un équipement hors catalogue est parfaitement valide.
- Les catégories du catalogue sont celles de l'équipement lui-même
  (`GENERIC_EQUIPMENT_CATEGORIES`, étendu par #577 : `energy`, `comfort`, `plumbing` en plus des
  quatre historiques ; #893 : `other`, la tuile « Autre » de la modale d'ajout) — pas de
  vocabulaire intermédiaire comme les familles moteur. `other` n'a aucune marque dédiée : le
  formulaire liste alors toutes les marques à plat, et une tâche rattachée prend le sujet `other`.
- `listBrands({ category })` **priorise** la catégorie, elle ne la filtre jamais ; une marque peut
  couvrir plusieurs catégories (`equipment_brands.categories`, jsonb).
- `resolveBrand(freeText)` : mêmes deux passes que le catalogue moteur (égalité stricte sur
  slug/nom/alias — `waeco` → Dometic —, puis n-grammes du plus long au plus court — `frigo Indel
Webasto` → Isotherm et non Webasto). Renvoie `null` hors catalogue.
- `formProps(rawBrandId, freeTextBrand)` assemble les props Inertia (`equipmentBrands`,
  `equipmentCatalogBrandId`, `equipmentCatalogModels`), rechargées par
  `router.reload({ only: [...], data: { equipmentBrandId } })` depuis la fiche bateau.
- **Prix et date d'achat** (équipement générique et de sécurité, `equipmentPurchaseFields`) :
  `purchasePrice` va de 0 à 99 999 999,99 avec deux décimales au plus (`decimal(10, 2)`),
  `purchasedAt` est au format `YYYY-MM-DD`. À la modification, un champ vide efface la valeur, un
  champ absent la laisse inchangée. La fiche bateau les sert pour préremplir le formulaire.
- Les **groupes électrogènes** ne sont pas dupliqués ici : ils relèvent du catalogue moteur
  (famille `generator`), un groupe se saisit comme un moteur.
- Seeder `equipment_catalog_seeder.ts` idempotent (`updateOrCreate` sur slug, jamais de `delete`),
  branché sur le déploiement à côté des catalogues bateaux et moteurs.

### Référentiel des voileries et matériau de voile (#578)

Référence : `app/services/sail_loft_service.ts`, corpus dans `database/data/sail_lofts/`. Miroir
simplifié du catalogue d'équipements ci-dessus, appliqué à `boat_sails` — **pas de table de
modèles** : une voile est un produit sur mesure, le référentiel s'arrête à la voilerie.

- **La saisie libre reste acceptée, toujours.** `boat_sails.sailmaker` (colonne neuve : les voiles
  n'avaient aucun champ marque) est du texte libre et reste alimenté ; `sail_loft_id` n'est qu'un
  rattachement facultatif (nullable, `ON DELETE SET NULL`).
- `resolveLoft(freeText)` : mêmes deux passes que les autres catalogues (égalité stricte sur
  slug/nom/alias — `elvstrom` → Elvström Sails, `p&b` → Pinnell & Bax —, puis n-grammes du plus
  long au plus court — `GV North Sails 2021` → North Sails). Renvoie `null` hors référentiel.
- `formProps(sail?)` assemble les props Inertia (`sailLofts`, `sailCatalogLoftId`) posées par
  `BoatShowPageService` (carte Voiles, modale d'ajout) et `BoatSailsController.editSail`,
  lues par `inertia/composables/use_sail_lofts.ts`. Pas de rechargement partiel — pas de modèles
  à charger derrière une voilerie.
- **Matériau** : `boat_sails.material` est un enum `SAIL_MATERIALS` (`shared/types/boat.ts` —
  `dacron`, `laminate`, `hydranet`, `membrane`, `nylon_spi`, `cuben`, `other`), validé par
  `vine…in()` tolérant au vide sur store et update. La migration
  `1843000002000_normalize_boat_sails_material` normalise l'existant via
  `normalizeSailMaterial()` (`shared/helpers/sail_material.ts`, insensible casse/accents, motifs
  du spécifique au générique) ; une valeur non mappable passe à `other` **avec recopie de la
  saisie d'origine dans `notes`** — rien n'est perdu. L'affichage traduit les slugs et replie sur
  la valeur brute (`sailMaterialLabel`).
- **Prix et date d'achat** : `purchasePrice` va de 0 à 99 999 999,99 avec deux décimales au plus
  (`decimal(10, 2)`), `purchasedAt` est au format `YYYY-MM-DD`. Sur
  `PUT /boats/:boatId/sails/:sailId`, un champ vide efface la valeur, un champ absent la laisse
  inchangée. Le formulaire d'édition reçoit `BoatSailFormRow` (`toBoatSailFormRow`).
- Seeder `sail_loft_seeder.ts` idempotent (`updateOrCreate` sur slug, jamais de `delete`),
  branché sur le déploiement à côté des trois autres catalogues.

### Cache des catalogues (#1063)

Les trois référentiels — moteurs (#573), équipements (#577), voileries (#578) — ne sont écrits
que par leurs seeders, mais la fiche bateau relisait leurs listes à chaque affichage. Leurs
**listes complètes** sont maintenant gardées en mémoire du process.

- `app/utils/process_cache.ts` : `ProcessCache<V>` (`remember(key, load)`, TTL de 10 minutes —
  `CATALOG_CACHE_TTL_MS`). La promesse est mise en cache : deux requêtes concurrentes sur un
  cache froid partagent une seule lecture, et une lecture en échec n'est pas retenue.
  Le cache est **borné** (500 entrées par défaut, les périmées partent d'abord puis les plus
  anciennes) parce qu'une clé peut venir de la requête (`?engineBrandId=`), et ses valeurs sont
  **gelées** (`Object.freeze` en profondeur) : un appelant qui modifierait une entrée partagée
  lève une erreur au lieu de la corrompre pour les autres requêtes.
- `app/utils/catalog_caches.ts` : les cinq caches (`engineCatalogCache.brands|models`,
  `equipmentCatalogCache.brands|models`, `sailLoftCache`) et leurs fonctions d'invalidation.
- **Ce qui est mis en cache** : `listBrands()`, `listModels({ brandId })` et `listLofts()` sans
  `q` ni `limit`. Le tri par famille/catégorie se fait sur une copie. **Ce qui ne l'est pas** :
  toute recherche `q`, toute `limit` explicite, et les rapprochements (`resolveBrand`,
  `resolveLoft`, `resolveModelForEngine`, `plateHints`) — ils lisent toujours la base.
- **Invalidation** : au redémarrage du process (donc à chaque déploiement) ; à toute écriture par
  les modèles dans ce process (hooks `afterSave` / `afterDelete` de `EngineBrand`, `EngineModel`,
  `EquipmentBrand`, `EquipmentModel`, `SailLoft` — rejoués au commit quand l'écriture est dans
  une transaction) ; au TTL sinon. Un `db:seed` joué **depuis un
  autre process** sans redémarrer le serveur n'est donc visible qu'au bout de 10 minutes au plus.
- **Pourquoi pas `inertia.optional()`** : les formulaires moteur, équipement et voile lisent
  `engineBrands`, `equipmentBrands` et `sailLofts` dès leur montage (carte de la fiche, modale
  d'ajout). Les rendre optionnelles aurait changé le contrat de props de la page et imposé un
  aller-retour à chaque ouverture de formulaire ; le cache supprime les lectures sans toucher
  au front.
- **Réservé aux référentiels globaux** : une entrée est partagée par toutes les requêtes du
  process. Ne jamais y mettre une donnée d'organisation ou d'utilisateur.
- En test, `tests/bootstrap.ts` vide tous les caches avant chaque test (`clearProcessCaches()`).

### Pavillon et pays (#580)

Référence : `shared/constants/countries.ts`, `shared/helpers/countries.ts`.

- `boats.flagCountry` et `ports.country` partagent un **vocabulaire fermé** : les 249 codes
  ISO 3166-1 alpha-2 de `COUNTRY_CODES`, câblés aux quatre validators via `vine.enum()` et aux
  formulaires via `BaseSelect`. Les deux champs restent nullable.
- Les libellés ne sont **pas** des clés i18n : `countryName(code, locale)` les résout via
  `Intl.DisplayNames` dans la locale de l'app — jamais celle du navigateur, même règle que les
  dates. Une valeur hors liste est rendue **telle quelle**.
- **La liste d'un `<select>` vient du serveur** (#1190) : `countryOptions(i18n.locale)`, servie en
  prop `countryOptions` par `ports/new`, `ports/edit`, `boats/new` et `boats/edit`. Node et le
  navigateur n'ont pas les mêmes données ICU ; reconstruite côté client, la liste ne s'hydrate pas
  et une `<option>` peut garder la `value` d'un pays sous le nom d'un autre.
- **Aucun enregistrement existant n'est bloqué en édition.** La migration
  `1834000000000_normalize_country_codes` normalise ce qu'elle sait (`France`/`FRA` → `FR`,
  `UK`/`Royaume-Uni` → `GB`) et conserve intact ce qu'elle ne sait pas (`Bretagne`). Le champ étant
  nullable, ne pas renvoyer la valeur legacy ne casse rien ; au prochain enregistrement de la fiche
  le select est vide et la valeur part à `null`.
- `normalizeCountryCode()` est la seule logique de rapprochement (alpha-2, alias hors norme,
  alpha-3, puis noms `fr`/`en`) — la migration n'en est qu'un appelant, comme
  `deriveCategoryFromLegacy` pour les catégories.
