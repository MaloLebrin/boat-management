# 2026-12-22 — La factory de réservations ne produit plus de réservations confirmées au hasard

Depuis #1180 (PR #1202), la contrainte d'exclusion `boat_reservations_no_confirmed_overlap` refuse deux réservations `confirmed` qui se chevauchent sur un même bateau. `BoatReservationFactory` tirait au hasard son statut (`option` ou `confirmed`) et ses dates. Un test qui créait deux réservations par défaut sur le même bateau échouait donc par intermittence, par exemple `tests/functional/boats/inspection_items.spec.ts` sur la CI de #1212.

- **Correctif.** Le statut par défaut de la factory est désormais `option`, sans tirage. Les dates restent aléatoires. Un test qui a besoin d'une réservation confirmée la demande, avec ses dates, comme la plupart le faisaient déjà.
- **Sans effet sur le code applicatif** : seuls la factory et ses tests changent.
- **Tests.** `tests/integration/factories/boat_reservation_factory.spec.ts` : statut par défaut, et 20 réservations par défaut sur le même bateau. Les deux échouent sans le correctif, le second sur la contrainte d'exclusion.
