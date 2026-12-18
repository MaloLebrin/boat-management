# 2026-12-19 — Tags : articles d'inventaire, filtre et recherche par tag (#1163)

Deuxième lot de l'épopée #1156 : les articles du stock central sont la première entité taggable. Le flag `tags` devient actif par défaut.

- **Données.** `taggings.inventory_item_id` (FK `inventory_items`, `ON DELETE CASCADE`, nullable), unicité `(tag_id, inventory_item_id)` et contrainte `taggings_one_target` : `CHECK (num_nonnulls(inventory_item_id) = 1)`. Chaque lot suivant repose cette contrainte avec sa colonne.
- **Service.**
  - `TagService.syncTags(org, { entity, id }, noms, trx)` remplace les tags d'un objet. Les noms inconnus créent leur tag. Retirer un lien ne supprime pas le tag du catalogue.
  - `TagService.tagsFor(entité, ids)` charge les pastilles d'une liste en une seule requête.
  - `TagService.options(org)` fournit le catalogue au champ de saisie et au filtre.
  - `TAGGABLE_COLUMNS` (`shared/constants/tags.ts`) associe chaque entité à sa colonne.
  - Un objet porte au plus 20 tags (`TAGS_PER_OBJECT_LIMIT`) ; le champ de saisie se désactive à ce plafond. Une erreur sur un tag précis (`tags.N`) s'affiche sous le champ.
- **Inventaire.**
  - `POST /inventory` et `PUT /inventory/:id` acceptent un champ `tags` facultatif (liste de noms). Absent, les tags de l'article ne changent pas. Une liste vide les retire.
  - `GET /inventory?tag=<id>` filtre la liste ; un tag absent du catalogue (supprimé, autre organisation) est ignoré, la liste reste complète. La recherche `q` trouve aussi les articles par le nom de leurs tags, sans tenir compte de la casse ni des accents.
  - Les lignes de la liste et la fiche portent `tags`. Les pages reçoivent `tagOptions`.
- **Écran.**
  - Pastilles sous le nom de chaque article et sur la fiche : chacune mène à la liste filtrée.
  - Sélecteur « Tag » dans la barre d'outils.
  - Champ de tags dans le formulaire d'un article.
- **Flag `tags`.** Actif par défaut, il reste un interrupteur d'urgence. Coupé : pas de pastilles, pas de catalogue, pas de filtre ni de recherche par tag, et le serveur ignore les `tags` envoyés.
- **Copilote.** Nouvelle entrée `tags` dans `product_knowledge.ts`, avec la cible de navigation `settings.tags`.
- **Tests.**
  - `tests/functional/inventory/inventory_tags.spec.ts` : saisie, remplacement, flag coupé, filtre (dont tag hors catalogue), recherche, catalogue plein (rien n'est enregistré), cascades et contraintes en base.
  - Vitest : `inventory.spec.ts` et `tag_list.spec.ts`.
