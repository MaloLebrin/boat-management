# 2026-12-22 — FAQ des pages Aide et Guide : HTML valide (#1196)

Dans les accordéons de `HelpFaqGroupsSection.vue` et `GuideFaqSection.vue`, le `<dt>` de la question se trouvait dans le `<button>`, qui n'accepte que du contenu phrasé. La liste `<dl>` était donc cassée pour les lecteurs d'écran.

- **Structure.** Chaque question est désormais un `<dt><button>…</button></dt>`, suivi de sa réponse `<dd>`.
- **`aria-controls`.** Chaque bouton désigne sa réponse. L'identifiant part de `useId()` : même valeur au rendu serveur et à l'hydratation, unique même avec deux sections sur une page.
- **Réponse repliée.** Elle reste dans le DOM avec l'attribut `hidden`, au lieu d'être retirée par `v-if` : `aria-controls` vise toujours un élément présent, et les réponses figurent dans le HTML servi. Pas de `v-show`, dont l'attribut `style` serait bloqué par la CSP au rendu serveur (#831).
- **Pages concernées.** `GuideFaqSection` sert aussi aux pages fonctionnalité, instruments, installation Signal K, diagnostic IA et pièces IA. L'apparence et le comportement au clavier ne changent pas.
- **Tests.** `tests/inertia/marketing_faq_accordion.spec.ts` hydrate le HTML du serveur et refuse tout avertissement de Vue. `tests/browser/a11y.spec.ts` passe axe sur ces accordéons, repliés et ouverts, dans les deux thèmes ; l'audit porte sur la liste `<dl>`, pas sur la page entière.
