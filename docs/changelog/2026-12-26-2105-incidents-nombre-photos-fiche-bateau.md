# 2026-12-26 — Incidents : vrai nombre de photos dans la liste de la fiche bateau (#1289)

Dans l'onglet Incidents de la fiche bateau, le premier incident affichait toujours « photo manquante », même avec des photos, et les suivants un nombre sans rapport.

- **Cause.** `toIncidentRows` appelait `incidents.map(toIncident)` : `map` passe l'index du tableau en second argument, et `toIncident` le prenait pour `photosCount`. Le compte chargé par `listForBoat` était ignoré.
- **Correctif.** `toIncident` ne reçoit plus que l'incident et lit le compte chargé. Le formulaire d'édition ouvert depuis la liste lit la même valeur : l'option « clôturé » y apparaît dès que l'incident a une photo, et seulement dans ce cas (ou s'il est déjà clôturé). Le refus côté serveur, lui, comptait déjà les photos en base.
- **Tests.** Plusieurs incidents aux nombres de photos différents, dont zéro, dans `boat_transformer.spec.ts` et sur la fiche bateau dans `incident_photos.spec.ts`.
