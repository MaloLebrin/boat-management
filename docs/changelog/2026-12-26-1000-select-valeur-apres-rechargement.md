# 2026-12-26 — Listes déroulantes : la valeur enregistrée reste choisie sur une page ouverte par son URL (#1284)

Ouvrir un formulaire par son URL (ou le recharger), puis l'enregistrer sans toucher aux listes déroulantes, remplaçait les valeurs en base par la première option : devise, propulsion et coque d'un bateau, type et carburant d'un moteur, type de voile ou de gréement.

- **Cause.** `BaseSelect` posait `value` sur le `<select>`. Dans le HTML du serveur, cet attribut n'a aucun effet, et l'hydratation de Vue ne le reprend pas : le navigateur gardait la première option.
- **Correctif.** L'option choisie porte `selected` dès le HTML du serveur. Un choix fait avant l'hydratation est conservé.
- **Valeur absente de la liste.** Le champ reste vide au lieu d'afficher la première option, comme après une navigation interne.
- **Données.** Les valeurs déjà remplacées ne sont pas restaurées : rien ne les distingue d'un choix de l'utilisateur.
- **Tests.** `base_select_hydration.spec.ts` (Vitest) et `prefilled_selects.spec.ts` (navigateur : bateau, moteur, voile, gréement, organisation).
