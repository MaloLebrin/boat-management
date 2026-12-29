/**
 * Expression SQL de la boîte aux lettres que désigne une colonne d'adresse
 * (#1335) : deux adresses au même résultat arrivent chez la même personne.
 *
 * **La seule règle de rapprochement entre un lead du simulateur et un compte**,
 * lue par le contrôle avant relance comme par le back-office. Sans casse, et
 * pour Gmail sans les points ni le suffixe `+…`, que Gmail ignore : les leads
 * d'avant #1314 ont été enregistrés sans eux, les comptes avec. Chez les autres
 * fournisseurs, deux adresses différentes restent deux personnes.
 *
 * `column` entre telle quelle dans la requête : jamais une saisie utilisateur.
 */
export function mailboxSql(column: string): string {
  const local = `split_part(split_part(lower(${column}), '@', 1), '+', 1)`
  return `case
    when split_part(lower(${column}), '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(${local}, '.', '') || '@gmail.com'
    else lower(${column})
  end`
}
