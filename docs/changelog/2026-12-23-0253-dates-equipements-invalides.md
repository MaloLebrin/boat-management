# 2026-12-23 — Équipements : une date invalide ne provoque plus d'erreur 500

Envoyer une date invalide pour un équipement provoquait une erreur 500, à l'ajout comme à la modification.

- **Cause.** Les validateurs acceptaient n'importe quel texte comme date : c'est la base qui refusait la valeur.
- **Correctif.** `equipmentDate()` (`app/validators/boat_equipment.ts`) exige une date réelle au format `YYYY-MM-DD`. Elle s'applique à `manufacturedAt` (moteur, voile, gréement) et à `purchasedAt` (équipement générique, équipement de sécurité, pièce moteur). L'erreur s'affiche sous le champ, qui y est nommé « date de fabrication » et non `manufacturedAt`.
- **Inchangé.** Un champ vide ou absent efface toujours la date.
- **Tests.** `tests/functional/boats/equipment_dates.spec.ts` : les six équipements, à l'ajout et à la modification.
