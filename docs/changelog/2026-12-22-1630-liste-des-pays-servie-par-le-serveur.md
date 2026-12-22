# 2026-12-22 — Liste des pays : même contenu côté serveur et navigateur (#1190)

Sur `/ports/new`, le `<select>` Pays affichait des centaines d'écarts d'hydratation. En production Vue ne corrige pas le DOM : choisir « Terres australes françaises » pouvait enregistrer `IO`.

- **Cause.** `useCountries()` traduisait et triait la liste avec `Intl` à chaque rendu. Node et Chromium n'embarquent pas les mêmes données ICU : libellés et ordre différaient.
- **Correctif.** `countryOptions(locale)` (`shared/helpers/countries.ts`) construit la liste côté serveur, servie dans la prop `countryOptions` (type `CountryOption`, `shared/types/country.ts`). `useCountries()` ne rend plus que `countryName()`.
- **Écrans concernés.** `/ports/new`, `/ports/:id/edit`, et le pavillon de `/boats/new` et `/boats/:id/edit`, qui avait le même défaut. L'ordre ne change pas : onze pavillons courants, puis tri sur le nom traduit.
- **Données.** Un pays enregistré avant ce correctif a pu être décalé ; rien ne permet de le repérer en base, il se corrige à la main sur la fiche.
- **Tests.** `tests/browser/country_select.spec.ts` (aucun écart d'hydratation sur les quatre formulaires, avec l'ICU réel de Node et de Chromium), `tests/unit/helpers/countries.spec.ts` (contenu et tri), `tests/inertia/country_selects.spec.ts` (liste rendue telle quelle).
