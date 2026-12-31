# 2026-12-31 — Le jour courant est celui du navigateur, plus celui d'UTC

Entre minuit et 01:00 l'hiver (02:00 l'été) à Paris, plusieurs écrans se croyaient encore la veille : une tâche due le jour même n'était pas en retard, et une facture ou une fiche d'entretien créée à ce moment-là était préremplie à la date de la veille.

- **Cause.** Le jour courant était calculé par `new Date().toISOString().slice(0, 10)`, donc en UTC.
- **Correctif, affichage.** Nouveau composable `useTodayIso()` (`inertia/composables/use_today_iso.ts`), utilisé par `EquipmentTasksSection`, `BoatShowTabTasks` (dont la limite « bientôt » à 30 jours), `BoatShowTabOverview`, `EngineShowTabMaintenance`, `BoatShowTabHistory` (seuil des 12 derniers mois) et `boats/show`.
- **Correctif, saisie.** `BoatMaintenanceSheetsPanel` et `invoices/form` préremplissent leur date avec `todayDateInputValue()`. La fiche d'entretien relit le jour à chaque ouverture : un onglet resté ouvert après minuit ne propose plus la veille.
- **SSR.** Le serveur ne connaît pas le fuseau du navigateur : le HTML serveur et le premier rendu client gardent le jour UTC, puis l'écran passe au jour local, comme les heures de `useDateFormat()` (#1193). Pas d'écart d'hydratation, quel que soit le fuseau du serveur.
- **Tests.** `tests/inertia/today_after_paris_midnight.spec.ts` : chaque écran juste après minuit à Paris, hiver et été, et l'hydratation avec un serveur et un navigateur dans des fuseaux différents.
