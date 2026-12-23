import { isHydrating } from '~/utils/hydration'

/**
 * Ce que le visiteur a déjà tapé dans un formulaire du HTML serveur, à lire au
 * `setup` (#1246, #1252). `v-model` n'apprend une valeur que par les événements
 * `input` et `change`, et ceux d'avant l'hydratation sont perdus.
 *
 * `null` hors hydratation : rendu serveur, ou page ouverte par une navigation
 * Inertia. Seuls les champs qui portent un `name` sont lus.
 */
export function readTypedDraft(formSelector: string): FormData | null {
  if (!isHydrating.value) return null
  const form = document.querySelector<HTMLFormElement>(formSelector)
  return form ? new FormData(form) : null
}

/** Texte d'un champ du brouillon, vide s'il est absent. */
export function draftText(draft: FormData, name: string): string {
  return String(draft.get(name) ?? '')
}
