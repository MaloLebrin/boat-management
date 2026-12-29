# 2026-12-29 — Back-office : leads du simulateur et export CSV (#1335)

Les prospects du simulateur public n'étaient visibles qu'en interrogeant la base.

- **Écran.** `GET /admin/simulator-leads`, en lecture seule, réservé aux admins plateforme (404 sinon) : indicateurs (leads, convertis, taux de conversion, accords confirmés, partages), puis la liste des leads avec recherche par e-mail et filtres par dernier contact, type de bateau, langue, conversion et accord. Entrée « Leads du simulateur » au menu et tuile sur `/admin`.
- **Conversion.** Un lead est converti si un compte à la même adresse a été créé après son premier contact. Un compte plus ancien le classe « déjà client », hors du taux.
- **Même adresse Gmail.** Les points et le suffixe `+…` d'une adresse Gmail ne comptent plus dans le rapprochement. La règle vaut aussi pour le simulateur : il ne relance plus un inscrit dont l'adresse ne diffère que par là, et lui propose d'ajouter le bateau à sa flotte.
- **Relances.** J+3 et J+7 du dernier accord : non programmée, programmée, envoyée, non envoyée ou en échec. Une relance abandonnée (accord retiré, compte créé) s'affiche « non envoyée », pas « programmée ».
- **Export.** `GET /admin/simulator-leads/export` rend un CSV des filtres en cours, toutes pages comprises, avec les états d'usure, l'hivernage et l'accord. Chaque export est consigné au journal (`simulatorLeadsExported`) avec son nombre de lignes, sans recherche ni adresse.
- **Tests.** État des relances (unitaire), rapprochement d'adresses (intégration), accès, indicateurs, filtres, pagination et export (fonctionnel), écran (Vitest), parcours complet (navigateur).
