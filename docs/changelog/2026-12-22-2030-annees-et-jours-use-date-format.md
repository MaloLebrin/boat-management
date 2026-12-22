# 2026-12-22 — Années et jours affichés par `useDateFormat()` (#1199)

À l'ouest de UTC (Antilles, Amériques, Polynésie), un moteur daté du 1er janvier 2026 s'affichait « Installé en 2025 », et une intervention du 1er janvier portait le jour « 31 » sous le titre « janvier 2026 ».

- **Cause.** Quatre affichages lisaient la date par `new Date(iso).getFullYear()` ou `.getDate()`. Le serveur envoie une date sans heure (`YYYY-MM-DD`), que `new Date()` place à minuit UTC : la veille dans un fuseau négatif. Le serveur, en UTC, rendait la bonne valeur, d'où aussi un écart à l'hydratation. En France métropolitaine, l'affichage était juste.
- **Correctif.** Deux styles ajoutés à `shared/helpers/date_format.ts` et exposés par `useDateFormat()` : `formatYear` (« 2026 ») et `formatDayOfMonth` (« 5 »). Ils gardent le jour du calendrier dans tous les fuseaux.
- **Écrans concernés.** Onglet « Historique » de la fiche bateau, chronologie de l'historique de maintenance, en-tête et onglet « Caractéristiques » de la fiche moteur (`formatYear()` y était dupliqué).
- **Données inchangées.** Seul l'affichage était faux : ni les dates enregistrées, ni les PDF ne sont touchés.
- **Cliquet de taille.** `engine_show.vue` perd une ligne : son plafond passe de 340 à 339.
- **Tests.** `tests/inertia/year_and_day_time_zone.spec.ts` : les quatre affichages au 1er janvier à Los Angeles, en UTC et à Auckland, plus l'hydratation à l'ouest de UTC. Les deux styles sont couverts dans `use_date_format.spec.ts` et `tests/unit/helpers/date_format.spec.ts`.
