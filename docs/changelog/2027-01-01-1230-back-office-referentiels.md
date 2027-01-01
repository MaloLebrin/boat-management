# 2027-01-01 — Back-office : écran Référentiels, corriger et compléter les catalogues partagés (#1362)

Épopée #1154, lot E. Corriger une faute dans un catalogue ou y ajouter un modèle demandait une PR et un déploiement. L'écran **Référentiels** (`/admin/catalogs`) le permet depuis le back-office.

- **Consulter.** `GET /admin/catalogs/:kind?` : un onglet par référentiel (`boat-brands`, `boat-models`, `engine-brands`, `engine-models`, `engine-part-references`, `equipment-brands`, `equipment-models`, `ports`), recherche par nom, slug, alias ou code, filtres par parent et par état, 25 lignes par page.
- **Utilisation.** Chaque entrée affiche les enregistrements clients rattachés par clé étrangère, ceux dont le texte saisi la désigne (même rapprochement que les formulaires : « Yamaha 150cv » compte pour Yamaha), et le nombre d'organisations. Un bateau n'a pas de clé étrangère vers le catalogue : il n'est compté que par son texte.
- **Corriger.** `GET /admin/catalogs/:kind/:id/edit`, `PUT /admin/catalogs/:kind/:id`. L'écran dit avant l'enregistrement combien de clients sont concernés. Slug et parent sont figés. Un renommage garde l'ancien nom en alias, dans la limite de 50. Une marque peut être désactivée. Le texte déjà saisi par les clients n'est pas réécrit.
- **Ajouter.** `GET /admin/catalogs/:kind/create`, `POST /admin/catalogs/:kind`. Un nom ou un alias déjà pris est refusé, sans tenir compte de la casse, des accents ni de la ponctuation.
- **Seeders.** Ils tournent à chaque déploiement et auraient effacé les corrections. Nouvelle colonne `admin_edited_at` sur les sept tables partagées (migration `1924000000000`) : une ligne qui la porte n'est plus réécrite (`upsertCatalogRow`). En contrepartie, une mise à jour ultérieure du corpus ne s'y applique plus.
- **Ports en lecture seule.** Ils appartiennent à une organisation : il n'existe pas de catalogue partagé des ports.
- **Journal.** Actions `catalogEntryCreated` et `catalogEntryUpdated`, cible `catalogEntry`, avec le référentiel, le nom avant et après, et la liste des champs corrigés.
- **Reste à faire.** La fusion des doublons est dans #1363 : elle est irréversible et demande une redirection de slug, sans quoi le seeder recréerait l'entrée supprimée.
- **Tests.** `tests/functional/admin/catalogs.spec.ts` (accès, lecture, utilisation, ajout, correction, seeder rejoué), `tests/inertia/admin_catalogs.spec.ts`, `tests/browser/admin_catalogs.spec.ts` (corriger, ajouter, retrouver au journal).
