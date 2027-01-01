# Données — schéma & relations

Source: `database/schema.ts` (généré automatiquement via migrations).

**Index des clés étrangères (#857).** PostgreSQL ne crée pas d'index sur la
colonne référençante d'une FK. Toute FK du schéma `public` a un index btree
(simple ou composite qui la couvre) — règle dans `docs/dev/contributing.md`,
verrouillée par `tests/integration/db/fk_indexes.spec.ts`. Les tables sans
fiche détaillée ci-dessous (`remember_me_tokens`, `organization_invitations`,
`rental_contracts`, `audit_logs`, `invoice_reminders`, `push_subscriptions`,
`crew_members`, `boat_safety_equipment`, `boat_engine_parts`) suivent la même
règle ; leurs index FK sont nommés `{table}_{column}_idx`.

## Entités

### organizations

- `id`
- `name`, `slug`
- `currency` — devise de travail, code ISO 4217 (string(3), défaut `EUR`, #627) :
  défaut des montants sans devise propre et des nouvelles factures / nouveaux
  tarifs — voir [`docs/domain/currencies.md`](../domain/currencies.md)
- SSO OIDC (#874) : `ssoDomain` (string(253), nullable, **unique** — domaine
  e-mail de l'organisation, en minuscules) et `ssoAutoSignup` (booléen, défaut
  `false` — inscription par domaine au premier login SSO) — voir
  [`docs/domain/auth-acl.md`](../domain/auth-acl.md) « Connexion SSO »
- profil déclaré à l'inscription, nullables (#448) :
  - `type` (`rental` | `school` | `marina` | `private`)
  - `fleetSize` (`1-4` | `5-20` | `21-50` | `51+`)
- compte Stripe connecté pour le paiement en ligne des factures (#876) :
  `stripeConnectAccountId` (nullable, unique), `stripeConnectChargesEnabled`,
  `stripeConnectDetailsSubmitted` (booléens, défaut `false`, recopiés de Stripe) —
  les colonnes de facture associées (`payment_token`, `stripe_*`) sont décrites
  dans [`docs/domain/invoicing.md`](../domain/invoicing.md) §3 — comme les
  avoirs (#877) : `invoices.kind = 'credit_note'`, `status = 'credited'` et la
  FK auto-référente `invoices.credited_invoice_id` (`RESTRICT`)
- relances des factures en retard (#878) : `invoiceRemindersEnabled` (booléen,
  défaut `false`), `invoiceReminderMessage`, `invoiceLatePenaltyNote` (texte
  libre, nullables) — les colonnes `invoices.reminder_count`,
  `last_reminder_tier`, `last_reminder_at`, `reminders_disabled` et la table
  `invoice_reminders` (historique : facture, palier, `automatic`/`manual`,
  `sent`/`skipped`, motif, auteur) sont décrites dans
  [`docs/domain/invoicing.md`](../domain/invoicing.md) §3 et §7 quater
- export comptable (#879) : `accountingSiren` (9 chiffres, nullable — en tête
  du nom du fichier FEC), `accountingSalesAccount` (défaut `706`),
  `accountingVatAccount` (`44571`), `accountingCustomerAccount` (`411`),
  `accountingBankAccount` (`512`) — voir
  [`docs/domain/invoicing.md`](../domain/invoicing.md) §7 quinquies
- politique de double authentification (#884) : `requireTwoFactor` (booléen,
  défaut `false`) et `twoFactorGraceEndsAt` (nullable — fin du délai de grâce,
  `null` = immédiat). Voir [`docs/domain/auth-acl.md`](../domain/auth-acl.md)
- `deletionRequestedAt` (nullable, index partiel, #886) — suppression demandée
  par un admin : l'organisation reste récupérable 30 jours, puis
  `PurgeDeletedOrganizations` la purge (Stripe, Cloudinary, bateaux, puis la
  ligne et ses `CASCADE`). Voir [`docs/domain/auth-acl.md`](../domain/auth-acl.md)

### users

- `id`
- `email` — unique, **toujours en minuscules** (#1114) : contrainte `users_email_lowercase`
  (`check (email = lower(email))`), normalisation par le hook `User.normalizeEmail` et par les
  validators (`normalizeEmail()`, `shared/helpers/email.ts`). Une recherche par adresse compare avec
  `=` après normalisation, jamais `lower(email)` (qui ignorerait l'index unique).
- `password` (non sérialisé)
- `fullName`
- `organizationId` (nullable)
- `isPlatformAdmin` (boolean, défaut `false`, non sérialisé, #1104) — accès au
  back-office plateforme `/admin/*`, à ne pas confondre avec le rôle `admin`
  d'une organisation. Posé par la seule commande `admin:grant`, remis à `false`
  à l'anonymisation. Doc : `docs/domain/auth-acl.md` « Back-office plateforme ».
- `lastLoginAt` (nullable, indexé : comptage des utilisateurs actifs du back-office, #1121)
- `sessionsValidAfter` (nullable, non sérialisé, #763) — toute session ouverte
  **avant** cet instant est révoquée par `RevokedSessionMiddleware`. Daté à la
  réinitialisation du mot de passe et au changement depuis les réglages.
  `null` = aucune révocation, l'état de tous les comptes avant la migration.
  Avec `SESSION_DRIVER=cookie` les sessions ne sont pas listables côté
  serveur : le discriminant doit être porté par l'utilisateur
- `suspendedAt` (nullable, non sérialisé, #1135) — compte suspendu par un admin
  plateforme. Renseignée, elle bloque toute connexion (mot de passe, second
  facteur, SSO, remember-me) et `RevokedSessionMiddleware` coupe la session en
  cours. Posée et retirée par le seul back-office (`AdminUserSupportService`),
  jamais par un validateur ni un `merge()`. Doc : `docs/domain/auth-acl.md`
  « Actions de support sur un compte »
- double authentification (#884), toutes non sérialisées :
  - `twoFactorSecret` (texte nullable) — secret TOTP **chiffré** avec
    `ENCRYPTION_KEY` (`DataEncryptionService`, comme les clés BYOK #786). Posé
    dès le début de l'activation
  - `twoFactorConfirmedAt` (nullable) — la 2FA n'est active qu'une fois
    renseigné (`User.hasTwoFactorEnabled`)
  - `twoFactorLastUsedStep` (bigint nullable) — dernier pas TOTP accepté ; un
    code d'un pas inférieur ou égal est refusé (anti-rejeu)
- `notifyNewLogin` (booléen, défaut `true`, #885) — e-mail « nouvelle connexion »
  quand le compte est ouvert depuis un appareil jamais vu ; réglable depuis
  `/settings/me`
- rapports de flotte par e-mail (#871), booléens nullables — `null` = défaut du
  rôle (les admins les reçoivent, les autres membres non) :
  - `weeklyDigestEmail` — synthèse hebdomadaire du lundi
  - `monthlyReportEmail` — rapport mensuel du 1er (PDF joint, admins sur plan
    qui ouvre `/reports`)
- `lifecycleEmails` — conseils et relances par e-mail (#1318), booléen non nul,
  `true` par défaut ; coupé par `/settings/notifications` ou par le lien de l'e-mail ;
  couvre aussi les bateaux et ports incomplets (#1317)
- `deadlineReminderEmail` — rappels d'échéance par e-mail (#1317) : tâches, documents,
  certifications, envoyés aux admins ; booléen non nul, `true` par défaut
- préférences d'interface, nullables — retombent sur le cookie puis sur un défaut :
  - `locale` (`en` | `fr`, #414)
  - `theme` (`system` | `light` | `dark`, #416)
  - `dashboard_layout` (jsonb nullable) — disposition personnalisée du tableau de bord (`shared/types/dashboard_layout.ts` : `version`, `order.main`, `order.side`, `hidden`) ; `null` = disposition par défaut
- suppression du compte en libre-service (#886), nullables, index partiel sur
  les demandes en attente :
  - `deletionRequestedAt` — demande de suppression ; une reconnexion dans les
    14 jours l'annule
  - `anonymizedAt` — compte purgé par `PurgeDeletedAccounts`. La ligne est
    gardée, vidée de ses données personnelles (e-mail
    `deleted-user-<id>@deleted.invalid`) : plusieurs `created_by` vers `users`
    sont en `CASCADE` et emporteraient l'historique de la flotte
- réglages transverses des notifications (#888) :
  - `notificationTimezone` (string 64, défaut `Europe/Paris`) — fuseau IANA du
    navigateur à l'enregistrement des préférences ; règle les heures calmes et
    l'heure du résumé
  - `notificationQuietHours` (booléen, défaut `false`) — pas de push de 22h à 7h
  - `notificationEmailDigest` (booléen, défaut `false`) — e-mails de
    notification non urgents regroupés en un résumé quotidien à 8h

### boats

- `id`
- `organizationId`
- identité: `name`, `registrationNumber`, `category` (enum `BOAT_CATEGORIES`, nullable, indexée)
- identité historique: `type` — texte libre conservé pour les bateaux antérieurs à #571, plus
  alimenté par le formulaire ni affiché ; seul le backfill de la migration le relit
- propulsion/specs: `propulsionType`, `lengthM`, `beamM`, `draftM`, `mastHeightM`
- matériaux: `hullMaterial`
- construction: `yearBuilt`, `manufacturer`, `model` — `manufacturedAt`, doublon de `yearBuilt`, a été supprimé (#1176) ; moteurs, voiles et gréement gardent le leur
- réglementaire: `flagCountry` (code ISO 3166-1 alpha-2, vocabulaire `COUNTRY_CODES`, nullable —
  cf. #580), `navigationCategory`, `hullIdentificationNumber`, `francisationNumber`, `maxPersons`
- armement: `armamentZone` (`basic | coastal | semi_offshore | offshore`, nullable — cf. #582)
- disponibilité (#870): `status` (`available | in_maintenance | out_of_service | sold`, défaut
  `available`, CHECK, indexé), `statusReason` (text nullable), `statusChangedAt` (timestamptz nullable)
- corbeille (#858): `deletedAt` (timestamptz nullable, index partiel `WHERE deleted_at IS NOT NULL`).
  `NULL` = bateau actif. Le scope Lucid exclut les lignes renseignées ; la purge physique attend
  30 jours (`BOAT_TRASH_RETENTION_DAYS`)
- réservation en ligne (#881): `publicBookingEnabled` (bool, défaut `false`), `publicBookingSlug`
  (varchar 80 nullable, unique avec `organizationId`) — segment d'URL de `/book/:orgSlug/:boatSlug`,
  dérivé du nom à la première ouverture puis figé

`category` ne doit pas être confondue avec `navigationCategory` (catégorie CE A/B/C/D).

`armamentZone` non plus : `navigationCategory` est la **catégorie de conception CE** (ce que la
coque encaisse), `armamentZone` la **distance d'un abri** déclarée par l'utilisateur, seule
grandeur sur laquelle raisonne la Division 240. Un bateau de catégorie CE B peut naviguer en zone
`basic`, et inversement. Colonne nullable sans valeur par défaut : sans zone déclarée, aucun
contrôle de conformité n'est effectué (cf. `docs/domain/safety-compliance.md`).

`flagCountry` et `ports.country` partagent le même vocabulaire fermé (`shared/constants/countries.ts`).
La migration `1834000000000_normalize_country_codes` a normalisé l'existant en best-effort et
**conserve les valeurs non mappables** : la colonne peut donc encore porter du texte libre
historique, que l'affichage rend brut. Les largeurs de colonnes n'ont pas été rétrécies pour cette
raison.

### boat_status_changes

Historique des changements de statut d'un bateau (#870) : `boatId` (FK `boats`, CASCADE, indexé),
`organizationId` (FK `organizations`, CASCADE, indexé), `fromStatus`, `toStatus`, `reason` (text
nullable), `userId` (FK `users`, SET NULL, indexé), `createdAt`. Pas de `updatedAt` : une ligne
n'est jamais modifiée.

### boat_brands

Référentiel global du catalogue de bateaux (#571), sans `organizationId` : alimenté par
`database/seeders/boat_catalog_seeder.ts` et corrigé par un admin plateforme depuis `/admin/catalogs`
(#1362), jamais par les clients. Il en va de même des six tables de catalogue qui suivent.

- `id`
- `slug` (unique, **stable à vie** — jamais renommé)
- `name` (nom commercial officiel, accents compris — jamais traduit), `country`
- `categories` (`jsonb`) — une marque peut couvrir plusieurs catégories
- `aliases` (`jsonb`) — orthographes et anciens noms, base de `BoatCatalogService.resolveBrand()`
- `foundedYear`, `discontinuedYear`, `isActive`
- `adminEditedAt` (nullable) — écrite depuis `/admin/catalogs` (#1362) : la date posée,
  les seeders de catalogue ne réécrivent plus la ligne
- timestamps

### boat_models

- `id`, `boatBrandId` (FK `boat_brands`, `onDelete cascade`)
- `slug` (unique par marque, stable à vie), `name`
- `category` — un modèle appartient à **une seule** catégorie
- `lengthM`, `productionStartYear`, `productionEndYear` — renseignés seulement quand la valeur est
  certaine ; les gammes discontinuées sont conservées
- `aliases` (`jsonb`)
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- timestamps

### engine_brands

Référentiel global du catalogue moteur (#573), sans `organizationId` : alimenté par
`database/seeders/engine_catalog_seeder.ts`, jamais par les clients. Miroir de `boat_brands`.

- `id`
- `slug` (unique, **stable à vie** — jamais renommé)
- `name` (nom commercial officiel, casse comprise — jamais traduit), `country`
- `families` (`jsonb`) — un motoriste peut couvrir plusieurs familles (Volvo Penta : diesel et
  essence)
- `aliases` (`jsonb`) — orthographes et anciens noms (`volvo`, `VP`), base de
  `EngineCatalogService.resolveBrand()`
- `isActive`
- `plateLocationKey`, `plateExampleKey` (nullables) — clés i18n de l'aide « où trouver la plaque
  signalétique » (#575). Elles remplacent le tableau statique `ENGINE_PLATE_HINTS`, qui ne couvrait
  que trois marques ; une marque sans aide n'apparaît simplement pas dans la liste
- `referencePattern` (`jsonb`, nullable) — motif de décodage des références constructeur (#575) :
  `{ template, fallbackModelCode, modelCodePattern, explanationKey }`. Seule une marque qui en
  déclare un affiche la carte « décoder une référence » ; c'est la généralisation du cas Yamaha,
  qui était codé en dur dans `yamahaReferenceExample()`
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- timestamps

### engine_models

- `id`, `engineBrandId` (FK `engine_brands`, `onDelete cascade`)
- `slug` (unique par marque, stable à vie), `name`
- `modelCode` — le code de la **plaque signalétique** (`D2-40`, `6E0`), jamais une reconstitution ;
  vide chez les hors-bord japonais, dont le préfixe ne se déduit pas du nom commercial
- `family` — un modèle appartient à **une seule** famille
- `powerHp`, `displacementCc`, `cylinders`, `strokeType`, `fuel` — servent au pré-remplissage non
  destructif du formulaire moteur, renseignés seulement quand la valeur est certaine
- `productionStartYear`, `productionEndYear` — les gammes discontinuées sont conservées
- `aliases` (`jsonb`)
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- timestamps

### engine_part_references

Références constructeur rattachées à un couple (modèle du catalogue, pièce) — #575. Table globale,
alimentée par `engine_catalog_seeder` depuis `database/data/engine_catalog/part_references.ts`.

- `id`, `engineModelId` (FK `engine_models`, `onDelete cascade`)
- `partKey` (string 64) — même vocabulaire que le panier (`ALL_SPARE_PART_KEYS`)
- `reference` (string 64) — la référence constructeur
- `sourceLabel` (string 120, **NOT NULL**) — d'où vient la référence. Le `NOT NULL` est le cœur de
  l'issue : c'est la traduction en contrainte de schéma du critère d'acceptation de #517, « aucune
  référence n'est affichée sans indication de sa source ». Une référence sans source ne peut pas
  entrer en base, donc ne peut pas s'afficher
- `sourceUrl` (`text`, nullable) — lien vérifiable quand il existe
- `verifiedAt` (`date`, nullable) — dernière vérification ; vide = jamais revérifiée, et l'écran le
  dit explicitement au lieu de présenter l'entrée comme certaine
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- `createdAt`, `updatedAt`
- unique `(engine_model_id, part_key)`, index sur `engine_model_id`

### equipment_brands

Référentiel global du catalogue d'équipements génériques (#577), sans `organizationId` : alimenté
par `database/seeders/equipment_catalog_seeder.ts`, jamais par les clients. Miroir de
`engine_brands`.

- `id`
- `slug` (unique, **stable à vie** — jamais renommé)
- `name` (nom commercial officiel, casse comprise — jamais traduit), `country`
- `categories` (`jsonb`) — une marque peut couvrir plusieurs catégories d'équipement (Lewmar :
  mouillage et accastillage, Quick : mouillage, électricité et plomberie). Le vocabulaire est celui
  de `boat_generic_equipment.category` (`GENERIC_EQUIPMENT_CATEGORIES`)
- `aliases` (`jsonb`) — orthographes et anciens noms (`waeco`, `autohelm`), base de
  `EquipmentCatalogService.resolveBrand()`
- `isActive`
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- timestamps

### equipment_models

- `id`, `equipmentBrandId` (FK `equipment_brands`, `onDelete cascade`)
- `slug` (unique par marque, stable à vie), `name`
- `category` — un modèle appartient à **une seule** catégorie
- `productionStartYear`, `productionEndYear` — les gammes discontinuées sont conservées,
  renseignés seulement quand la date est certaine
- `aliases` (`jsonb`)
- `adminEditedAt` (nullable) — voir `boat_brands` (#1362)
- timestamps

### sail_lofts

Référentiel global des voileries (#578), sans `organizationId` : alimenté par
`database/seeders/sail_loft_seeder.ts`, jamais par les utilisateurs. Miroir simplifié de
`equipment_brands` — **pas de table de modèles** : une voile est un produit sur mesure.

- `id`
- `slug` (unique, **stable à vie** — jamais renommé)
- `name` (nom commercial officiel, casse et accents compris — jamais traduit), `country`
- `aliases` (`jsonb`) — orthographes et anciens noms (`elvstrom`, `incidences`, `p&b`), base de
  `SailLoftService.resolveLoft()`
- `isActive`
- timestamps

### boat_generic_equipment

Équipements génériques d'un bateau (électronique, électricité, mouillage, pont, énergie, confort,
plomberie).

- `id`, `boatId` (FK `boats`, `onDelete cascade`, indexé)
- `category` — `GENERIC_EQUIPMENT_CATEGORIES` (#577 : `navigation`, `electrical`, `anchoring`,
  `deck`, `energy`, `comfort`, `plumbing` ; #893 : `other`, catégorie fourre-tout de la tuile
  « Autre »). Colonne `string` sans contrainte CHECK : la liste est tenue par le validator
- `name`, `brand`, `model` (texte libre), `quantity`, `status` (`ok | to_check | to_replace`),
  `notes`
- `equipmentModelId` (FK `equipment_models`, **nullable**, `onDelete set null`) — rattachement au
  catalogue (#577). `brand` et `model` restent alimentés et font foi : c'est le repli texte libre,
  un équipement hors catalogue est parfaitement valide
- `purchasePrice`, `purchasedAt`
- timestamps

### boat_engines

- `id`, `boatId`
- `instrumentKey` (string 40, **nullable**, unique `(boatId, instrumentKey)`) — `<id>` Signal K du moteur (`propulsion.<id>.runTime`, #991) ; `instrumentRunTimeS` (integer, nullable) — base du dernier `runTime` synchronisé, en secondes
- `kind`, `status`
- `family` (string 40, **nullable**, indexée) — famille de motorisation (#574), moteur **et**
  transmission (`outboard_2t`, `inboard_diesel_saildrive`, `sterndrive`…). C'est elle qui décide de
  la nomenclature de pièces détachées ; un moteur sans famille retombe sur les ensembles génériques
- détails: `fuel`, `strokeType`, `brand`, `model`, `serialNumber`, `notes`
- `engineModelId` (FK `engine_models`, **nullable**, `onDelete set null`) — rattachement au
  catalogue (#573). `brand` et `model` restent alimentés et font foi : c'est le repli texte libre,
  un moteur hors catalogue est parfaitement valide
- puissance: `powerHp`, `powerKw`
- `hours` (total courant), `installHours` (référence figée à la création)
- `manufacturedAt`

### boat_sails

- `id`, `boatId`
- `sailType`
- `areaM2`, `reefPoints`
- `material` — enum `SAIL_MATERIALS` (#578) : les valeurs libres historiques ont été normalisées
  par migration best-effort, le résidu non mappable est passé en `other` avec la saisie d'origine
  recopiée dans `notes`
- `sailmaker` — voilerie en texte libre (#578), **source de vérité**, jamais contrainte par le
  référentiel
- `sailLoftId` (FK `sail_lofts`, nullable, `onDelete set null`) — rattachement facultatif au
  référentiel
- `status`, `notes`
- `purchasePrice`, `purchasedAt`
- `manufacturedAt`

### boat_rigs

- `id`, `boatId`
- `rigType`
- `mastCount`, `spreaders`
- `manufacturedAt`

### boat_maintenance_events (historique)

- `id`, `boatId` (indexé)
- `organizationId` (NOT NULL, FK, indexé) — dénormalisé depuis le bateau (#855)
- `subject`: `boat | engine | sail | rig`
- `performedAt`
- `title`, `notes`
- cibles optionnelles:
  - `boatEngineId` (indexé), `engineCaption`
  - `boatSailId` (indexé), `sailCaption`
  - `boatRigId` (indexé)
- `dueAt` (présent au schéma; usage fonctionnel à confirmer par l’historique de migrations)

### boat_maintenance_parts

- `id`, `maintenanceEventId` (indexé)
- `name`, `quantity`, `notes`

### boat_maintenance_tasks (planifié)

- `id`, `boatId`
- `organizationId` (NOT NULL, FK, indexé) — dénormalisé depuis le bateau (#855)
- `subject`: `boat | engine | sail | rig`
- `status`: `open | done`
- cibles optionnelles:
  - `boatEngineId` (indexé), `boatSailId` (indexé), `boatRigId` (indexé), `boatSafetyEquipmentId`, `boatGenericEquipmentId`
- `boatIncidentId` (FK `boat_incidents` nullable, SET NULL, indexé) — incident à l'origine de la tâche (#815) ; supprimer l'incident conserve la tâche
- contenu: `title`, `notes`
- planification:
  - `dueAt` (date)
  - `dueEngineHours` (int)
  - `postponedCount` (int, défaut 0) — nombre de reports de l'échéance, incrémenté quand `dueAt` ou `dueEngineHours` recule via `PATCH …/maintenance-tasks/:taskId` (#867)
- ordre de travail (#868) :
  - `assigneeId` (FK `users` nullable, SET NULL, indexé) — membre à qui la tâche est confiée ; `assignedAt` (timestamptz)
  - `providerName` (string 200, nullable) — prestataire externe en texte libre
  - `estimatedCost` / `actualCost` (decimal 10,2, nullable) — prévu, puis réel saisi à la clôture
  - `estimatedDurationMinutes` / `actualDurationMinutes` (int, nullable)
- portail propriétaire (#890) :
  - `requestedByOwnerId` (FK `users` nullable, SET NULL) — la tâche est née d'une demande du propriétaire ; index `(boat_id, requested_by_owner_id)`
  - `ownerApprovalStatus` (string 20, nullable) : `pending | approved | rejected` — accord du propriétaire sur un coût prévu ≥ 500 €
  - `ownerApprovalDecidedAt` (timestamptz, nullable), `ownerApprovalDecidedBy` (FK `users` nullable, SET NULL, indexée)
- complétion:
  - `doneAt`
- index `(boat_id, status)` (`boat_maintenance_tasks_boat_status_idx`, #832) — comptage exact des tâches urgentes et « tâches réalisées 30 j » du tableau de bord
  - `doneEngineHours`
  - `lastDoneEngineHours`
- récurrence:
  - `recurrenceIntervalMonths`
  - `recurrenceIntervalEngineHours`

### boat_maintenance_sheets (fiches guidées)

- `id`, `boatId` (indexé)
- `type` (contrainte CHECK) : `entretien | montage | hivernage | dehivernage | atelier | moteur_saison | carenage | catamaran | semi_rigide` — les quatre derniers ajoutés par #583
- `status`: `in_progress | completed`
- `title`, `notes`
- `performedAt` (date)

### boat_maintenance_sheet_items

- `id`, `boatMaintenanceSheetId` (indexé)
- `label` — texte copié du corpus dans la locale de l'utilisateur à l'instanciation (#583)
- `templateKey` (**nullable**, varchar 64) — clé stable du corpus (`hivernage.drain_engine`…, cf. `shared/constants/maintenance/maintenance_sheet_content.ts`) ; `null` pour les fiches antérieures à #583 (pas de backfill)
- `position` (ordre d'affichage)
- `isDone`, `notes`

### boat_equipment_actions

- `id`, `boatId`, `organizationId` (indexé)
- `actionType`: `to_buy | to_replace | to_repair`
- `status`: `pending | ordered | done | cancelled`
- `label` (requis)
- `notes` (nullable)
- `estimatedCost`, `actualCost` (decimal 10,2, nullable)
- référence polymorphe: `equipmentType` (`generic | safety | engine | sail | rig`), `equipmentId`
- `inspectionId` (FK `boat_inspections` nullable, SET NULL, indexé) — renseigné quand l'action a été levée depuis un état des lieux (#311) ; supprimer l'inspection ne détruit pas l'action
- `boatIncidentId` (FK `boat_incidents` nullable, SET NULL, indexé) — renseigné quand l'action a été levée depuis un incident (#815) ; supprimer l'incident ne détruit pas l'action
- `createdBy` (FK users, indexé)
- `resolvedAt` (timestamp nullable, auto-positionné au passage à `done`)

### boat_incidents

- `id`, `boatId` (indexé), `organizationId`
- `occurredAt` (timestamp, indexé), `type` (CHECK : `grounding | flooding | rigging_failure | engine_failure | collision | fire | theft_vandalism | other`), `location` (nullable), `description`
- `insuranceClaimed` (bool), `insuranceClaimRef` (nullable)
- `status` (CHECK : `open | in_progress | closed`, indexé), `closedAt` (nullable) ; index composite `(organization_id, status)` (`boat_incidents_org_status_idx`, #832) pour la liste « À traiter » du tableau de bord
- `createdBy` (FK `users` nullable, SET NULL, indexé) — qui a déclaré l'incident (#816), posé par `BoatIncidentService.createForBoat` sur la déclaration manuelle comme sur celle du copilote ; `null` pour les lignes antérieures ou un compte supprimé
- cible optionnelle (#813), **au plus une** des six FK nullables `SET NULL` : `boatEngineId`, `boatSailId`, `boatRigId`, `boatSafetyEquipmentId`, `boatGenericEquipmentId`, `boatEnginePartId` — supprimer l'équipement conserve l'incident, rattaché au bateau entier
- photos (#814) : lignes `media` avec `entity_type = 'boat_incident'`, purgées avec l'incident et avec le bateau
- suites (#815) : référencé par `boat_maintenance_tasks.boat_incident_id` et `boat_equipment_actions.boat_incident_id` (SET NULL)

### boat_documents

Papiers d'un bateau (assurance, francisation, permis…) — onglet « Documents » de la fiche bateau, ligne « À traiter » du tableau de bord quand l'échéance approche.

- `id`, `boatId` (CASCADE, indexé), `organizationId` (CASCADE)
- `type` (enum : `francisation | insurance | navigation_permit | radio_license | safety_inspection | tonnage | ce_certificate | crew_role | other`), `customTypeLabel` (nullable, pour `other`)
- `referenceNumber`, `issuer`, `notes` (nullables)
- `issuedAt` (date, nullable), `expiresAt` (date, nullable, indexée) — statut `valid | expiring_soon | expired` dérivé par `shared/helpers/boat_document.ts` (`documentStatusFor`, fenêtre `BOAT_DOCUMENT_EXPIRY_WARNING_DAYS` = 30 j)
- `cost` (decimal 10,2, nullable) — poste « documents » du budget
- `mediaId` (FK `media` nullable, SET NULL, indexé) — le PDF joint
- index composite `(organization_id, expires_at)` (`boat_documents_org_expires_idx`, #832) pour les documents à échéance du tableau de bord
- `createdAt`, `updatedAt`

### media

Fichiers Cloudinary polymorphes (`entity_type`, `entity_id`).

- `organizationId` (nullable, FK, indexé) — dénormalisé depuis l'entité pointée (#855). Reste nul si l'entité n'a pas d'organisation (avatar d'un compte sans org).
- `uploadedById` (nullable, FK `users` SET NULL, indexé)

### boat_port_stays

- `id`, `boatId` (indexé)
- `portName`
- `startedAt` (date), `endedAt` (date, nullable)
- `cost` (decimal 10,2, nullable)
- `notes` (nullable)

### spots — champs d'exploitation (#891)

Les colonnes historiques (`name`, `description`, `pontoonId` **ou** `mouillageId`, `organizationId`)
sont décrites dans `docs/domain/ports-and-marina.md`. Ajouts de #891, tous facultatifs :

- `lengthM`, `beamM` (decimal 6,2), `draftM` (decimal 5,2) — dimensions maximales accueillies
- `kind` : `annual | seasonal | visitor | technical` (défaut `annual`, contrainte `chk_spots_kind`)
- `status` : `available | reserved | out_of_service` (défaut `available`, `chk_spots_status`) —
  **statut saisi** ; « occupée » se déduit d'un bateau amarré (`boats.spotId`) ou d'une escale
  `arrived`, il ne se stocke pas
- `dailyRate`, `monthlyRate`, `annualRate` (decimal 10,2, nullable)
- `notes` (text, nullable)

### marina_stays (#891)

Escale sur une place : un bateau de la flotte **ou** un visiteur décrit en ligne. À ne pas confondre
avec `boat_port_stays` (dépense d'escale saisie par un plaisancier, port en texte libre).

- `id`, `organizationId` (FK cascade, indexé), `portId` (FK cascade, indexé avec `arrivalOn`)
- `spotId` (FK `spots` cascade, indexé avec `status`)
- `boatId` (FK `boats` SET NULL, nullable, indexé) — bateau de la flotte
- `clientId` (FK `clients` SET NULL, nullable, indexé) — client à facturer
- `visitorName`, `visitorLengthM` (decimal 6,2), `visitorRegistration`, `visitorContact` — visiteur
  (contrainte `chk_marina_stays_guest` : `boatId` ou `visitorName`)
- `arrivalOn`, `departureOn` (date, `chk_marina_stays_dates` : départ > arrivée) — nuitées =
  différence en jours, le jour du départ ne compte pas
- `status` : `expected | arrived | departed | invoiced | cancelled` (défaut `expected`)
- `nightlyRate` (decimal 10,2, défaut 0) — figé à la création (saisi, sinon `spots.dailyRate`)
- `services` (jsonb, défaut `[]`) — lignes `{ label, quantity, unitPrice }` reprises sur la facture
- `invoiceId` (FK `invoices` SET NULL, nullable, indexé) — posé avec `status = 'invoiced'`
- `notes` (nullable)

### mooring_contracts (#891)

- `id`, `organizationId` (FK cascade, indexé), `portId` (FK cascade, indexé)
- `spotId` (FK `spots` cascade, indexé avec `status`) — un seul contrat `active` par place (règle
  applicative)
- `clientId` (FK `clients` SET NULL, nullable, indexé — requis à la création), `boatId` (FK `boats`
  SET NULL, nullable, indexé)
- `startsOn` (date), `endsOn` (date, nullable, **inclus** ; `chk_mooring_contracts_dates`)
- `periodicity` : `monthly | quarterly | annual`, `amount` (decimal 10,2, HT par échéance)
- `nextInvoiceOn` (date, nullable) — prochaine échéance ; `null` une fois le contrat terminé ou
  résilié. Indexé avec `status` pour le job `GenerateMooringContractInvoices`
- `status` : `active | terminated`
- `lastInvoiceId` (FK `invoices` SET NULL, nullable, indexé) — non nul = le contrat ne se supprime
  plus, il se résilie
- `notes` (nullable)

### suppliers (#892)

- `id`, `organizationId` (FK cascade, indexé), `name` (string 150)
- `contactName`, `email`, `phone` (nullables), `leadTimeDays` (int, nullable), `notes`

### inventory_items (#892)

Article du stock central de l'organisation. `quantity` n'est écrite que par
`InventoryService.recordMovement` : elle vaut toujours la somme du journal.

- `id`, `organizationId` (FK cascade, indexé avec `name`)
- `name` (string 200), `reference` (string 100, nullable)
- `unit` : `unit | liter | meter | kit | box` (défaut `unit`, `chk_inventory_items_unit`)
- `quantity` (decimal 12,2, défaut 0 — peut devenir négative), `minQuantity` (decimal 12,2,
  nullable — seuil d'alerte, stock bas si `quantity <= minQuantity`)
- `location` (string 150, nullable), `averageCost` (decimal 12,2, nullable — prix moyen pondéré)
- `supplierId` (FK `suppliers` SET NULL, nullable, indexé) — fournisseur habituel, `notes`

### inventory_movements (#892)

- `id`, `organizationId` (FK cascade, indexé), `inventoryItemId` (FK cascade, indexé avec
  `occurredAt`)
- `quantity` (decimal 12,2, signée, `chk_inventory_movements_quantity` : jamais 0)
- `reason` : `purchase | consumption | adjustment | return`
- `unitCost` (decimal 12,2, nullable) — entrée valorisée
- `maintenanceEventId` (FK `boat_maintenance_events` SET NULL, nullable, indexé) — sortie d'un
  entretien, ou retour à sa suppression
- `purchaseOrderId` (FK `purchase_orders` SET NULL, nullable, indexé) — réception
- `userId` (FK `users` SET NULL, nullable, indexé), `note`, `occurredAt`, `createdAt`

### purchase_orders (#892)

- `id`, `organizationId` (FK cascade), `number` (int, **unique par organisation**, séquentiel)
- `supplierId` (FK `suppliers` **RESTRICT**, indexé) — un fournisseur commandé ne se supprime pas
- `boatId` (FK `boats` SET NULL, nullable, indexé) — bateau d'affectation : la réception inscrit
  le total au budget de ce bateau
- `status` : `draft | sent | received | cancelled` (indexé avec `organizationId`)
- `orderedOn` (date, nullable), `receivedAt` (timestamp, nullable)
- `budgetEntryId` (FK `boat_budget_entries` SET NULL, nullable, indexé) — dépense écrite à la
  réception
- `createdBy` (FK `users` SET NULL, nullable, indexé), `notes`

### purchase_order_lines (#892)

- `id`, `purchaseOrderId` (FK cascade, indexé), `inventoryItemId` (FK `inventory_items`
  **RESTRICT**, indexé)
- `quantity` (decimal 12,2, `> 0`), `unitCost` (decimal 12,2, HT, défaut 0)

`boat_engine_parts` gagne `inventoryItemId` (FK `inventory_items` SET NULL, nullable, indexé) :
reliée, la pièce lit son stock dans l'article. Son `stock` local est conservé tel quel.

### boat_position_history

Deux natures de ligne dans une même table, distinguées par `kind` (#722). À ne pas confondre avec
`boat_port_stays`, qui est une saisie libre de séjour (`portName`, `cost`), sans lien avec la marina.

- `id`, `boatId`
- `kind` : `berth` | `position` — **la nature de la ligne**, défaut `position`, indexée avec `boatId`
- séjour à quai (`kind='berth'`) : `spotId` (FK `spots`, `SET NULL`)
- point de position (`kind='position'`) : `latitude` / `longitude` (decimal 10,7), `speedKnots`
  (decimal 5,2), `headingDegrees`, `source` (`manual | ais | gps`, défaut `manual`)
- `startedAt`, `endedAt` (nullable) — `endedAt IS NULL` = ligne en cours
- `notes` (nullable)

Les deux natures partagent la convention de ligne ouverte mais **pas** la clôture : celle-ci passe
par `BoatPositionHistory.closeOpenOfKind(boatId, kind)` et ne balaie que sa propre nature. Un bateau
amarré qui émet des positions a donc deux lignes ouvertes, une par nature. `boats.spotId` reste la
source de vérité de l'amarrage — détail dans `docs/domain/ports-and-marina.md`.

### boat_instrument_sources (#988)

Le serveur Signal K d'un bateau. Une ligne par bateau et par `kind` (unique `(boat_id, kind)`, `kind = 'signalk'`).

- `id`, `boatId` (FK `boats`, `CASCADE`, indexée), `organizationId` (FK `organizations`, `CASCADE`, indexée — sert `OrgScopedPolicy`)
- `baseUrl` — **origine** `https?://hôte[:port]`, sans chemin ni identifiants (`normalizeInstrumentBaseUrl`) : c'est aussi la valeur réinjectée dans la CSP
- `tokenEncrypted` (texte nullable, **non sérialisé**) — jeton Signal K chiffré par `DataEncryptionService`
- `vesselContext` (défaut `vessels.self`), `enabled` (défaut `true`)
- `lastSeenAt` (dernier lot reçu), `lastError` (nullable)
- `ingestTokenHash` (string 64, nullable, **unique**, **non sérialisé**) — sha256 du jeton d'ingestion du plugin Signal K (#994) ; `ingestTokenIssuedAt` (timestamptz nullable) — date d'émission du jeton en cours

### boat_telemetry_samples (#988)

Append-only. Un échantillon par chemin Signal K et par fenêtre d'agrégation du client.

- `id` (bigint), `boatId` (FK `CASCADE`), `sourceId` (FK `boat_instrument_sources`, `CASCADE`)
- `path` (string 96, liste blanche `INSTRUMENT_PATH_CATALOG`), `recordedAt` (timestamptz, horloge du client)
- `value` (numeric 14,4, nullable — **unités SI** telles qu'émises par Signal K ; revient en chaîne de `pg`), `valueJson` (jsonb nullable — position, alarmes)
- `createdAt`
- unique `(source_id, path, recorded_at)` : le rejeu d'un lot est ignoré (`ON CONFLICT DO NOTHING`) ; index `(boat_id, path, recorded_at DESC)` pour « dernière valeur par chemin »

### boat_ais_sightings (#1009)

Cibles AIS relevées par les instruments (navires tiers : MMSI, nom, position). Append-only, rétention courte (`AIS_SIGHTING_RETENTION_DAYS`, purge par `PurgeTelemetrySamples`).

- `boat_id` → `boats` (cascade), `source_id` → `boat_instrument_sources` (cascade), `mmsi` (9), `recorded_at` (horloge du client)
- `name`, `latitude`/`longitude` (`numeric(9,6)`), `sog_ms`, `cog_rad`, `ship_type`, `ship_type_name`, `cpa_m`, `tcpa_s`, `created_at`
- Unique `(source_id, mmsi, recorded_at)` ; index `(boat_id, recorded_at)`

### boat_instrument_devices (#1036)

Inventaire des appareils du bus (NMEA 2000, NMEA 0183) annoncés par la boîte / le plugin Signal K. Un appareil = une ligne par source ; l'état complet envoyé par le plugin est reflété (absent du lot → `goneAt`).

- `id`, `sourceId` (FK `boat_instrument_sources`, `CASCADE`), `deviceId` (string 64, empreinte posée par le plugin) — **unique `(sourceId, deviceId)`**
- `label` (120), `manufacturer`, `model`, `serialNumber`, `function` (120, nullables) ; `serialNumber` n'est jamais sérialisé vers le navigateur
- `bus` (`n2k` | `nmea0183` | `other`), `address` (entier, nullable), `paths` (jsonb, tableau de chemins du catalogue, `[]` par défaut)
- `firstSeenAt`, `lastSeenAt`, `goneAt` (nullable : posé à la première absence, effacé au retour), `createdAt`, `updatedAt`

### boat_batteries (#1037)

Batteries d'un bateau.

- `id`, `boatId` (FK `boats`, `CASCADE`), `name` (120)
- `instrumentKey` (40, nullable) — `<id>` de `electrical.batteries.<id>.*` ; **unique `(boatId, instrumentKey)`**
- `chemistry` (16, nullable : `lead_acid`, `agm`, `gel`, `lithium`, `other`), `capacityAh` (entier), `nominalVoltage` (decimal 5,1), `lowVoltageV` (decimal 5,2, seuil d'alerte), nullables
- `position` (entier, 0 par défaut), `createdAt`, `updatedAt`

### boat_tanks (#1037)

Réservoirs d'un bateau.

- `id`, `boatId` (FK `boats`, `CASCADE`), `name` (120), `type` (24, ∈ `TANK_TYPES` : `fuel`, `freshWater`, `wasteWater`, `blackWater`, `liveWell`, `lubrication`, `ballast`, `gas`)
- `instrumentKey` (40, nullable) — `<type>.<id>` de `tanks.<type>.<id>.*` ; **unique `(boatId, instrumentKey)`**
- `capacityL` (entier), `lowLevelPct` (entier, seuil d'alerte), nullables
- `createdAt`, `updatedAt`

`boat_instrument_alert_rules` gagne `batteryId` / `tankId` (FK `boat_batteries` / `boat_tanks`, nullables, `CASCADE`) : la règle liée au seuil d'un équipement.

### instrument_pairings (#1032)

Appairage par code d'un boîtier Signal K (D11). Créé **sans compte** par le boîtier, rattaché ensuite par un admin. Aucun secret en clair : seules les empreintes des deux codes sont stockées, le jeton d'ingestion n'est jamais écrit ici (généré à la livraison).

- `id`, `deviceCodeHash` (string 64, unique, sha256), `userCodeHash` (string 64, unique, HMAC-SHA256 clé `APP_KEY`)
- `deviceLabel` (80), `hardwareKind` (40), `pluginVersion` (40) — nullables, déclarés par le boîtier
- `boatId` (FK `boats`, `CASCADE`, nullable), `organizationId` (FK `organizations`, `CASCADE`, nullable), `claimedByUserId` (FK `users`, `SET NULL`, nullable) — chacune indexée — nuls tant que non rattaché
- `expiresAt` (indexée ; 10 min, repoussée de 5 min au rattachement), `approvedAt`, `consumedAt` (jeton livré — plus rien n'est livré après)
- `createdAt`, `updatedAt` ; purge quotidienne des lignes expirées

### auth_access_tokens (#873)

Jetons de l'API publique v1, portés par l'organisation (`DbAccessTokensProvider` d'`@adonisjs/auth`, `Organization.accessTokens`). Seul le hash du secret est stocké.

- `id`, `tokenableId` (FK `organizations`, `CASCADE`), `type` (`organization_api_token`), `name`, `hash`, `abilities` (JSON texte des portées `read:*`)
- `createdByUserId` (FK `users`, `SET NULL`, nullable) — admin qui a créé le jeton
- `createdAt`, `updatedAt`, `lastUsedAt` (mis à jour à chaque vérification), `expiresAt` (nullable = sans expiration)
- Index `(tokenable_id, type)`. Révoquer = supprimer la ligne.

### boat_instrument_alert_rules (#993)

Règle de seuil définie par un admin sur un chemin numérique. Unique `(boat_id, path, operator)`.

- `id`, `boatId` (FK `boats`, `CASCADE`, indexée), `organizationId` (FK `organizations`, `CASCADE`, indexée)
- `path` (string 96, chemin concret du catalogue, numérique), `operator` (`lt` | `gt`)
- `threshold`, `hysteresis` (numeric 14,4, **unités SI** — chaînes côté Lucid), `severity` (`warning` | `critical`, défaut `warning`), `enabled` (défaut `true`)
- `createdAt`, `updatedAt`

### boat_instrument_alerts (#993)

Alerte ouverte (`clearedAt` null) ou levée (historique). Index unique partiel `(boat_id, rule_key, path) WHERE cleared_at IS NULL` : une seule alerte ouverte par règle et par chemin.

- `id`, `boatId` (FK `CASCADE`), `organizationId` (FK `CASCADE`, indexée), `ruleId` (FK `boat_instrument_alert_rules`, `CASCADE`, nullable — null pour une règle intégrée)
- `ruleKey` (string 60 : `rule:<id>` ou `builtin:<clé>`), `path` (string 96), `severity` (`warning` | `critical`)
- `openedAt`, `clearedAt` (nullable), `lastValue` (numeric 14,4 nullable, SI), `message` (string 255 nullable — message d'une alarme Signal K)
- `createdAt`, `updatedAt` ; index `(boat_id, opened_at)`

### boat_budget_entries

- `id`, `boatId` (indexé)
- `amount` (decimal 10,2)
- `date` (date)
- `label`
- `category` : `maintenance | fuel | documents | port | equipment | other`
- `description` (nullable)
- `visibleToOwner` (bool, défaut `false`) — dépense partagée dans le portail propriétaire (#890) ; interne par défaut

### contact_messages

Messages du formulaire de contact public (`POST /contact`, #450). L'expéditeur n'est pas authentifié : aucun lien vers `organizations`, ni vers `users` hors l'admin qui traite le message.

- `id` (uuid)
- `subject` : `demo | pricing | migration | technical | partnership | other`
- `firstName`, `lastName`
- `email`
- `organization` (nullable)
- `fleetSize` (`1-4` | `5-20` | `20+`, nullable)
- `message` (text)
- `locale` (`fr` par défaut)
- `ipAddress` (nullable — renseigné pour tracer le throttle)
- `status` (#1136) : `new | handled | archived` (défaut `new`, contrainte `contact_messages_status_check`, index) — traitement au back-office plateforme
- `handledAt` (timestamptz, nullable) — première clôture (traité ou archivé) ; remis à `null` quand on rouvre
- `handledBy` (FK `users`, nullable, `ON DELETE SET NULL`) — admin plateforme qui a clos le message
- `createdAt`
- index sur `email`, `created_at`, `status` et `handled_by`
- **rétention 24 mois** (#775) — voir « Rétention des données personnelles » plus bas

### ai_analyses

Résultats de génération de l'assistant IA : suggestions de flotte (dashboard), suggestions par bateau et diagnostic de panne moteur (#516). Une ligne par génération — l'UI n'affiche que la plus récente et l'historique sert d'archive.

- `id`
- `userId`, `organizationId` (nullable — l'org scope les lectures depuis #H-01)
- `boatId` (nullable — `null` pour une analyse de flotte)
- `boatEngineId` (nullable, FK `boat_engines` cascade — renseigné pour un `engine_diagnosis`, #516)
- `kind` : `fleet_analysis | boat_suggestions | engine_diagnosis`
- `locale` (`fr` par défaut, #460) — langue dans laquelle les suggestions ont été rédigées. Le texte étant produit librement par le modèle, il est intraduisible après coup : les lectures filtrent dessus pour ne jamais servir des suggestions françaises à une UI anglaise (et inversement)
- `responseText` (JSON sérialisé : `[{ "text": "…" }]` pour les suggestions ; objet `{ summary, recommendedSheet, causes[], nextStep }` pour un `engine_diagnosis`)
- `contextHash` (nullable) — empreinte du contexte des suggestions (#1346, voir `docs/domain/ai-suggestions.md`)
- `createdAt`
- index sur `(organization_id, kind)`, `(organization_id, kind, locale)` et `(boat_engine_id, kind, locale)`

### ai_token_usages

Compteur mensuel de tokens Mistral par organisation, adossé au plafond du plan
(`PLAN_LIMITS[plan].aiTokensPerMonth` — 1 000 000 pour `pro`, illimité pour
`enterprise`). Une ligne par organisation et par mois, créée à la volée.

- `id`
- `organizationId` (FK `organizations` cascade)
- `month` (`yyyy-MM`)
- `tokensUsed` — consommation **réelle**, émargée après chaque appel par
  `recordUsage()`, **payée par la clé de l'app**. C'est la seule colonne que lisent `getUsage()`, les
  statistiques et les seuils de notification (80 %, 100 %)
- `reservedTokens` (#776) — tokens **réservés le temps d'un appel en vol**,
  puis relâchés. C'est ce qui rend le plafond opposable pendant un appel
  Mistral, et donc entre processus : la vérification est un upsert
  conditionnel (`… WHERE tokens_used + reserved_tokens + N <= limite`) dont le
  zéro-ligne-affectée signifie « plafond atteint ». Colonne distincte à
  dessein, pour qu'une réservation ne déclenche pas d'alerte de seuil
- `byokTokensUsed` (#1132) — tokens payés par la clé BYOK de l'organisation
  (le copilote, seule feature ouverte au BYOK), émargés par
  `recordByokUsage()`. Mesurés pour le back-office, mais ni le quota ni les
  seuils de notification ne les lisent : `tokensUsed` ne compte plus que les
  tokens payés par la clé de l'app
- `createdAt`, `updatedAt`
- unique sur `(organization_id, month)` — la clé du `ON CONFLICT`

### ai_feature_token_usages

Ventilation par feature IA des compteurs d'`ai_token_usages` (#1346), écrite dans
la même instruction SQL. Lue par le seul back-office (`/admin/ai-usage`), jamais
par le quota.

- `id`
- `organizationId` (FK `organizations` cascade)
- `month` (`yyyy-MM`)
- `feature` — valeur d'`AI_FEATURES` (`shared/types/ai.ts`)
- `tokensUsed`, `byokTokensUsed` — comme dans `ai_token_usages`
- `createdAt`, `updatedAt`
- unique sur `(organization_id, month, feature)` ; index sur `(month, feature)`

### ai_diagnosis_conversations

Conversations du chat IA public de diagnostic de panne (#602), le tunnel d'acquisition accessible sans compte. `userId`/`organizationId` nullables : une conversation anonyme n'a ni l'un ni l'autre (la propriété passe par la session) ; FK en `SET NULL` pour que les lignes survivent à la suppression du compte — elles portent le suivi des coûts. Le plafond « 2 conversations à vie » d'un plan `starter` est un simple `count(*)` sur `organization_id` : la ligne EST le compteur.

- `id`
- `token` (12 hex, unique — identifiant opaque exposé dans les routes, pattern `simulator_shares`)
- `userId` (nullable, FK `users` SET NULL, indexé)
- `organizationId` (nullable, FK `organizations` SET NULL, indexé)
- `locale`
- `status` : `active | completed` (une conversation `completed` est verrouillée)
- `context` (jsonb nullable — type moteur, marque, heures saisis librement au 1er message, aucune entité)
- `messages` (jsonb — fil `AiChatMessage[]` affiché tel quel)
- `result` (jsonb nullable — diagnostic final `{ summary, causes[], nextStep }`, rempli à la complétion)
- `tokensUsed` (cumul des tokens Mistral de la conversation, **y compris anonyme** — les plans avec IA émargent en plus à `ai_token_usages`)
- `createdAt`, `updatedAt`

### ai_part_search_conversations

Conversations du chat IA de recherche de références de pièces par numéro de série (#634). Calquée sur `ai_diagnosis_conversations` : fil en blob JSON, pas de table de messages ; FK en `SET NULL` pour que les lignes survivent à la suppression du compte, du moteur ou du modèle — elles portent le suivi des coûts.

La table sert **deux entrées** qui se distinguent par `boat_engine_id` :

- **chat connecté** (Phase 1, `boat_engine_id` non null) : réservé aux plans avec IA (`canUseAI`), la propriété se prouve par le couple (`user_id`, `boat_engine_id`) ;
- **chat public marketing** (Phase 2, `boat_engine_id` **null**) : ouvert aux anonymes — `user_id`/`organization_id` null, la propriété passe par la liste de tokens en session (`publicPartSearchTokens`), qui est aussi le compteur du plafond « 2 conversations à vie ». Pour un plan `starter`, le même plafond est un `count(*)` sur `organization_id` + `boat_engine_id IS NULL` : la ligne EST le compteur. Tous les accès publics filtrent `whereNull('boat_engine_id')`, dans les deux sens.

- `id`
- `token` (12 hex, unique — identifiant opaque exposé dans les routes)
- `userId` (nullable, FK `users` SET NULL, indexé)
- `organizationId` (nullable, FK `organizations` SET NULL, indexé)
- `boatEngineId` (nullable, FK `boat_engines` SET NULL, indexé)
- `identifiedEngineModelId` (nullable, FK `engine_models` SET NULL, indexé) — modèle du catalogue identifié, au court-circuit (moteur déjà résolu, #573) ou au fil de la conversation (numéro de série interprété)
- `locale`
- `status` : `active | completed` (une conversation `completed` est verrouillée)
- `phase` : `engine | part` — l'aiguillage du prompt système à chaque tour (identification du modèle, puis choix de la pièce)
- `context` (jsonb nullable — **snapshot** du moteur à la création : marque, modèle, serial, slug catalogue, famille, `identificationFailed`)
- `messages` (jsonb — fil `AiChatMessage[]` affiché tel quel)
- `result` (jsonb nullable — `{ partKey, reference }` : la référence vient **exclusivement** de `engine_part_references` avec sa source, jamais du texte du modèle)
- `tokensUsed` (cumul des tokens Mistral, émargé en plus à `ai_token_usages`)
- `createdAt`, `updatedAt`

### boat_engine_repair_cart_items

Liste de réparation du parcours « identification des pièces détachées » (#517) : les pièces repérées sur les vues éclatées s'accumulent par moteur, avec la référence relevée par l'utilisateur, puis s'exportent en CSV.

- `id`
- `boatEngineId` (FK `boat_engines` cascade)
- `partKey` (string 64) — clé stable d'une pièce du catalogue statique (`shared/constants/spare_parts/`, `<ensemble>.<slug>` ou `unreferenced.<slug>`), jamais renommée : #574 en a inséré 58 sans en renommer aucune
- `quantity` (défaut 1 — un ré-ajout de la même pièce incrémente, plafond 99)
- `reference` (nullable) — référence constructeur : **pré-remplie** depuis `engine_part_references`
  quand le couple (modèle, pièce) en a une (#575), sinon relevée par l'utilisateur sur la vue
  éclatée. Modifiable dans les deux cas — le catalogue assiste la saisie, il ne la contraint pas
- `createdAt`, `updatedAt`
- unique `(boat_engine_id, part_key)`, index sur `boat_engine_id`

### crew_certifications

Titres de navigation d'un équipier (`crew_members`). Le vocabulaire de `type` est **partagé** avec les permis clients — source unique `shared/types/navigation_title.ts` (#585).

- `id`
- `crewMemberId` (FK `crew_members` cascade, indexé)
- `type` — `coastal_permit` | `offshore_permit` | `inland_permit` | `captain_200` | `vhf` | `crr` | `stcw_basic` | `stcw_proficiency` | `medical_certificate` | `first_aid` | `other` (contrainte CHECK)
- `referenceNumber` (nullable)
- `expiresAt` (nullable, indexé) — le formulaire propose une date d'après `shared/helpers/navigation_title.ts` (médical 2 ans, STCW 5 ans) sans jamais écraser une saisie
- `createdAt`, `updatedAt`

### boat_reservation_crew_members

Équipiers affectés à une réservation (#883, module Location).

- `id`
- `boatReservationId` (FK `boat_reservations` cascade), `crewMemberId` (FK `crew_members` cascade, indexé), unicité du couple
- `role` — `skipper` | `crew` | `instructor`
- `notes` (nullable)
- `reminderSentAt` (nullable) — rappel J-1 envoyé, une seule fois par affectation
- `createdAt`, `updatedAt`

### crew_unavailabilities

Indisponibilités d'un équipier (#883) : congés, autre embarquement. Une affectation qui recoupe l'un de ces jours est refusée.

- `id`
- `crewMemberId` (FK `crew_members` cascade, indexé)
- `startsOn`, `endsOn` (dates, bornes **incluses**)
- `reason` (nullable, 255)
- `createdAt`, `updatedAt`

### clients

Fiches CRM (module `crm_invoicing`).

- `id`, `organizationId`
- identité : `firstName`, `lastName`, `email`, `phone`, `address`
- `navigationPermitNumber` (nullable)
- `navigationPermitType` (nullable, colonne texte libre validée côté VineJS) — mêmes valeurs que `crew_certifications.type`, plus `none` (#585). Les valeurs historiques `coastal`, `offshore`, `inland` restent acceptées et affichées, mais ne sont plus proposées à la saisie
- `status` (`active` | `inactive` | `blacklisted`)
- `notes`, `gdprConsentAt`, `anonymizedAt` (#276)
- `createdAt`, `updatedAt`

### boat_reservations

- `id`, `boatId`, `organizationId`, `clientId` (nullable, SET NULL)
- `status` (`option` | `confirmed` | `cancelled`)
- `type` (**nullable**, contrainte CHECK) — `bareboat` | `skippered` | `day_charter` | `cabin` | `other` (#585). Les réservations antérieures restent sans type et s'affichent sans badge
- période : `startsAt`, `endsAt`
- contrainte d'exclusion `boat_reservations_no_confirmed_overlap` (#1180, extension `btree_gist`) : deux `confirmed` d'un même bateau ne peuvent pas se chevaucher (`tstzrange(starts_at, ends_at, '[)')`)
- instantané client : `clientName`, `clientEmail`, `clientPhone`
- `notes`, `totalPrice`
- paiement (#875) : `depositAmount` (acompte attendu, nullable), `depositPaidAt`, `balancePaidAt`, `paidAmount` (decimal, défaut 0), `paymentStatus` (`unpaid` | `deposit_paid` | `paid` | `refunded`, CHECK, défaut `unpaid`), `paymentMethod` (`transfer` | `card` | `cash` | `check`, nullable, CHECK)
- caution (#875) : `securityDepositAmount` (copiée de `boat_pricing.depositAmount` à la confirmation), `securityDepositStatus` (`none` | `held` | `released` | `retained`, CHECK, défaut `none`), `securityDepositRetainedAmount`, `securityDepositNote`
- `icalSequence` (int, défaut 0) : `SEQUENCE` du `VEVENT` exporté (#880), incrémenté quand les dates, le statut ou le nom du client changent
- `source` (varchar 20, défaut `internal`) : `internal` (saisie par l'équipe) ou `public` (demande de la page de réservation en ligne, #881) ; index `(source, status, created_at)` pour la purge des demandes non abouties à 30 jours
- `requestLocale` (varchar 5, nullable) : langue de la demande publique, celle des e-mails envoyés au client (#881)
- `createdAt`, `updatedAt`

### boat_inspections

États des lieux d'une réservation (check-out au départ, check-in au retour). Voir `docs/domain/inspections.md`.

- `id`, `reservationId` (FK `boat_reservations` cascade), `organizationId` (FK cascade, indexé)
- `kind` : `checkout | checkin` (contrainte CHECK) — unique `(reservation_id, kind)` : un seul état des lieux de chaque type par réservation
- `performedAt` (timestamp)
- `fuelLevel` (int 0–100, nullable), `engineHours` (decimal 6,2, nullable)
- `notes` (text nullable) — le constat hors-checklist
- `lockedAt` (timestamptz nullable) — signature des deux parties (#889) : l'inspection est figée
- `lockedById` (FK `users` nullable, SET NULL, indexée) — l'agent qui a fait signer
- `pdfMediaId` (FK `media` nullable, SET NULL, indexée) — PDF signé archivé au moment de la signature
- `sentAt` (timestamptz nullable) — dernier envoi du PDF signé au client
- `createdAt`, `updatedAt`

### boat_inspection_signatures

Tracés manuscrits de l'état des lieux signé (#889). Voir `docs/domain/inspections.md`, section « État des lieux signé ».

- `id`
- `boatInspectionId` (FK `boat_inspections` cascade)
- `role` (string 10) : `client | staff`
- `signerName` (string 120) — nom saisi pour le client, nom du compte pour l'agent
- `image` (bytea) — PNG du tracé ; jamais envoyé au frontend
- `signedAt`, `createdAt`
- unique `(boat_inspection_id, role)`

### boat_inspection_items

Constats structurés de la checklist d'état des lieux (#584). Le contenu des points de contrôle vit dans le corpus statique `shared/constants/inspections/inspection_checklist_content.ts` (clés stables jamais renommées, ciblage par catégorie de bateau #571) — la table ne persiste que les constats, sur le modèle de `boat_engine_diagnostic_checks`.

- `id`
- `boatInspectionId` (FK `boat_inspections` cascade)
- `itemKey` (string 64) — clé stable d'un point du corpus (`<section>.<slug>`), validée contre le corpus côté service
- `state` : `ok | remark | damage` (contrainte CHECK) — l'absence de ligne signifie « non contrôlé »
- `note` (text nullable) — obligatoire côté validation quand `state` vaut `remark` ou `damage`, effacée au retour à `ok`
- `createdAt`, `updatedAt`
- unique `(boat_inspection_id, item_key)`, index sur `boat_inspection_id`

### boat_fuel_logs

- `id`, `boatId` (indexé), `organizationId` (indexé), `boatEngineId` (nullable, SET NULL, indexé)
- `fueledAt` (indexé), `quantityLiters`, `pricePerLiter`, `totalCost`, `engineHoursAtFueling`
- `fuelType` (**nullable**, contrainte CHECK) — `diesel` | `essence` | `electric` | `other`, même vocabulaire que `boat_engines.fuel` (#585). Pré-rempli d'après le moteur choisi, modifiable — indispensable en bi-motorisation (in-bord diesel + hors-bord essence). Exporté en CSV (colonne `carburant`, vide pour l'historique)
- `supplier`, `notes`
- `createdAt`, `updatedAt`

### navigation_logs

Une ligne = une **sortie** (trip) du journal de bord — doc de domaine : `docs/domain/navigation-logs.md`.

- `id`, `boatId` (CASCADE), `organizationId` (CASCADE)
- `status` — `in_progress` | `completed` ; **index partiel `one_in_progress_per_boat`** (#182) : une seule sortie en cours par bateau, garanti côté base ; index composite `(organization_id, status)` (`navigation_logs_org_status_idx`, #832) pour « En mer maintenant » et les KPI 30 j du tableau de bord
- `departedAt` (indexé), `arrivedAt` (nullable)
- `departurePortId` / `arrivalPortId` (FK → ports, SET NULL, indexés) + `departurePortName` / `arrivalPortName` (nom libre)
- `distanceNm`, `engineHoursStart`, `engineHoursEnd`, `fuelConsumedLiters`
- `windForceBeaufort` (0–12), `seaState` (`calm`…`very_rough`), `crewCount`, `notes`
- `createdAt`, `updatedAt`

### navigation_log_crew

Pivot équipage d'une sortie (#101, IDOR scellé en #157).

- `navigationLogId` + `crewMemberId` (CASCADE), unicité du couple
- `role` — `skipper` | `crew` | `passenger`

### navigation_log_entries

Une ligne = un **point de log** consigné en cours de sortie (rafale GPS au tap → COG/SOG).

- `source` (string 20, NOT NULL, défaut `manual`) — `manual` ou `instruments` (point posé par la synchro Signal K, #991)
- `id`, `navigationLogId` (CASCADE), `organizationId` (CASCADE, indexé)
- `recordedAt` (index composite `(navigationLogId, recordedAt)`)
- `latitude` / `longitude` (nullables — point sans GPS possible, toujours fournis ensemble), `gpsAccuracyM`
- `cogDeg` (0–359, **null si vitesse quasi nulle** — mouillage), `sogKn`
- `sailConfig`, `note`
- `twdDeg`, `twaDeg`, `weatherSnapshot` (jsonb) — **réservés à l'itération météo GRIB**, jamais écrits aujourd'hui
- `createdAt`, `updatedAt`

### email_verification_tokens

Jetons de vérification d'adresse (#768) — doc de domaine : `docs/domain/auth-acl.md`.

Même moule que `password_reset_tokens` : jeton en clair envoyé par e-mail,
**hash SHA-256 stocké**, expiration. `email` n'est pas une clé étrangère vers
`users` — le lien se fait par l'adresse, et une adresse peut avoir un jeton en
vol sans que la ligne `users` bouge.

- `id`
- `email` (indexé)
- `token` (hash SHA-256, unique, `serializeAs: null`)
- `expiresAt` (indexé) — 24 h, `EMAIL_VERIFICATION_TOKEN_TTL_HOURS`
- `createdAt`

Un seul jeton en vol par adresse : émettre en invalide les précédents.
`EmailVerificationService.createToken()` balaye aussi les jetons expirés de
toute la table — une inscription ou un renvoi, pas une lecture chaude, donc le
moment le moins cher pour le faire sans cron.

`users.email_verified_at` (nullable) porte la date de vérification. Les comptes
antérieurs à #768 sont marqués vérifiés par la migration : pas une preuve
rétroactive, mais le seul choix qui ne casse pas des comptes en service derrière
une garde qu'ils n'ont jamais eu l'occasion de franchir.

### feature_flags

État **global** d'un feature flag (#1104) — doc de domaine : `docs/domain/auth-acl.md`
« Back-office plateforme et feature flags ». Une ligne n'existe que si un admin
plateforme a tranché : sans ligne, c'est le défaut déclaré dans le code
(`shared/constants/feature_flags.ts`) qui s'applique.

- `flag` (PK, texte 64) — clé du flag. Pas de contrainte vers une liste : une clé
  retirée du code est ignorée à la lecture
- `enabled`
- `updatedBy` (FK `users`, `SET NULL`, indexé) — dernier admin plateforme ayant changé l'état
- `createdAt`, `updatedAt`

### feature_flag_overrides

Exception d'**organisation** pour un flag (#1104), prioritaire sur l'état global.
Elle peut ouvrir (« forcé actif », qui survit à une coupure globale) ou fermer.

- `id`
- `flag` — clé du flag ; **unique avec `organizationId`**
- `organizationId` (FK `organizations`, `CASCADE`, indexé)
- `enabled`
- `updatedBy` (FK `users`, `SET NULL`, indexé)
- `createdAt`, `updatedAt`

### organization_ai_quota_overrides

Surcharge temporaire du quota IA d'une organisation (#1140), posée depuis la
fiche `/admin/organizations/:id` — doc de domaine : `docs/domain/ai-token-quota.md`.
Remplace le plafond mensuel du plan jusqu'à `expiresAt`. Une ligne expirée est
ignorée à la lecture (pas de job de nettoyage).

- `id`
- `organizationId` (FK `organizations`, `CASCADE`, **unique**) — une surcharge au plus
- `tokensPerMonth` (bigint, `CHECK > 0`) — plafond mensuel qui remplace celui du plan
- `expiresAt` (timestamptz, obligatoire) — fin de la surcharge
- `createdBy` (FK `users`, `SET NULL`, indexé) — admin plateforme qui l'a posée
- `createdAt`, `updatedAt`

### platform_announcements (#1364)

Annonces affichées en bandeau dans l'app connectée. État (à venir, en cours, terminée) calculé à la lecture.

- `kind` — `maintenance` ou `feature`
- `audience` — `all`, `starter`, `pro` ou `enterprise`, comparé à `organizations.plan`
- `message_fr`, `message_en` — texte simple, 280 caractères
- `starts_at` (inclus), `ends_at` (exclu, indexé) — contrainte `platform_announcements_dates_check` : `ends_at > starts_at`
- `created_at`, `updated_at` — `updated_at` identifie la version : la modifier réaffiche le bandeau

### platform_admin_actions

Journal des actions des admins plateforme (#1127) — doc de domaine :
`docs/domain/auth-acl.md` « Journal des actions admin ». Toute écriture du
back-office y laisse une entrée, dans sa propre transaction. Distinct
d'`audit_logs`, que les clients lisent : celui-ci ne sort que par `/admin/actions`.

- `id`
- `adminUserId` (indexé) — auteur. **Pas de clé étrangère** : l'entrée survit à
  la suppression du compte
- `action` (texte 64, indexé) — une valeur de `PLATFORM_ADMIN_ACTIONS`
  (`shared/types/admin.ts`)
- `targetType` (texte 32) — une valeur de `PLATFORM_ADMIN_TARGET_TYPES`
- `targetId` (texte 64) — clé de flag, id ou uuid de la cible (id du compte
  pour une cible `user`, #1135)
- `organizationId` (nullable, indexé) — organisation concernée, **sans clé
  étrangère** pour la même raison
- `metadata` (jsonb) — `{ before, after }`, `null` pour une valeur absente ;
  `userId` (membre promu) et `expiresAt` (fin de surcharge) pour les actions
  sur une organisation (#1140) ; `count` (lignes) pour un export (#1335)
- `ipAddress` (nullable) — IP de la requête de l'admin
- `createdAt` (indexé)

### user_sso_identities

Identités SSO Google / Microsoft liées à un compte (#874) — doc de domaine :
`docs/domain/auth-acl.md` « Connexion SSO ».

- `id`
- `userId` (FK `users`, `CASCADE`, indexé)
- `provider` (`google` | `microsoft`)
- `subject` — identifiant stable chez l'IdP (`sub` Google, `tid:oid` Microsoft) ;
  **unique avec `provider`**
- `email` (nullable) — instantané de la dernière connexion, jamais une clé
- `lastLoginAt` (nullable), `createdAt`, `updatedAt`

### two_factor_recovery_codes

Codes de secours de la double authentification (#884) — doc de domaine :
`docs/domain/auth-acl.md`.

- `id`
- `userId` (FK `users`, `CASCADE`, indexé)
- `codeHash` (SHA-256 du code normalisé — minuscules, sans tiret ni espace ;
  `serializeAs: null`)
- `usedAt` (nullable) — usage unique : la consommation est un `UPDATE`
  conditionnel sur `used_at IS NULL`
- `createdAt`

Huit codes par utilisateur, remplacés en bloc à chaque régénération et
supprimés à la désactivation. Le code en clair n'est montré qu'une fois.

### user_sessions

Registre des sessions authentifiées (#885) — doc de domaine :
`docs/domain/auth-acl.md`. Le contenu des sessions reste dans le store de
`SESSION_DRIVER` (cookie en production) : cette table ne sert qu'à les lister et
à en révoquer une.

- `id` (UUID, clé primaire posée par l'application) — porté par la session
  (`authSessionRecordId`)
- `userId` (FK `users`, `CASCADE`)
- `rememberMeTokenId` (FK `remember_me_tokens` nullable, `SET NULL`, indexé) —
  le remember-me émis avec la session ; reporté sur le nouveau jeton quand le
  guard le recycle (`TrackedRememberMeTokensProvider`)
- `ipAddress` (varchar 45, nullable), `userAgent` (varchar 512, nullable) —
  rafraîchis avec `lastSeenAt`
- `createdAt`, `lastSeenAt` — `lastSeenAt` réécrit au plus toutes les 15 min
- `revokedAt` (nullable) — révocation depuis la liste, « déconnecter partout »,
  déconnexion ou révocation globale (#763). La ligne est gardée : elle sert à
  reconnaître un appareil déjà vu

Index `(user_id, revoked_at)`. Les lignes inactives depuis plus de 90 jours
(`SESSION_RETENTION_DAYS`) sont purgées par `PurgeExpiredTokens`.

### pending_imports

Une ligne = l'**import CSV en attente de confirmation** d'un utilisateur (#774)
— doc de domaine : `docs/domain/csv-import-export.md`.

- `id`, `userId` (CASCADE, **unique**), `boatId` (CASCADE, indexé, **nullable**
  depuis #872 : `NULL` pour un import de flotte, `boats` ou `clients`)
- `organizationId` (CASCADE, indexé, nullable) — organisation contre laquelle
  l'aperçu a vérifié doublons et plafond (#872). Le `confirm` et le job
  refusent l'import si le demandeur en a changé depuis ; `NULL` seulement pour
  une attente antérieure à la colonne
- `type` — varchar(32), le type d'import : `maintenance`, `expenses`, `boats`
  ou `clients` (`CSV_IMPORT_TYPES`)
- `rows` (jsonb) — les lignes validées, `MaintenanceImportRow[]`,
  `ExpenseImportRow[]`, `BoatImportRow[]` ou `ClientImportRow[]` selon `type`
  (les doublons n'y entrent pas), bornées à `CSV_IMPORT_MAX_ROWS`
- `status` — varchar(32), défaut `awaiting_confirmation` ; `queued` une fois
  confirmé au-delà de `CSV_IMPORT_ASYNC_THRESHOLD` lignes et confié au job
  `ProcessCsvImport` (#934). Une attente `queued` n'est plus remplacée par un
  `preview` ni confirmée une seconde fois
- `queuedAt` — timestamptz, nullable : date de mise en file ; au-delà de
  `CSV_IMPORT_QUEUED_STALE_HOURS`, l'attente redevient annulable (worker arrêté)
- `failedAt` (timestamptz) et `failureReason` (varchar 32), nullables (#1365) :
  posés quand le job échoue, avec `status = 'failed'`. La raison est un **code**
  fermé (`IMPORT_FAILURE_REASONS` : `requesterUnavailable`, `requesterNotAllowed`, `boatUnavailable`,
  `planLimit`, `featureDisabled`, `conflict`, `unexpected`), jamais le message
  de l'erreur, qui peut citer une ligne du fichier
- `createdAt`, `updatedAt`

L'unicité sur `userId` fait de cette table un **tampon**, pas un journal : une
nouvelle prévisualisation remplace la précédente, une confirmation ou une
annulation supprime la ligne. Seuls les échecs sont gardés, sept jours, le temps
que le support les voie : `PurgeFailedImports` (01:45, #1365).

Ces lignes vivaient auparavant **en session**. Avec `SESSION_DRIVER=cookie`,
quelques centaines de lignes dépassaient les ~4 Ko d'un cookie et l'import
échouait silencieusement à la confirmation ; la session ne porte plus que
`pendingImportId`, et la propriété se prouve en base (`where('userId')`).

### data_exports

Une ligne = un **export généré en arrière-plan** (#879), au-delà de
`EXPORT_ASYNC_THRESHOLD` lignes — doc de domaine :
`docs/domain/csv-import-export.md`.

- `id`, `organizationId` (CASCADE), `userId` (SET NULL — le demandeur, seul à
  voir et télécharger l'export)
- `type` — `invoices`, `invoice_lines`, `fec`, `reservations`, `clients`,
  `maintenance_history` (`FLEET_EXPORT_TYPES`) ; `params` (jsonb) — période et
  filtres, rejoués par le job
- `status` — `pending` → `ready` | `failed` ; `error` (texte, en échec)
- `rowCount`, `filename`, `contentType`, `content` (bytea, **gzip**) — le
  fichier vit en base : le worker et le serveur web ne partagent pas de disque
- `expiresAt` (indexée, création + `EXPORT_RETENTION_DAYS` = 7 j),
  `completedAt`, `createdAt`, `updatedAt`
- index `(organization_id, created_at)`, `(user_id)`

Purgée à `expires_at` par `PurgeExpiredExports` (01:30). Ne jamais charger
`content` dans une liste : `DataExportService` sélectionne ses colonnes.

### calendar_feeds

Flux iCal publiés par jeton (#880) — doc de domaine :
`docs/domain/reservations-and-pricing.md` §5.2 ter.

- `id`, `organizationId` (CASCADE), `boatId` (CASCADE, **nul = flux de la flotte**)
- `token` (unique, 43 caractères base64url) : seul secret de l'URL
  `/calendar/<token>.ics`. Supprimer la ligne révoque le flux
- `locale` (langue des libellés du flux), `includeClientName`, `includeMaintenance`
- `createdByUserId` (SET NULL, indexé), `createdAt`, `updatedAt`
- index `(organization_id, boat_id)`

### external_calendars

Flux iCal d'une plateforme importé sur un bateau (#880).

- `id`, `organizationId` (CASCADE), `boatId` (CASCADE)
- `name`, `url` (texte ; l'écran n'en montre que l'hôte)
- `lastSyncedAt` (dernière synchro **réussie**), `lastError` (code :
  `unsafe_url`, `timeout`, `too_large`, `http_error`, `network`, `invalid_ics`)
- `eventCount`, `conflictCount` (créneaux qui chevauchent une réservation
  FleetAi non annulée)
- `createdByUserId` (SET NULL, indexé), `createdAt`, `updatedAt`

### external_calendar_events

Créneaux importés (#880) : bloquent les dates, hors chiffre d'affaires,
occupation, facturation et exports.

- `id`, `externalCalendarId` (CASCADE), `boatId` (CASCADE)
- `uid` (unique par calendrier ; `<UID>#<RECURRENCE-ID>` pour une occurrence
  modifiée), `summary` (200 car. max)
- `startsAt`, `endsAt` (timestamptz, fin exclusive)
- index `(boat_id, starts_at, ends_at)` pour la règle de conflit

### simulator_leads

Contacts laissés dans le simulateur public, un par e-mail (`updateOrCreate`). Voir [`docs/domain/simulator.md`](../domain/simulator.md).

- `lengthM` : `double precision` (#1276) — la longueur saisie, décimales comprises, lue en nombre
- `winteringZone` : `covered` | `outdoor` | `sea`, ou `null` sur un lead antérieur à #1277
- `totalMin`, `totalMax` : `integer`, en euros entiers
- `yearBuilt`, `navigationCategory` : pour recréer le bateau depuis l'e-mail, `null` sur un lead antérieur à #1314

### simulator_follow_up_consents

Accords pour les relances J+3 et J+7 du simulateur (#1314), une ligne par accord. Une ligne n'est jamais
réécrite : elle prouve ce qui était permis à l'envoi. Elle est supprimée avec son lead (`CASCADE`).

- `simulatorLeadId` → `simulator_leads.id`, indexé
- `requestedAt` : case cochée
- `confirmedAt` : confirmé depuis l'e-mail du rapport, `null` en attente ; aucune relance sans cette date
- `withdrawnAt` : retiré (désinscription, ou nouvelle simulation sans la case)

### public_ai_usages

Compteurs journaliers de la surface IA publique (#762) — doc de domaine :
`docs/domain/public-ai-surface.md`.

- `id`
- `day` (date, indexée)
- `surface` : `diagnosis` | `part_search` pour une ligne par visiteur, `all`
  pour la ligne agrégée
- `clientKey` : HMAC-SHA256 de l'IP salé par `APP_KEY` **et par le jour**, ou
  le littéral `global` pour la ligne agrégée. **Jamais l'IP en clair** — ce
  serait un journal d'adresses de visiteurs ; le sel journalier empêche de
  recouper deux jours
- `conversations` (int) — ce que comptait la session avant #762
- `tokensUsed` (bigint) — les tokens des anonymes n'apparaissaient nulle part,
  `ai_token_usages` ne compte que les organisations
- `createdAt`, `updatedAt`
- **unique `(day, surface, client_key)`** : c'est elle qui rend la réservation
  atomique — le `INSERT … ON CONFLICT … WHERE conversations < ?` du service
  compte dessus pour refuser une deuxième conversation simultanée au-delà du
  plafond

Purgée sans cron : chaque ligne meurt en 24 h d'utilité, et
`assertDailyBudgetAvailable()` balaye les lignes au-delà de
`PUBLIC_AI_USAGE_RETENTION_DAYS` (7 jours) au premier passage de la journée.

### notification_preferences

Préférences de notifications par famille et par canal (#888). Une ligne par
(utilisateur, famille), posée au premier enregistrement de la matrice de
`/settings/notifications` ; sans ligne, les défauts du rôle
(`DEFAULT_NOTIFICATION_PREFERENCES`) s'appliquent.

- `user_id` (FK `users`, `CASCADE`)
- `family` (string 30) — `fleet` | `rental` | `billing` | `team` | `ai`
- `in_app`, `push` (booléens, défaut `true`), `email` (booléen, défaut `false`)
- unicité `(user_id, family)`

La table `notifications` gagne `in_app` (booléen, défaut `true` — une
notification coupée in-app reste écrite pour l'anti-doublon des scans, jamais
listée) et `email_digest_pending` (booléen, défaut `false`, index partiel par
`user_id`) — en attente du prochain résumé quotidien.

### tags

Catalogue de tags d'une organisation (épopée #1156, socle #1157) — voir
`docs/domain/tags.md`.

- `organization_id` (FK `organizations`, `CASCADE`)
- `name` (string 40) — orthographe affichée, espaces réduits
- `normalized_name` (string 40) — clé d'unicité : minuscules, sans accents (`normalizeTagName`)
- `color` (enum) — `coral` | `mint` | `amber` | `violet` | `sky` | `lilac` | `peach`
- `created_at`, `updated_at`
- unicité `(organization_id, normalized_name)`

### taggings

Lien entre un tag et un objet de la flotte (#1157). Le socle ne porte que
`tag_id` : chaque lot d'entité taggable ajoute **sa** colonne de clé étrangère
nullable (`CASCADE`) et repose la contrainte `num_nonnulls(...) = 1`. Pas de
couple polymorphe `type`/`id`.

- `tag_id` (FK `tags`, `CASCADE`, indexé)
- `inventory_item_id` (FK `inventory_items`, `CASCADE`, nullable, indexé — #1163) ; unicité `(tag_id, inventory_item_id)`
- `created_at`
- `boat_engine_id` (FK `boat_engines`, `CASCADE`, nullable, indexé — #1255) ; unicité `(tag_id, boat_engine_id)`
- `boat_engine_part_id` (FK `boat_engine_parts`, `CASCADE`, nullable, indexé — #1255) ; unicité `(tag_id, boat_engine_part_id)`
- `boat_generic_equipment_id` (FK `boat_generic_equipment`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_generic_equipment_id)`
- `boat_sail_id` (FK `boat_sails`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_sail_id)`
- `boat_battery_id` (FK `boat_batteries`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_battery_id)`
- `boat_safety_equipment_id` (FK `boat_safety_equipment`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_safety_equipment_id)`
- `boat_tank_id` (FK `boat_tanks`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_tank_id)`
- `boat_rig_id` (FK `boat_rigs`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_rig_id)`
- `boat_instrument_device_id` (FK `boat_instrument_devices`, `CASCADE`, nullable, indexé — #1329) ; unicité `(tag_id, boat_instrument_device_id)`
- contrainte `taggings_one_target` : `CHECK (num_nonnulls(<les dix colonnes ci-dessus>) = 1)`, reposée par chaque lot avec sa colonne

## Rétention des données personnelles (#775)

Quatre purges tournent chaque nuit. Les deux premières sont antérieures ; les deux dernières
existent parce que tout le reste s'accumulait sans limite, dont les tables que n'importe quel
visiteur remplit depuis le site public et qui portent des adresses e-mail.

| Heure | Job                          | Table                      | Colonne        | Durée                                     |
| ----- | ---------------------------- | -------------------------- | -------------- | ----------------------------------------- |
| 00:00 | `PurgeExpiredTokens`         | `password_reset_tokens`    | `expires_at`   | expiration + 7 j                          |
| 00:00 | `PurgeExpiredTokens`         | `organization_invitations` | `expires_at`   | expiration + 7 j, **hors acceptées**      |
| 00:00 | `PurgeExpiredTokens`         | `user_sessions`            | `last_seen_at` | 90 j d'inactivité (#885)                  |
| 00:30 | `PurgePublicFormData`        | `contact_messages`         | `created_at`   | 24 mois                                   |
| 00:30 | `PurgePublicFormData`        | `simulator_leads`          | `updated_at`   | 24 mois                                   |
| 00:30 | `PurgePublicFormData`        | `simulator_shares`         | `expires_at`   | 6 mois (échéance posée à la création)     |
| 01:30 | `PurgeExpiredExports`        | `data_exports`             | `expires_at`   | 7 j (#879, échéance posée à la création)  |
| 01:45 | `PurgeFailedImports`         | `pending_imports`          | `failed_at`    | 7 j, `status = 'failed'` seul (#1365)     |
| 02:00 | `PurgeProcessedStripeEvents` | `processed_stripe_events`  | `processed_at` | 30 j (#703)                               |
| 03:00 | `PurgeAuditLogs`             | `audit_logs`               | `created_at`   | `PLAN_LIMITS[plan].auditLogRetentionDays` |

La purge des exports générés en arrière-plan (#879, 01:30) s'y ajoute : sa durée vit dans
`shared/constants/exports.ts` (`EXPORT_RETENTION_DAYS`), l'échéance est posée à la création. Celle des imports en échec (#1365, 01:45) vit dans
`shared/constants/csv_import.ts` (`CSV_IMPORT_FAILED_RETENTION_DAYS`).

Les durées vivent dans `shared/constants/data_retention.ts` et sont celles qu'annonce la section
« Durée de conservation » de la politique de confidentialité (`marketing.json`, clés `privacy.s6_*`) :
les deux se modifient ensemble. Une purge non documentée ne vaut rien côté conformité.

Trois points qui ne se devinent pas :

- **`simulator_leads` compte depuis `updated_at`, pas `created_at`.** `SimulatorLeadService.create()`
  est un `updateOrCreate` clé sur l'e-mail : un visiteur qui refait une simulation réécrit sa ligne.
  Compter depuis la première visite supprimerait un prospect encore actif, et la règle de prospection
  court depuis le **dernier** contact. La colonne a été ajoutée pour ça, et le service pousse
  `updatedAt` explicitement — en `autoUpdate` seul, une simulation identique ne rendait la ligne
  dirty par aucun champ et la date restait figée.
- **Les invitations acceptées ne sont jamais supprimées.** Elles disent qui a rejoint
  l'organisation, par qui et à quel titre : c'est la seule trace de ce rattachement en dehors des
  journaux d'audit, qui ont une rétention plus courte.
- **`simulator_shares.expires_at` fait foi à la lecture**, pas seulement au passage du cron : un
  partage échu se comporte comme un jeton inconnu dès la seconde où il expire.

Colonnes ajoutées pour ces purges : `simulator_shares.expires_at` (indexée, `token` élargi de 12 à
64 caractères) et `simulator_leads.updated_at` (indexée). Index posés sur
`password_reset_tokens.expires_at` et `organization_invitations.expires_at` — sans eux, chaque purge
fait un balayage complet de la table qu'elle est censée borner.

## Relations (résumé)

- `Organization 1..n User` via `users.organizationId`
- `Organization 1..n Boat` via `boats.organizationId`
- `Boat 1..n BoatEngine/BoatSail/BoatMaintenanceEvent/BoatMaintenanceTask`
- `BoatEngine 1..n BoatEngineRepairCartItem` via `boat_engine_repair_cart_items.boatEngineId` (#517)
- `BoatBrand 1..n BoatModel` via `boat_models.boatBrandId` (#571) — référentiel global, non rattaché
  à une organisation ; `boats.manufacturer` / `boats.model` restent du **texte libre** et ne portent
  aucune clé étrangère vers ce catalogue, c'est ce qui garde une saisie hors catalogue possible
- `EngineModel 1..n EnginePartReference` via `engine_part_references.engineModelId` (#575, cascade) —
  une pièce sans référence connue n'a simplement pas de ligne, et l'écran retombe sur les liens
  revendeurs de #517
- `EngineBrand 1..n EngineModel` via `engine_models.engineBrandId` (#573) — même référentiel global ;
  `BoatEngine 0..1 EngineModel` via `boat_engines.engineModelId`, **nullable** et en `SET NULL` :
  `brand` / `model` restent le repli texte libre, retirer un modèle du corpus ne fait perdre aucune
  saisie
- `Boat 0..1 BoatRig`
- `BoatMaintenanceEvent 1..n BoatMaintenancePart`
- `Boat 1..1 BoatInstrumentSource` via `boat_instrument_sources.boatId` ; `BoatInstrumentSource 1..n BoatTelemetrySample` via `sourceId` (toutes `CASCADE`, #988) ; `BoatInstrumentSource 1..n BoatInstrumentDevice` via `sourceId` (`CASCADE`, #1036) ; `Boat 0..n InstrumentPairing` via `instrument_pairings.boatId` (`CASCADE`, nullable, #1032) ; `Boat 1..n BoatInstrumentAlertRule` et `Boat 1..n BoatInstrumentAlert` via `boatId`, `BoatInstrumentAlertRule 1..n BoatInstrumentAlert` via `ruleId` (`CASCADE`, #993)
- `Boat 1..n BoatPositionHistory` via `boat_position_history.boatId` (cascade) ; `Spot 0..n BoatPositionHistory` via `spotId` (`SET NULL`), sur les seules lignes `kind='berth'` (#722)
- `Boat 1..n BoatPortStay`
- `Port 1..n MarinaStay`, `Spot 1..n MarinaStay` (cascade) ; `Boat 0..n MarinaStay`, `Client 0..n MarinaStay`, `Invoice 0..1 MarinaStay` (SET NULL) (#891)
- `Port 1..n MooringContract`, `Spot 1..n MooringContract` (cascade) ; `Client 0..n MooringContract`, `Boat 0..n MooringContract`, `Invoice 0..n MooringContract` via `lastInvoiceId` (SET NULL) (#891)
- `Boat 1..n BoatBudgetEntry`
- `User 1..n AiAnalysis` via `ai_analyses.userId` (`organizationId` scope les lectures, `boatId` distingue flotte et bateau)
- `CrewMember 1..n CrewCertification` via `crew_certifications.crewMemberId`
- `Boat 1..n BoatReservation`, `Client 0..n BoatReservation` via `boat_reservations.clientId`
- `BoatReservation n..n CrewMember` via `boat_reservation_crew_members` (rôle sur le pivot, #883) ; `CrewMember 1..n CrewUnavailability`
- `Boat 1..n BoatFuelLog`, `BoatEngine 0..n BoatFuelLog` via `boat_fuel_logs.boatEngineId`
- `Boat 1..n NavigationLog` ; `NavigationLog n..n CrewMember` via `navigation_log_crew` (rôle sur le pivot)
- `NavigationLog 1..n NavigationLogEntry` via `navigation_log_entries.navigationLogId`
- `Organization 1..n Tag` via `tags.organizationId` ; `Tag 1..n Tagging` via `taggings.tagId` (cascade, #1157) ; `InventoryItem 1..n Tagging` via `taggings.inventoryItemId` (cascade, #1163) ; `BoatEngine 1..n Tagging` via `taggings.boatEngineId` et `BoatEnginePart 1..n Tagging` via `taggings.boatEnginePartId` (cascade, #1255) ; `BoatGenericEquipment`, `BoatSail`, `BoatBattery`, `BoatSafetyEquipment`, `BoatTank`, `BoatRig` et `BoatInstrumentDevice` `1..n Tagging`, chacun par sa colonne (cascade, #1329)
- `User 0..1 PendingImport` via `pending_imports.userId` (cascade, unique) ; `Boat 0..n PendingImport` via `boatId` (cascade, nullable pour un import de flotte)

## Catalogues bateaux et moteurs (référentiels, pas de la démo)

Références : `database/seeders/boat_catalog_seeder.ts` alimenté par `database/data/boat_catalog/`
(un fichier par catégorie) et `database/seeders/engine_catalog_seeder.ts` alimenté par
`database/data/engine_catalog/` (un fichier par famille de motorisation). Règles de saisie dans le
`README.md` de chaque dossier.

- **Pas de `static environment`** : contrairement aux seeders ci-dessous, ceux-ci alimentent des
  référentiels métier et tournent en production, enchaînés derrière le `migration:run --force` du
  service `migrator` de `docker-compose.prod.yml` (#542, #571, #573).
- **Idempotents** : `updateOrCreate` sur le slug (marques) puis sur `(<marque>Id, slug)` (modèles),
  **jamais de `delete`** — une ligne retirée des fichiers de données reste en base, elle peut être
  référencée. Les rejouer met les corpus à jour sans créer de doublon.

## Seed (données démo)

Référence: `database/seeders/malo_seeder.ts` (données réelles de l'utilisateur admin, pas des données de démo génériques — voir `sandbox_seeder.ts` pour la démo "Marina Démo").

- crée (ou réutilise) un admin + organisation via `ADMIN_EMAIL`/`ADMIN_PASSWORD`, plan `pro`
- crée (ou réutilise) le boat `3D` — le seul de cette organisation
- crée un moteur, des voiles, un rig si absents
- crée (ou réutilise) le port `Querqueville` → mouillage `Corps-morts` → spot `B08`, et pose `boats.spotId` sur ce spot

Référence: `database/seeders/billing_module_states_seeder.ts` (environnements `development`/`test`).

- crée une organisation par état de la matrice plan/abonnement/module de `/settings/billing` (Starter, Pro sans/avec abonnement, modules `subscription`/`granted`, add-on `extra_boats`, Enterprise avec/sans lignes `organization_modules`)
- crée de l’historique de maintenance
- crée des tasks “planned” pour les entrées ayant une `dueAt`

### subscriptions

Abonnement Stripe de l'organisation — **un au plus** par organisation (`organizationId` unique), synchronisé par le webhook (`docs/billing-and-quotas.md` §4). `plan` reste sur `organizations` : une organisation peut avoir un plan sans abonnement actif (#456).

- `id`
- `organizationId` (FK unique, cascade)
- `stripeSubscriptionId` (unique) — `sub_…`
- `stripePriceId` — prix de l'item du tier
- `planTier` (enum `starter`/`pro`/`enterprise`), `status` (statuts Stripe), `billingInterval` (`month`/`year`)
- `currentPeriodStart`, `currentPeriodEnd` (timestamps, lus sur l'item du tier), `cancelAtPeriodEnd`
- remise active (#955), toutes nullables et réécrites à chaque synchro (`null` partout sans remise) : `discountCouponId`, `discountPromoCode` (code saisi, `null` pour un coupon posé sans code), `discountName`, `discountPercentOff` (float) **ou** `discountAmountOffCents` + `discountCurrency` (string(3)), `discountDuration` (enum `forever`/`once`/`repeating`), `discountDurationInMonths`, `discountEnd` (timestamp, `repeating` uniquement)
- `hasPaymentMethod` (boolean, défaut `false`, #1144) — un moyen de paiement par défaut existe chez Stripe, sur l'abonnement ou sur le client. Réécrit par la synchro et par `customer.updated` (carte ajoutée via le portail). Le client n'est interrogé que si l'abonnement porte une remise : sans remise, seul le moyen de l'abonnement est lu
- `freePeriodRemindedFor` (timestamp, nullable, #1144) — fin de la période offerte pour laquelle le rappel J-7 est parti : garde d'idempotence du job `daily-send-free-period-reminders`, rouverte par une nouvelle date de fin
- `createdAt`, `updatedAt`

### processed_stripe_events

Trace des webhooks Stripe déjà traités (#703). Stripe livre **au moins une fois**, jamais exactement une fois : il rejoue à chaque réponse non-2xx, et parfois après un 2xx. C'est l'index unique sur `stripeEventId` qui rend `POST /webhooks/stripe` idempotent — avant lui, le rejeu n'était inoffensif que par effet de bord.

- `id`
- `stripeEventId` (unique) — l'`event.id` Stripe, réservé **avant** le traitement et dans la même transaction que lui
- `type` — type de l'événement (`customer.subscription.updated`…), pour le diagnostic
- `processedAt` (timestamp)

Purgée au-delà de 30 jours par le cron `daily-purge-processed-stripe-events` (02:00). Aucune clé étrangère : la ligne n'appartient à aucune organisation, elle décrit une livraison.

### pwa_launch_counters

Compteur de lancements de l'app installée (#865). Une ligne par organisation, incrémentée quand `/dashboard` est ouvert avec `?source=pwa` (une fois par session).

- `organization_id` — FK unique vers `organizations`, `ON DELETE CASCADE` (l'unicité indexe la colonne)
- `launches` — entier, défaut 0
- `created_at`, `updated_at`
