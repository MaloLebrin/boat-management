# Tags des objets de la flotte

Épopée #1156. Socle livré par #1157.

Un tag regroupe librement des objets de la flotte, par exemple « hivernage », « à commander » ou « sous garantie ». Les objets taggables sont les objets physiques et dénombrables : articles d'inventaire, moteurs, pièces moteur, équipements génériques, voiles, batteries, équipements de sécurité, réservoirs, gréement et appareils d'instruments. Chaque type est branché par un lot de l'épopée.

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

## Feature flag

L'écran et ses routes sont derrière le flag **`tags`**, désactivé par défaut : 404 en lecture, flash `flash.featureFlags.unavailable` en écriture. L'entrée « Tags » de la navigation Réglages n'apparaît que si le flag est actif **et** que l'utilisateur a `tags.view`. On ouvre le flag quand le premier objet taggable est livré (lot B, inventaire). L'entrée de la base de connaissance du copilote (`product_knowledge.ts`) est ajoutée à ce moment-là, pour que l'assistant ne décrive pas une fonction encore cachée.
