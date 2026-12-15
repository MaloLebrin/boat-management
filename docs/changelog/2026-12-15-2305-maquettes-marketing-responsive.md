# 2026-12-15 — Maquettes marketing lisibles sur mobile

Sur téléphone, les maquettes d'app des pages marketing (hero de l'accueil, sections fonctionnalités, pages `/fr/gestion-flotte-bateaux`, `/fr/carnet-entretien-bateau`, `/fr/assistant-ia-bateau`, `/fr/instruments-bateau-connectes`…) gardaient leur mise en page desktop : panneau de droite fixe à 160 px, KPI sur 4 colonnes, libellés tronqués (« FLOTTE », « HEURES MOTEUR », « Retard »…).

- **`HomeBrowserFrame`** : cadre en `aspect-[4/5]` sous `sm`, `16/10` au-delà (desktop inchangé).
- **`HomeMockDashboard` / `HomeMockBoatDetail`** : sous `sm`, une colonne comme l'app responsive — contenu (alerte + KPI) puis panneau IA / à venir / emplacement en pleine largeur ; KPI du dashboard en 2×2 ; tableau de flotte et fiche technique masqués.
- **`HomeMockFleetide`** : le chat occupe toute la largeur en mobile (fond de dashboard estompé masqué).
- **`HomeMockInstruments`** : statistiques en 2 colonnes en mobile.
- **`HomeMockPlanning`** : événements du calendrier tronqués avec ellipse au lieu de déborder de la case.
- **`HomeFeatureSection`** : `grid-cols-1` + `min-w-0` — la grille implicite prenait la largeur min-content de la maquette, d'où un défilement horizontal de la page (`/fr/carnet-entretien-bateau` faisait 474 px de large sur un écran de 390 px).
- **Bandeau de logos** : fondu sur les bords du défilement ; avec `prefers-reduced-motion`, les logos passent à la ligne, centrés, sans doublons (`.marquee-clone`, `aria-hidden`).

**Suite de la revue** : le fondu du bandeau porte aussi `-webkit-mask-image` (Safari < 15.4), les doublons du bandeau sont calculés une seule fois (`marqueeLogos`, `{ logo, clone }`) et un test Vitest (`home_hero_announcement.spec.ts`) vérifie qu'ils portent `marquee-clone` et `aria-hidden`. Maquettes vérifiées en EN à 360 et 390 px : aucun débordement.
