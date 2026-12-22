import { countryName as renderCountryName } from '../../shared/helpers/countries'
import { useT } from './use_t'

/**
 * Nom d'un pays pour les écrans Inertia (#580).
 *
 * Même contrat que `useDateFormat()` : le composable lie la locale réactive de
 * l'app une fois pour toutes, pour qu'aucun composant n'ait à passer — ni à
 * oublier — la locale, et donc à retomber sur celle du navigateur.
 *
 * La **liste** des pays d'un `<select>` ne se construit pas ici : elle arrive du
 * serveur dans la prop `countryOptions` (#1190), voir `countryOptions()` dans
 * `shared/helpers/countries.ts`.
 */
export function useCountries() {
  const { locale } = useT()

  return {
    /** Nom du pays dans la locale de l'app, repli sur la valeur brute (#580). */
    countryName: (code: string | null | undefined) => renderCountryName(code, locale.value),
  }
}
