# 2026-12-26 — Simulateur : le rapport par e-mail part aussi pour une longueur décimale (#1276)

Demander le rapport par e-mail pour un bateau de 8,5 m répondait 500, et le contact était perdu.

- **Cause.** `simulator_leads.length_m` était un `integer`, alors que le formulaire et le validateur de `POST /simulator/lead` acceptent les décimales.
- **Correctif.** Une migration passe la colonne en `double precision` : la longueur est gardée sans arrondi et relue en nombre. Les longueurs déjà enregistrées ne changent pas.
- **Retour en arrière.** Le `down()` tronque les décimales (8,5 devient 8), ce qui garde chaque contact dans sa tranche de coûts.
- **Totaux.** `totalMin` et `totalMax` avaient le même écart. Le calcul ne rend que des entiers : le validateur refuse désormais une valeur décimale ou trop grande au lieu de laisser l'enregistrement échouer en 500.
- **Tests.** Envoi du formulaire à 8,5 m avec e-mail du rapport, montants de la bonne tranche, totaux refusés, aller-retour de la migration.
