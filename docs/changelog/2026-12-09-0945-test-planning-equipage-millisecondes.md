# 2026-12-09 — Test du planning d'équipage rendu déterministe

`tests/functional/crew/crew_planning.spec.ts` échouait par intermittence en CI (« refuse un équipier déjà embarqué sur une réservation qui se chevauche »).

- **Cause** : le helper `reservationIn` fixait l'heure à 10:00:00 sans remettre les millisecondes à zéro. Deux réservations créées à quelques millisecondes d'intervalle, de part et d'autre d'un changement de seconde, pouvaient se chevaucher de quelques centaines de millisecondes ; le service, qui compare les créneaux à la milliseconde, refusait alors l'affectation sur la réservation consécutive.
- **Correctif** : `set({ hour: 10 }).startOf('hour')` — chaque réservation commence exactement à 10:00:00.000.
- Aucun changement de code applicatif ni de comportement.
