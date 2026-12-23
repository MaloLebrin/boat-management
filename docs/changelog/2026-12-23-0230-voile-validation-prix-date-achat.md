# 2026-12-23 — Voiles : le prix et la date d'achat sont validés

Un prix ou une date d'achat invalide sur une voile provoquait une erreur 500, et un prix négatif était enregistré.

- **Cause.** Le validateur des voiles acceptait n'importe quel texte pour `purchasePrice` et `purchasedAt` : c'est la base qui refusait la valeur.
- **Correctif.** Le prix est un nombre de 0 à 99 999 999,99, avec deux décimales au plus. La date est au format `YYYY-MM-DD`. Une valeur invalide affiche l'erreur sous le champ, à l'ajout comme à la modification, avec le nom du champ traduit (« prix d'achat », « date d'achat »).
- **Champ absent.** `PUT /boats/:boatId/sails/:sailId` sans `purchasePrice` ou `purchasedAt` laisse la valeur enregistrée. Un champ envoyé vide l'efface toujours.
- **Contrat de props.** `toBoatSailFormRow` et la page `boats/sail_edit` partagent le type `BoatSailFormRow` : un champ oublié côté serveur casse désormais le typecheck.
- **Tests.** `tests/functional/boats/equipment_purchase_price.spec.ts` : valeurs refusées et bornes acceptées, champ absent, champ vidé.
