# 2026-12-26 — Inventaire : le compteur « Stock bas » suit les données (#1290)

Après un ajout ou un comptage, le filtre « Stock bas (n) » gardait l'ancien nombre jusqu'au rechargement de la page.

- **Cause.** Dans `InventoryToolbar.vue`, les options du filtre étaient calculées une seule fois, au montage. Le serveur renvoyait bien le nouveau nombre, mais Inertia garde le composant monté après l'action et le libellé n'était pas recalculé.
- **Correctif.** Les options sont un `computed` : le libellé suit `lowCount`, et le filtre choisi reste en place.
- **Tests.** Un cas Vitest (la prop change, le libellé suit) et un cas fonctionnel (ajout, comptage et suppression renvoient un `lowCount` à jour ; l'ajout et le comptage reviennent sur `?filter=low`).
