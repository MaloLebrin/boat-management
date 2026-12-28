# Tags des objets de la flotte

Épopée #1156. Socle livré par #1157, articles d'inventaire par #1163, moteurs et pièces moteur par #1255, les sept autres équipements du bateau par #1329.

Un tag regroupe librement des objets de la flotte, par exemple « hivernage », « à commander » ou « sous garantie ». Les objets taggables sont les objets physiques et dénombrables : articles d'inventaire, moteurs, pièces moteur, équipements génériques, voiles, batteries, équipements de sécurité, réservoirs, gréement et appareils d'instruments. Tous sont branchés.

## Modèle

- **`tags`** : le catalogue d'une organisation (`organization_id`, `name`, `normalized_name`, `color`).
  - `normalized_name` vaut `normalizeTagName(name)` (`shared/helpers/tag.ts`) : le nom en minuscules, sans accents, avec les espaces réduits. L'unicité porte sur `(organization_id, normalized_name)`, donc « Urgent », « urgent » et « URGENT » sont un même tag.
  - `color` est une palette de marque (`TAG_COLORS` : `coral`, `mint`, `amber`, `violet`, `sky`, `lilac`, `peach`), jamais un hex. La pastille utilise `-100` pour le fond, `-700` pour l'encre et `-200` pour le liseré (`inertia/utils/tag_colors.ts`), et suit le thème sombre sans classe `dark:`.
  - Une organisation a au plus `TAGS_PER_ORGANIZATION_LIMIT` tags (200).
- **`taggings`** : le lien entre un tag et un objet. Chaque entité taggable y ajoute **sa propre colonne de clé étrangère nullable**, avec `ON DELETE CASCADE`, et la contrainte `CHECK (num_nonnulls(...) = 1)` est reposée à chaque ajout. On n'utilise pas de couple polymorphe `type`/`id` : on garde ainsi l'intégrité référentielle, et un objet supprimé emporte ses liens. Supprimer un tag supprime aussi ses liens, par cascade sur `tag_id`.

## Service

`TagService` scope chaque lecture et chaque écriture par organisation : un tag d'une autre organisation lève `TagNotFoundError`.

- `list(org)` renvoie le catalogue trié, avec `withCount('taggings')`.
- `create`, `update` et `delete` lèvent `TagNameTakenError` (`conflict`) si le nom est déjà pris, à la casse et aux accents près, et `TagLimitReachedError` (`validation`) au-delà de la limite. Ces erreurs étendent `DomainError` : le controller ne les rattrape pas.
- La limite par organisation est une limite souple : le service compte puis insère, sans verrou. Deux créations simultanées peuvent la dépasser d'une unité ; on l'accepte plutôt que de sérialiser les écritures du catalogue.
- `normalizeTagName` retire les accents (NFD) puis recompose (NFC) : la clé garde la longueur du nom et tient dans `normalized_name` (40), même pour un nom en hangul que NFD éclaterait en jamos.
- `options(org)` renvoie le catalogue réduit aux pastilles (`TagSummary[]`), pour l'autocomplétion et les filtres.
- `syncTags(org, { entity, id }, names, trx?)` remplace les tags d'un objet : `findOrCreateByNames`, puis suppression des liens retirés et insertion des nouveaux (`ON CONFLICT DO NOTHING`). Retirer un lien ne supprime jamais le tag du catalogue. L'appelant garantit que l'objet appartient à l'organisation.
- `tagsFor(entity, ids)` charge les pastilles de toute une liste en une requête (`Map<id, TagSummary[]>`, triées par nom).
- `entity` est une clé de `TAGGABLE_COLUMNS` (`shared/constants/tags.ts`), qui donne la colonne de `taggings`. Un objet porte au plus `TAGS_PER_OBJECT_LIMIT` tags (20, validé à la saisie) ; `TagInput` se désactive à ce plafond (prop `max`).
- `findOrCreateByNames(org, names, trx?)` résout la saisie libre d'un champ de tags. Un nom connu reprend le tag existant ; un nom inconnu crée le tag, avec une couleur tirée du nom (`defaultTagColor`). Les doublons de la saisie sont fusionnés et l'ordre est conservé. Si deux saisies concurrentes créent le même nom, la seconde retombe sur le tag de la première (`ON CONFLICT DO NOTHING`).

## Droits

`TagPolicy` s'appuie sur ces capabilities :

| Capability                                       | admin | member | mechanic | boat_owner |
| ------------------------------------------------ | ----- | ------ | -------- | ---------- |
| `tags.view`                                      | ✓     | ✓      |          |            |
| `tags.manage` : créer, renommer, recolorer       | ✓     | ✓      |          |            |
| `tags.delete` : retire le tag de tous les objets | ✓     |        |          |            |

## Écran Réglages → Tags

Routes `settings.tags`, `settings.tags.store`, `settings.tags.update` et `settings.tags.destroy` (`/settings/tags[/:id]`). Elles répondent par une redirection Inertia.

L'écran liste les tags avec le nombre d'objets qui les portent, propose la création, l'édition en place (nom et couleur) et la suppression. La suppression passe par une confirmation qui annonce le nombre d'objets concernés.

## Composants réutilisables

- `TagBadge` (`inertia/components/tags/`) : la pastille, retirable en option.
- `TagColorPicker` : le choix de la palette.
- `TagInput` : le champ de tags d'une fiche. Sa valeur est une **liste de noms** (`string[]`), liée telle quelle à un `useForm`. Il propose l'autocomplétion sur le catalogue (passé en `options`), sans tenir compte de la casse ni des accents, et la création à la volée (« Créer “xxx” »). Entrée ou la virgule valident la saisie ; Retour arrière dans un champ vide retire le dernier tag. Le serveur résout les noms par `findOrCreateByNames`.

- `TagFormField` : le même champ pour un formulaire `<Form>` (`TagInput` lui-même n'a pas de champ nommé). Il pose les champs cachés `tags[]`, ou un `tags` vide quand il n'y a plus de tag, lit le catalogue par `useTagOptions()` (prop de page `tagOptions`) et disparaît quand le flag est coupé.
- `TagList` : les pastilles d'un objet ; avec `hrefFor`, chaque pastille est un `<Link>` vers la liste filtrée.

## Entités taggables

| Entité                                             | Colonne de `taggings`       | Lot   |
| -------------------------------------------------- | --------------------------- | ----- |
| Article d'inventaire (`inventory_items`)           | `inventory_item_id`         | #1163 |
| Moteur (`boat_engines`)                            | `boat_engine_id`            | #1255 |
| Pièce moteur (`boat_engine_parts`)                 | `boat_engine_part_id`       | #1255 |
| Équipement générique (`boat_generic_equipment`)    | `boat_generic_equipment_id` | #1329 |
| Voile (`boat_sails`)                               | `boat_sail_id`              | #1329 |
| Batterie (`boat_batteries`)                        | `boat_battery_id`           | #1329 |
| Équipement de sécurité (`boat_safety_equipment`)   | `boat_safety_equipment_id`  | #1329 |
| Réservoir (`boat_tanks`)                           | `boat_tank_id`              | #1329 |
| Gréement (`boat_rigs`)                             | `boat_rig_id`               | #1329 |
| Appareil d'instruments (`boat_instrument_devices`) | `boat_instrument_device_id` | #1329 |

La contrainte `taggings_one_target` (`CHECK (num_nonnulls(...) = 1)`) liste toutes ces colonnes ; l'unicité `(tag_id, <colonne>)` empêche de poser deux fois un tag sur un objet.

### Inventaire (#1163)

- **Saisie** : `tags` facultatif dans `inventoryItemValidator` (création et modification). Absent, les tags de l'article ne changent pas ; une liste vide les retire. `InventoryService.create` / `update` appellent `syncTags` dans leur transaction.
- **Liste** : `GET /inventory?tag=<id>` ne garde que les articles qui portent ce tag (un tag absent du catalogue de l'organisation, supprimé ou étranger, est ignoré : la liste reste complète et `filters.tag` vaut `null`). La recherche `q` trouve aussi les articles dont un tag contient la saisie, comparée à `normalized_name` (casse et accents ignorés). Chaque ligne porte `tags`, la page `tagOptions`.
- **Fiche** : `item.tags` et `tagOptions` pour le formulaire.
- Supprimer un article supprime ses liens (cascade).

### Moteurs et pièces moteur (#1255)

- **Droit** : celui de modifier le bateau (`BoatPolicy.edit`), comme le reste de la fiche.
- **Saisie** : `tags` facultatif dans les validateurs moteur et pièce (`tagNames()`, `app/validators/tag.ts`). Absent, les tags ne changent pas ; une chaîne vide (`null` après le body parser) ou une liste vide les retire. `BoatEngineService` et `BoatEnginePartService` appellent `syncTags` dans leur transaction.
- **Inventaire moteur** : `GET /engines?tag=<id>` filtre la liste (`0` ou un tag hors catalogue : tous). La recherche `q` trouve aussi un moteur par le nom d'un de ses tags. Les tags de ses pièces ne comptent pas.
- **Pièces** : elles n'ont pas de liste transverse. L'onglet « Pièces » de la fiche moteur les filtre par tag, dans le navigateur.
- **Fiche bateau** : `tagOptions` y est une prop différée (groupe `maintenance`), pour les formulaires ; la carte « Moteurs » affiche les pastilles depuis #1329.
- Supprimer un moteur supprime ses liens et ceux de ses pièces (cascade).

### Autres équipements du bateau (#1329)

Équipements génériques, voiles, batteries, sécurité, réservoirs, gréement et appareils d'instruments.

- **Droit** : `BoatPolicy.edit`, comme pour les moteurs.
- **Saisie** : `tags` facultatif dans les six validateurs (`tagNames()`), avec la même règle : absent, rien ne change ; vide, les tags sont retirés. Chaque service écrit l'objet et ses tags dans une même transaction : si le catalogue est plein, ni l'un ni l'autre n'est enregistré.
- **Appareils d'instruments** : ils viennent de la boîte et n'ont pas de formulaire. `PATCH /boats/:boatId/instrument-devices/:deviceId/tags` (`boats.instrumentDevices.updateTags`) n'édite que leurs tags, depuis `InstrumentInventoryCard`. La route est gardée par le plan (module instruments) et par le flag `tags`. Un appareil d'un autre bateau lève `InstrumentDeviceNotFoundError`. `InstrumentInventoryService.sync` met à jour les lignes sans les recréer : un appareil garde donc ses tags, même disparu puis revenu. Retirer la source supprime ses appareils et leurs tags (cascade).
- **Fiche bateau** : `ObjectTagService.tagsForAll` charge les pastilles des équipements et des moteurs, avec une requête par type présent, quel que soit le nombre d'objets. Elles font partie de la réponse initiale, car elles préremplissent les formulaires : différées, un enregistrement trop rapide effacerait les tags. Les appareils portent les leurs dans la prop différée `inventory`.
- **Filtre** : l'onglet « Équipements » filtre par tag dans le navigateur (`useBoatEquipmentFilter`), en plus du filtre par type. Il couvre aussi les moteurs, batteries et réservoirs, mais pas les appareils, qui sont dans l'onglet « Instruments ». Sous un tag, une section sans résultat disparaît, ainsi que le panneau de conformité et le total d'heures moteur, qui portent sur tout le bateau.
- **Fiches** : pastilles sur les fiches équipement générique, voile, sécurité et gréement. Batteries, réservoirs et appareils n'ont pas de fiche.
- Supprimer un équipement supprime ses liens (cascade), jamais les tags.

## Assistant IA (#1330)

- **Catalogue** : les noms de tag de l'organisation entrent dans le prompt système, bornés en nombre et en longueur.
- **Outil `list_tagged_objects`** : les objets qui portent un tag, toutes entités confondues, en lecture seule. Une nouvelle entité de `TAGGABLE_COLUMNS` doit ajouter sa résolution dans `RESOLVERS` (`app/services/assistant_tagged_objects_service.ts`), sinon le typecheck échoue.
- **Autres outils** : `get_boat`, `get_engine` et `inventory_status` rendent les tags des moteurs, pièces et articles, pas encore ceux des autres équipements.

Tagger un objet depuis l'assistant n'est pas possible. Détail dans `docs/domain/assistant.md` (§1 et §3).

## Feature flag

Le flag **`tags`** est actif par défaut depuis #1163 ; il reste un interrupteur d'urgence du back-office. Coupé :

- l'écran et ses routes répondent 404 en lecture et flash `flash.featureFlags.unavailable` en écriture, et l'entrée « Tags » disparaît de la navigation Réglages (elle demande aussi `tags.view`) ;
- l'inventaire n'envoie ni pastilles ni catalogue, ignore `?tag=` et ne cherche plus dans les noms de tag ;
- le serveur ignore les `tags` envoyés à l'écriture d'un article, et le formulaire n'affiche ni n'envoie le champ ;
- même règle pour les moteurs, les pièces et les autres équipements, portée par `ObjectTagService` (`TagService` derrière le flag : `options`, `tagsFor`, `tagsForAll`, `accept`) ;
- l'assistant n'a ni l'outil `list_tagged_objects`, ni le catalogue, ni les tags dans ses autres outils.

L'entrée `tags` de la base de connaissance du copilote (`product_knowledge.ts`) décrit la fonction, avec la cible de navigation `settings.tags`.
