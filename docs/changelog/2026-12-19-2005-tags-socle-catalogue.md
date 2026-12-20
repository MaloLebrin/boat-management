# 2026-12-19 — Tags : socle, catalogue par organisation et Réglages → Tags (#1157)

Premier lot de l'épopée #1156, qui permettra de tagger les objets de la flotte (inventaire, moteurs, pièces, équipements). Ce lot pose le catalogue et les composants. Aucun objet n'est encore taggable : le flag `tags` reste désactivé jusqu'au lot B.

- **Données.** Deux nouvelles tables :
  - `tags` : `organization_id`, `name`, `normalized_name` unique par organisation, `color` choisie dans les palettes de marque.
  - `taggings` : `tag_id` en cascade. Les colonnes des entités taggables viendront avec leurs lots.
- **Service.** `TagService` (`list`, `create`, `update`, `delete`, `findOrCreateByNames`) :
  - Un nom est unique sans tenir compte de la casse, des accents ni des espaces superflus.
  - Une organisation a au plus 200 tags.
  - Les erreurs `TagNotFoundError`, `TagNameTakenError` et `TagLimitReachedError` étendent `DomainError`.
- **Droits.** Nouvelles capabilities `tags.view` et `tags.manage` (member et admin) et `tags.delete` (admin seul), portées par `TagPolicy`.
- **Écran.** `/settings/tags` (routes `settings.tags*`) :
  - liste avec le nombre d'objets tagués ;
  - création, renommage et recoloration en place ;
  - suppression confirmée.
- **Composants.** `TagBadge`, `TagColorPicker` et `TagInput`. `TagInput` est un champ à autocomplétion avec création à la volée ; sa valeur est une liste de noms, que le serveur résout dans le catalogue.
- **Flag.** `tags` est désactivé par défaut. Tant qu'il l'est, la page répond 404, l'écriture est refusée avec un flash, et l'entrée de navigation est masquée.
- **Tests.**
  - Unit : normalisation des noms, couleur par défaut, matrice de `TagPolicy`, taxonomie des permissions.
  - Functional : CRUD, unicité, isolation entre organisations, limite, droits, flag, `findOrCreateByNames`.
  - Vitest : `TagBadge`, `TagInput`, l'écran Réglages → Tags et l'entrée de navigation.
- **Doc.** `docs/domain/tags.md`.
