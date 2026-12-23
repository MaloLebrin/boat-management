# 2026-12-23 — Modifier un équipement n'efface plus son prix ni sa date d'achat

Enregistrer un équipement générique ou de sécurité depuis la fiche bateau, même sans toucher à ces champs, vidait son prix d'achat et sa date d'achat.

- **Cause.** `GET /boats/:id` ne transmettait ni `purchasePrice` ni `purchasedAt`. Les deux formulaires d'édition les affichaient vides, les renvoyaient vides, et l'enregistrement écrivait `null`.
- **Correctif.** La fiche bateau transmet les deux champs : le prix en nombre, la date au format `YYYY-MM-DD`. Les deux formulaires les préremplissent.
- **Champ absent.** `PUT /boats/:boatId/generic-equipment/:itemId` et `PUT /boats/:boatId/safety-equipment/:itemId` sans `purchasePrice` ou `purchasedAt` laissent la valeur enregistrée. Un champ envoyé vide l'efface toujours.
- **Validation.** À l'ajout comme à la modification, une date invalide ou un prix supérieur à 99 999 999,99 affiche l'erreur sous le champ au lieu d'une erreur 500. Un prix de 0 est désormais accepté : un article à prix nul, une fois prérempli, serait sinon impossible à enregistrer.
- **Droits.** La fiche bateau exige `boats.view` (admin et membre), comme les pages d'équipement qui affichent déjà ce prix. Un mécanicien ou un propriétaire de bateau reçoit une 403.
- **Données déjà effacées.** Le correctif ne les restaure pas : elles sont à ressaisir.
- **Tests.** `tests/functional/boats/equipment_purchase_fields.spec.ts` et `tests/inertia/equipment_edit_purchase_prefill.spec.ts`.
