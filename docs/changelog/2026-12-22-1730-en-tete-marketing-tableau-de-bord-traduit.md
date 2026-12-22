# 2026-12-22 — En-tête marketing : « Tableau de bord » traduit (#1194)

Sur le site public, un utilisateur connecté voyait un bouton « Dashboard » même en français.

- **Cause.** Le libellé était écrit en dur dans `AppHeader.vue` et `AppHeaderMobileDrawer.vue`. Le sélecteur de langue des mêmes fichiers passait par un ternaire de locale.
- **Correctif.** Le bouton utilise la clé existante `nav.dashboard`. Le sélecteur utilise la nouvelle clé `nav.otherLocale`, qui contient le code de l'**autre** langue (`EN` dans le fichier français, `FR` dans le fichier anglais).
- **Largeur.** « Tableau de bord » reste sur une ligne dans l'en-tête. Sous 360 px, il n'y tient pas : le bouton est masqué et le lien reste accessible dans le menu mobile.
- **Tests.** `tests/inertia/app_header_i18n.spec.ts` monte les deux composants avec les vrais `nav.json`, en français et en anglais. `tests/browser/public_header_narrow.spec.ts` vérifie dans un vrai navigateur le seuil de 360 px : bouton masqué à 359 px et présent dans le menu, visible sur une ligne sans débordement à 360 px.
