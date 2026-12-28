# 2026-12-28 — Tags : équipements du bateau (#1329)

Dernier lot d'objets de l'épopée #1156 : équipements génériques, voiles, batteries, équipements de sécurité, réservoirs, gréement et appareils d'instruments deviennent taggables.

- **Données.** Sept colonnes nullables dans `taggings` (FK `ON DELETE CASCADE`, unicité avec `tag_id`). La contrainte `taggings_one_target` est reposée avec les dix colonnes. Le rollback supprime les liens de ce lot, qui n'auraient plus de cible.
- **Saisie.** Les routes de création et de modification des six équipements à formulaire acceptent un champ `tags` facultatif. Absent, les tags ne changent pas ; vide, ils sont retirés.
- **Transactions.** Les services voiles, gréement, sécurité et équipements génériques écrivent désormais l'objet et ses tags dans une même transaction, comme batteries et réservoirs.
- **Appareils d'instruments.** `PATCH /boats/:boatId/instrument-devices/:deviceId/tags` n'édite que les tags, depuis l'encart « Ce que la boîte a trouvé ». Il faut le droit de modifier le bateau, un plan avec les instruments et le flag `tags`. Une synchronisation de l'inventaire conserve les tags.
- **Fiche bateau.** Chaque carte de l'onglet « Équipements » affiche ses pastilles, moteurs compris. Un filtre par tag s'y combine avec le filtre par type. Les pastilles coûtent une requête par type présent, quel que soit le nombre d'équipements.
- **Total d'heures moteur.** Masqué sous un filtre par tag : il ne porterait que sur les moteurs affichés.
- **Retirer la source d'instruments** supprime aussi ses appareils et leurs tags : la confirmation le dit.
- **Cache hors ligne.** Un inventaire mis en cache avant ce lot n'a pas de tags : l'appareil s'affiche sans pastille ni bouton d'édition.
- **Fiches.** Pastilles sur les fiches équipement générique, voile, sécurité et gréement.
- **Réglages → Tags.** Le compteur d'utilisation inclut les sept types.
- **Flag `tags` coupé.** Ni pastilles, ni catalogue, ni filtre ; les `tags` envoyés sont ignorés.
- **Copilote.** L'entrée `tags` de `product_knowledge.ts` couvre tous les équipements. L'outil `list_tagged_objects` (#1330) les résout aussi ; les appareils d'instruments demandent le plan correspondant et portent le même nom qu'à l'écran (`instrumentDeviceName`).
- **Tests.** `tests/functional/boats/equipment_tags.spec.ts`, `tests/unit/services/instrument_inventory_service.spec.ts`, `tests/browser/equipment_tags.spec.ts` ; Vitest : `boat_equipment_tag_filter.spec.ts`, `instrument_device_tags.spec.ts`, `batteries_tanks_section.spec.ts`.
