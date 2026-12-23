# 2026-12-23 — Modifier une voile n'efface plus son prix ni sa date d'achat

Enregistrer le formulaire d'une voile, même sans toucher à ces champs, vidait son prix d'achat et sa date d'achat.

- **Cause.** `GET /boats/:boatId/sails/:sailId/edit` ne transmettait ni `purchasePrice` ni `purchasedAt`. Le formulaire les affichait vides, les renvoyait vides, et l'enregistrement écrivait `null`.
- **Correctif.** `BoatSailsController.editSail` transmet les deux champs : le prix en nombre (la colonne `decimal` revient en chaîne), la date au format `YYYY-MM-DD`.
- **Fiche voile inchangée.** Elle n'affiche pas ces deux champs et ne les enregistre pas : elle n'est pas concernée.
- **Données déjà effacées.** Le correctif ne les restaure pas : elles sont à ressaisir.
- **Tests.** `tests/functional/boats/equipment_purchase_price.spec.ts` : valeurs servies, voile sans achat, aller-retour du formulaire.
