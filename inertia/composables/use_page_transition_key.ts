import { usePage } from '@inertiajs/vue3'
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

/** Ce que le composable lit du `detail` de `inertia:start`. */
type StartEvent = CustomEvent<{ visit: { only: string[]; except: string[] } }>

/** Chemin d'une URL Inertia, sans query ni fragment. */
export function pathOf(url: string): string {
  return url.split(/[?#]/)[0]
}

/**
 * Clé de la `<Transition>` de page du layout : elle change à chaque
 * navigation, ce qui rejoue le fondu et remonte la page.
 *
 * Sauf pour une visite **partielle** (`only` / `except`) qui reste sur le même
 * chemin : elle ne fait que rafraîchir quelques props (modèles d'une marque,
 * page suivante d'un historique…). Remonter la page à ce moment effaçait l'état
 * local et, pendant le fondu, avalait ce que l'utilisateur tapait dans le
 * formulaire en train de disparaître (#571).
 *
 * Sauf aussi quand la réponse ramène à l'adresse **déjà affichée** (#1287) : un
 * onglet changé par `history.replaceState` n'est pas connu d'Inertia, qui voit
 * alors une nouvelle URL au retour d'un formulaire. Remonter la page fermait la
 * modale et perdait la saisie refusée.
 *
 * Le type de visite est relevé sur l'événement `inertia:start`, émis
 * uniquement dans le navigateur : en SSR la clé est l'URL de la page, comme au premier rendu client.
 */
export function usePageTransitionKey(): Readonly<Ref<string>> {
  const page = usePage()
  const key = ref(page.url)
  let partialVisit = false
  let displayedAddress = ''
  let remounts = 0
  const onStart = (event: Event) => {
    const { only, except } = (event as StartEvent).detail.visit
    partialVisit = only.length > 0 || except.length > 0
    displayedAddress = window.location.pathname + window.location.search
  }

  // L'événement DOM qu'écoute `router.on('start')`, sans dépendre du routeur.
  onMounted(() => document.addEventListener('inertia:start', onStart))
  onBeforeUnmount(() => document.removeEventListener('inertia:start', onStart))

  watch(
    () => page.url,
    (url, previous) => {
      // Ne vaut que pour la visite qui l'a relevée : un retour du navigateur
      // n'émet pas `inertia:start` et ne doit pas la retrouver.
      const staysInPlace = url.split('#')[0] === displayedAddress
      displayedAddress = ''
      if (partialVisit && pathOf(url) === pathOf(previous)) return
      if (staysInPlace) return
      // Une clé conservée plus haut peut déjà valoir cette URL : la suffixer
      // garantit que la page est bien remontée.
      key.value = url === key.value ? `${url}#${++remounts}` : url
    }
  )

  return key
}
