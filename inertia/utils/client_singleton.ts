/**
 * État de module et SSR (#1074).
 *
 * Le bundle SSR est chargé une seule fois par process : un `ref` déclaré au
 * niveau d'un module y est partagé entre toutes les requêtes. Y écrire pendant
 * le rendu serveur laisse l'état d'un utilisateur en mémoire du serveur, à
 * portée du rendu d'un autre.
 *
 * `createClientSingleton` garde le singleton là où il a un sens — dans le
 * navigateur, où il survit aux navigations Inertia — et rend un état neuf à
 * chaque appel pendant le rendu serveur : rien n'y est partagé, ni entre deux
 * requêtes ni entre deux appelants.
 */
export function isServerRender(): boolean {
  return typeof window === 'undefined'
}

export function createClientSingleton<T>(factory: () => T): () => T {
  let instance: T | undefined
  return () => {
    if (isServerRender()) return factory()
    instance ??= factory()
    return instance
  }
}
