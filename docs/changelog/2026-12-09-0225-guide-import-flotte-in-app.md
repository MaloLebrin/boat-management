# 2026-12-09 — Guide d'import de flotte dans l'application (#872)

Le guide `docs/user-guide/import-flotte.md` n'était lisible que dans le dépôt.
Son contenu est maintenant une page de l'application, ouverte depuis l'aide de
l'écran d'import.

## Route

- `GET /settings/import/guide` (`settings.import.guide`) →
  `CsvImportController.guide`, rend `settings/import_guide` sans props.
  Contenu statique, ouvert à tout utilisateur connecté : lire le guide
  n'importe rien et n'expose aucune donnée de l'organisation.

## Page

`inertia/pages/settings/import_guide.vue`, dans `SettingsShell` (l'onglet
« Import » reste actif). Sections : qui peut importer, les étapes, la
préparation du fichier, les bateaux, les clients (avertissement « Nom » = nom
de famille, consentement RGPD, doublons), le format CSV, les limites, la
lecture de l'aperçu, les erreurs fréquentes avec leur correction et les bonnes
pratiques. Composants dans `inertia/components/settings/import_guide/` :

- `ImportGuideColumns` : tableau des colonnes d'un type (obligatoire, en-têtes
  reconnues, contenu attendu) et exemple tiré du modèle `.xlsx` de la langue
  courante ;
- `ImportGuideErrors` : erreurs fréquentes ;
- `ImportGuideCard` : section titrée avec sa liste.

## Une seule source pour les chiffres

Le guide ne recopie aucune limite : il lit les constantes que l'import
applique.

- `BOAT_IMPORT_LIMITS` et `CLIENT_IMPORT_LIMITS` (`shared/constants/csv_import.ts`)
  remplacent les bornes locales de `boat_import_service.ts` et
  `client_import_service.ts`. Mêmes valeurs, aucun changement de comportement.
- `CSV_IMPORT_PREVIEW_ROWS` (50) remplace le `slice(0, 50)` de l'aperçu.
- Le guide lit aussi `CSV_IMPORT_MAX_ROWS`, `CSV_IMPORT_MAX_FILE_SIZE_MB`,
  `CSV_IMPORT_ASYNC_THRESHOLD`, les alias d'en-têtes et les jetons de
  consentement.

## Popup d'aide

Pour les types bateaux et clients, `CsvHelpModal` ajoute un lien « Guide
complet de préparation du fichier » vers la page et se ferme au clic. La popup
reste un résumé.

## Corrections de l'import après revue

- **Longueur en pieds refusée** : `40'`, `40 ft`, `40 pieds`, `480"` sont en
  erreur sur `length_m` au lieu d'être lus comme 40 m (`parseImportAmount`
  retirait l'apostrophe, séparateur de milliers).
- **Téléphone** : dans les modèles bateaux et clients, les colonnes texte sont
  au format Texte ; `0612345678` garde son zéro.
- **CSV** : une cellule entre guillemets peut contenir un retour à la ligne.
- **Numéros de ligne de l'aperçu** : les lignes vides du fichier ne les
  décalent plus (tous les types d'import).
- **Guide** : le bouton et le lien vers `/settings/import` ne s'affichent que
  si l'écran s'ouvre à l'utilisateur (prop `canOpenImport`) ; les longueurs
  maximales de l'e-mail et du téléphone sont affichées.

## i18n

Clés `settings.importGuide.*` et `settings.import.help.fullGuide` dans
`resources/lang/{fr,en}/settings.json`.

## Tests

- `tests/functional/settings/settings_pages_contract.spec.ts` : la route rend
  `settings/import_guide`.
- `tests/inertia/import_guide.spec.ts` : colonnes, bornes, consentement et
  limites viennent des constantes partagées.
- `tests/inertia/csv_help_modal.spec.ts` : le lien vers le guide n'apparaît que
  pour les types de flotte.
