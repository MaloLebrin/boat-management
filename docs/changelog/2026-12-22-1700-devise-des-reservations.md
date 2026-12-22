# 2026-12-22 — Réservations : montants dans la bonne devise (#1191)

Les listes de réservations (bateau et flotte) et la fiche client affichaient le prix brut suivi de « € » (`1234.5 €`), quelles que soient la devise et la langue.

- **Champ ajouté.** `BoatReservationRow.currency` : devise du tarif du bateau, sinon celle de l'organisation — même règle que le devis né d'une réservation. `BoatPricingService.currencyByBoat()` la résout en deux requêtes, quel que soit le nombre de bateaux, et `toBoatReservationRow()` l'exige en paramètre.
- **Affichage.** `ReservationList.vue`, `FleetReservationList.vue` et `clients/show.vue` passent par `useNumberFormat().formatCurrency()` : `1 234,50 €`, `$1,234.50`.
- **Paiement et caution.** `ReservationPaymentPanel.vue` et `SecurityDepositPanel.vue` utilisaient toujours la devise de l'organisation ; ils suivent maintenant celle de la réservation, pour ne pas contredire la liste.
- **API publique.** `GET /api/v1/reservations` renvoie aussi `currency` (ajout rétrocompatible).
- **Anciennes valeurs.** Un tarif dont la devise n'est pas un code de trois lettres (possible avant #627) prend celle de l'organisation au lieu de faire planter la liste.
- **Limite.** La devise n'est pas figée sur la réservation : changer celle du tarif change l'affichage des réservations passées.
- **Tests.** `tests/functional/reservations/currency.spec.ts` (flotte, bateau, fiche client, API), transformer, et composants Vitest en dollars, euros et francs CFP.
