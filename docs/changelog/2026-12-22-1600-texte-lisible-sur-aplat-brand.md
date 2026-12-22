# 2026-12-22 — Thème sombre : texte lisible sur les aplats `bg-brand` (#1189)

En thème sombre, `bg-brand` s'éclaircit et `--color-on-brand` devient foncé. Neuf éléments gardaient un `text-white` en dur : avatars des membres, boutons d'envoi du mot de passe oublié et de la réinitialisation, « Nouvelle réservation », pastilles de filtre actives, bouton d'ajout d'équipement.

- **Correctif.** `text-white` → `text-on-brand` (et `hover:text-on-brand`) dans `organization/members.vue`, `SettingsMembersTab.vue`, `auth/forgot_password.vue`, `auth/reset_password.vue`, `ReservationCreateButton.vue`, `BoatTasksFilterPills.vue`, `BoatShowTabEquipment.vue` et `BoatMaintenanceSheetsPanel.vue`. Aucun changement en thème clair, où le jeton vaut blanc.
- **Même passe.** Le bouton de retour du simulateur de coûts d'un bateau (`boats/simulator.vue`) est un `BaseButton` au lieu d'un bouton corail écrit à la main ; le compteur d'incidents ouverts (`navigation/incidents.vue`) passe de `text-coral-500` à `text-danger`.
- **Garde-fou.** Règles ESLint `vue/no-restricted-syntax` (templates) et `no-restricted-syntax` (scripts) sur `inertia/` : `text-white` et un aplat `bg-brand` / `bg-accent` dans la même chaîne de classes font échouer `pnpm lint`. Deux classes posées dans des chaînes séparées ne sont pas vues.
- **Tests.** `tests/unit/hygiene/white_on_brand_lint.spec.ts` : écritures refusées (attribut, liaison, gabarit, script) et acceptées.
