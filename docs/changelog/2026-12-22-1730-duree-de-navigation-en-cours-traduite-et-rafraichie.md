# 2026-12-22 — Sortie en cours : durée écoulée traduite et tenue à jour (#1193)

La carte « En navigation » de la fiche bateau affichait « for 2j 5h30 » en anglais, et la durée restait figée tant que la page n'était pas rechargée.

- **Cause.** `NavigationActiveCard.vue` assemblait la durée dans le code, avec l'abréviation française « j ». Elle lisait aussi l'horloge pendant le rendu : le serveur et le navigateur pouvaient tomber sur deux minutes différentes (écart d'hydratation), et rien ne relançait le calcul ensuite.
- **Libellé.** `navigation_logs.active.elapsed` reçoit `{hours}` et `{minutes}` ; la nouvelle clé `navigation_logs.active.elapsedDays` ajoute `{days}` à partir de 24 h. L'anglais affiche « for 2d 5h30 », le français garde « depuis 2j 5h30 ».
- **Calcul.** Nouveau composable `useElapsedTime()` (`inertia/composables/use_elapsed_time.ts`) : rien au rendu serveur ni au premier rendu client, calcul après le montage, rafraîchissement toutes les 30 s, minuterie coupée au démontage. La durée apparaît donc juste après l'affichage de la page.
- **Tests.** `tests/inertia/navigation_active_card.spec.ts` : libellés dans les deux langues, départ dans le futur, rafraîchissement, arrêt de la minuterie, hydratation quand la minute change.
