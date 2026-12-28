# 2026-12-28 — Tags dans l'assistant IA (#1330)

Lot E de l'épopée Tags (#1156). Le copilote répond à « qu'est-ce qui est tagué hivernage ? » ou « quels moteurs sont sous garantie ? » depuis les données de l'organisation.

- **Outil `list_tagged_objects`.** Lecture seule. Arguments : `tag` (casse et accents ignorés), `type` et `boatId` facultatifs. Il rend les moteurs, pièces moteur et articles d'inventaire en une réponse : totaux par type et liste plafonnée, toujours sous 4000 caractères. Un tag inconnu renvoie les noms les plus proches.
- **Contexte.** Le prompt système reçoit les noms de tag de l'organisation (60 noms et 1200 caractères au plus, troncature signalée).
- **Outils existants.** `get_boat`, `get_engine` et `inventory_status` rendent aussi les tags, retirés (`tagsOmitted`) quand ils feraient dépasser les 4000 caractères.
- **Droits.** `boats.view` pour l'outil ; les articles exigent aussi `inventory.view` et le plan `canManageInventory`. Organisation et bateaux visibles viennent du compte connecté, jamais du modèle.
- **Flag `tags` coupé.** L'outil n'existe plus, et aucun tag n'apparaît dans le contexte ni dans les autres outils. Le registre d'outils accepte désormais un `featureFlag`.
- **Extensible.** Une entité ajoutée à `TAGGABLE_COLUMNS` sans résolution pour l'assistant fait échouer le typecheck.
- **Tests.** `tests/functional/assistant/assistant_tags.spec.ts`, plus le prompt (`assistant_prompt.spec.ts`) et `rankTagNames` (`tag.spec.ts`).
