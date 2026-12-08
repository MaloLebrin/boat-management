/**
 * Arrondi monétaire au centime — seul helper du dépôt pour ça (#1073).
 *
 * Sert à additionner ou comparer des montants décimaux sans accumuler d'erreur
 * flottante, et à ramener au centime les sommes SQL qui arrivent en `numeric`
 * texte. Ne pas réécrire `Math.round(x * 100) / 100` à la main.
 */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}
