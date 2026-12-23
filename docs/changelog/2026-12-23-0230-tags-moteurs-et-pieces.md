# 2026-12-23 — Tags : moteurs et pièces moteur (#1255)

Troisième lot de l'épopée #1156 : après les articles d'inventaire, les moteurs et leurs pièces deviennent taggables.

- **Données.** `taggings.boat_engine_id` et `taggings.boat_engine_part_id` (FK nullables, `ON DELETE CASCADE`, unicité avec `tag_id`). La contrainte `taggings_one_target` est reposée avec les trois colonnes. Le rollback supprime les liens de ce lot, qui n'auraient plus de cible.
- **Service.** `ObjectTagService` place `TagService` derrière le flag `tags` : `options`, `tagsFor` et `accept` (saisie d'un formulaire). Les lots suivants le réutilisent.
- **Moteurs.**
  - `POST /boats/:boatId/engines` et `PUT /boats/:boatId/engines/:engineId` acceptent un champ `tags` facultatif. Absent, les tags ne changent pas ; vide, ils sont retirés.
  - `GET /engines?tag=<id>` filtre l'inventaire moteur ; un tag hors du catalogue est ignoré. La recherche `q` trouve aussi un moteur par le nom d'un tag, sans tenir compte de la casse ni des accents.
  - Pastilles dans le tableau, les cartes et l'en-tête de la fiche.
- **Pièces moteur.** Même champ `tags` à la création et à la modification. Pastilles et filtre par tag dans l'onglet « Pièces », pastilles sur la fiche de la pièce.
- **Composants.** `TagFormField` porte un champ de tags dans un `<Form>` ; `useTagOptions()` lit le catalogue dans les props de page. Sur la fiche bateau, ce catalogue est différé et n'ajoute aucune requête à la réponse initiale.
- **Cliquet de taille.** L'en-tête de la fiche moteur sort dans `EngineShowHeaderMeta.vue` : le plafond d'`engine_show.vue` passe de 339 à 297.
- **Flag `tags` coupé.** Ni pastilles, ni catalogue, ni filtre ; les `tags` envoyés sont ignorés.
- **Copilote.** L'entrée `tags` de `product_knowledge.ts` couvre les moteurs et les pièces.
- **Tests.** `tests/functional/boats/engine_tags.spec.ts` (saisie, droits, filtre, recherche, flag, cascades, contraintes) ; Vitest : `tag_form_field.spec.ts`, `engine_show_tab_parts_tags.spec.ts`, `engine_table.spec.ts`, `engine_list_toolbar.spec.ts`.
