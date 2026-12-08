# 2026-12-08 — Controllers : un par ressource d'équipement, plus d'ORM direct (#1066)

Audit d'architecture du 2026-11-28, constat **A-09** : `boat_equipment_controller.ts`
(758 lignes, 18 actions) mélangeait moteurs, voiles et gréement, `settings_controller.ts`
écrivait directement en base, et `Model.query()` restait présent dans six controllers.
Refactor sans changement de comportement : mêmes URL, mêmes noms de route, mêmes
redirections et mêmes messages.

- **Équipement découpé.** `BoatEquipmentController` est remplacé par
  `BoatEnginesController` (9 actions : `storeEngine`, `showEngine`, `editEngine`,
  `updateEngine`, `destroyEngine`, `updateEngineStatus`, `updateEngineNotes`,
  `incrementEngineHours`, `updateEngineInstrumentKey`), `BoatSailsController` (5 actions)
  et `BoatRigController` (4 actions). Le code des actions est repris tel quel.
- **Noms de route figés.** Les routes sans `.as()` recevaient un nom déduit du
  controller (`boat_equipment.store_engine`…). Ces noms sont désormais posés
  explicitement dans `start/routes/boats.ts` : `node ace list:routes` donne les mêmes
  480 routes (motif, méthodes, nom, middleware) avant et après.
- **Réglages.** Les écritures de `SettingsController` passent par les services :
  `AccountService.updatePreferences` (nom, langue, thème — profil, `/locale`, `/theme`),
  `AccountService.verifyPassword` (mot de passe actuel), `OrganizationService.updateDetails`
  (nom et devise ; sans devise, elle ne bouge pas, #627) et
  `OrganizationService.updateAiSettings` (prompt et modèle du copilote). Types dans
  `shared/types/account.ts` (`AccountPreferencesInput`) et `shared/types/organization.ts`
  (`UpdateOrganizationDetailsInput`, `UpdateOrganizationAiSettingsInput`).
- **Plus d'accès ORM dans `app/controllers`.**
  - `user.load('organization')` (64 appels, 37 controllers) → `OrganizationService.loadForUser(user)`,
    qui renvoie l'organisation et laisse `user.organization` renseigné.
  - Import CSV : nouveau `PendingImportService` (`findForUser`, `findOwned`,
    `replaceForUser`, `discard`, `clearForUser`) à la place des cinq requêtes sur
    `PendingImport`. Type `PendingImportInput` dans `shared/types/csv.ts`.
  - `BoatHullService.getWithEnginesForOrganizationOrFail` (simulateur, toujours 404 hors
    organisation), `loadEnginesWithParts` (carnet d'entretien PDF) et
    `loadSafetyAndGenericEquipment` (fiche incident).
  - `NavigationLogService.crewWithRoles` (rôle d'équipage PDF).
  - `UserService.find`, `findOrganizationAccountByEmail` (journal des échecs de connexion)
    et `recordLogin` (inscription).
  - `/dev/pdfs` réutilise `BoatListService.listNamesForOrg` (même requête), le
    simulateur public passe par `OrganizationService.findOrFail`.
- **Verrou ESLint.** `no-restricted-syntax` sur `app/controllers/**/*.ts` refuse les appels
  statiques sur un modèle (`Boat.query()`, `User.find()`, `X.create()`…), les appels
  d'instance `load`/`preload`/`related`/`refresh`/`save`/`useTransaction`, `x.delete()`
  sans argument et l'import de `@adonisjs/lucid/services/db`. Les méthodes du controller
  ou d'un service injecté (`this.save()`, `this.xService.save()`) ne sont pas visées. La
  règle reprend le motif `locale === 'fr'` (#863), qu'une config plus tardive écraserait
  sinon.
- **Cliquet des `catch`.** Inchangé : le découpage déplace les blocs sans en ajouter.
- **Registre généré.** `.adonisjs/server/controllers.ts` et les références de controller de
  `.adonisjs/client/registry/schema.d.ts` suivent le découpage (lignes identiques à la
  sortie du générateur ; le reste du registre, déjà en retard sur `main`, n'est pas touché).
- **Tests.** `tests/integration/services/controller_orm_extraction.spec.ts` (17 tests) couvre
  chaque nouvelle méthode de service ; `tests/unit/home_controller.spec.ts` injecte
  `OrganizationService`. Les tests fonctionnels existants couvrent les controllers.
