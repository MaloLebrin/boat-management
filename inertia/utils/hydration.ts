import { readonly, ref } from 'vue'

/**
 * Vrai pendant l'hydratation du HTML serveur, et seulement là (#1193).
 *
 * Écrit uniquement par `mountPage()`, appelé dans le navigateur : ce `ref` de
 * module ne change jamais pendant un rendu serveur (#1074).
 */
const hydrating = ref(false)

export const isHydrating = readonly(hydrating)

/**
 * Monte la page Inertia. Si le serveur a déjà rempli le conteneur, le premier
 * rendu client se fait avec `isHydrating` à vrai ; les rendus qui le lisent sont
 * rejoués juste après, avant que le navigateur ne peigne.
 */
export function mountPage(el: Element, mount: () => void): void {
  hydrating.value = el.hasChildNodes()
  try {
    mount()
  } finally {
    hydrating.value = false
  }
}
