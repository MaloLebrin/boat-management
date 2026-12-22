/**
 * Option de `<BaseSelect>` pays : code ISO 3166-1 alpha-2 et nom dans la locale
 * de l'app. Un alias `type` et non une `interface` : la liste voyage en prop.
 */
export type CountryOption = {
  value: string
  label: string
}
