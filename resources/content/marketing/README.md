# Contenu des pages marketing statiques

Un fichier par page, lu par `MarketingContentService` (#1067). Le rendu est figé
par `tests/functional/marketing/__fixtures__/` : une modification de ces fichiers
doit laisser les fixtures identiques, sauf changement de copie voulu.

```json
{
  "prefix": "marketing.pricing2.",
  "with": ["pricing"],
  "content": { "meta": { "title": "meta_title" } }
}
```

- `prefix` : préfixe des clés i18n relatives (le texte reste dans
  `resources/lang/{fr,en}/marketing.json`).
- `with` (facultatif) : jeux de paramètres ICU passés à toute clé relative.
- `content` : l'arbre des props. Une **chaîne** est une clé i18n relative ;
  booléens, nombres et `null` sont recopiés tels quels ; un objet dont la
  première clé commence par `$` est une directive :

| Directive                                                        | Rendu                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `{ "$t": "clé", "with": ["diagnosis"] }`                         | clé relative avec paramètres (`pricing`, `diagnosis`, `year`)                        |
| `{ "$key": "marketing.home.faq.item1_q", "with": [...] }`        | clé absolue                                                                          |
| `{ "$lit": "📅" }`                                               | valeur littérale (icône, ton, URL fixe)                                              |
| `{ "$ref": "paths.pricing" }`                                    | texte calculé : `paths.<page>`, `demoLoginPath`, `contactFormHref`, `supportMailto`… |
| `{ "$price": "planPrices.pro.monthly" }`                         | montant du barème (`planPrices`, `modulePrices`, `addonPrices`)                      |
| `{ "$list": "contactFleetSizes" }`                               | liste de valeurs fixes                                                               |
| `{ "$quota": "pro.maxBoats", "bounded": "…", "unlimited": "…" }` | cellule de quota du comparatif (`PLAN_LIMITS`)                                       |
| `{ "$flagRow": "canExport", "label": "…" }`                      | ligne booléenne du comparatif                                                        |
| `{ "$audit": "starter" }`                                        | cellule de rétention de l'audit log                                                  |
| `{ "$legal": "companyName", "label": "…" }`                      | ligne des mentions légales (`config/legal.ts`, « à compléter » si vide)              |
| `{ "$tel": "clé" }` / `{ "$mailto": "clé" }`                     | lien construit sur un libellé traduit                                                |
| `{ "$contactSubjects": "form_subject_" }`                        | options de sujet du formulaire de contact (`CONTACT_SUBJECTS`)                       |

Un montant, un quota ou une limite ne s'écrit jamais en dur ici ni dans la
traduction : il passe par `$price`, une directive de comparatif ou un jeu de
paramètres (#454, #505).

Le type des props rendues est déduit du JSON (`ResolvedMarketingContent`,
`shared/types/marketing.ts`) : pour l'aide et « À propos », `tsc` le compare à
`HelpPageProps` / `AboutPageProps` — une prop renommée ou retirée ne compile plus.
