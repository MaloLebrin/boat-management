# 2026-12-26 — Listes déroulantes : un choix fait pendant le chargement est conservé (#1296, suite de #1284)

Quand la valeur enregistrée n'existe plus dans la liste, `BaseSelect` vide le champ au chargement. Il effaçait aussi une option choisie par l'utilisateur avant la fin de l'hydratation.

- **Correctif.** Le champ n'est vidé que s'il montre encore l'option affichée d'office par le navigateur.
- **Tests.** Un cas ajouté à `base_select_hydration.spec.ts`.
