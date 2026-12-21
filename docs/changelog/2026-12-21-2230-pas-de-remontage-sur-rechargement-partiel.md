# 2026-12-21 — Une visite partielle ne remonte plus la page (#571)

Après le correctif du formulaire bateau, choisir un constructeur faisait encore disparaître puis réapparaître la page en fondu. Pendant ce fondu (environ 300 ms), le champ Modèle à l'écran appartenait à l'ancien formulaire : ce qu'on y tapait était perdu, le focus aussi, et la liste des modèles ne s'ouvrait pas. Enchaîner marque puis modèle, le geste naturel, échouait.

- **Cause.** Le layout `default.vue` clé la `<Transition>` de page sur `page.url`. Un rechargement partiel qui ajoute un paramètre (`?brandId=`) change l'URL et remonte donc toute la page, alors qu'il ne rafraîchit que quelques props.
- **Correctif.** La clé vient de `usePageTransitionKey()` (`inertia/composables/use_page_transition_key.ts`). Elle suit l'URL, sauf pour une visite partielle (`only` / `except`, relevée sur l'événement `inertia:start`) qui reste sur le même chemin. Les navigations normales gardent leur fondu et leur remontage.
- **Portée.** Tous les écrans du layout `default` qui rechargent partiellement en changeant l'URL gardent désormais leur état local, par exemple les formulaires bateau, moteur et équipement (choix d'une marque), l'historique des instruments ou la fenêtre d'historique d'un bateau. Les brouillons `useCatalogFormDraft` restent en filet de sécurité (retour arrière, restauration d'historique).
- **`BaseCombobox`.** Le blur ferme la liste après 120 ms (pour laisser passer le clic sur une option). Ce délai n'était pas annulé par un retour dans le champ : une liste rouverte aussitôt se refermait toute seule. Le focus l'annule désormais. Le remontage de page masquait ce défaut, l'e2e l'a fait apparaître.
- **Tests.**
  - `tests/inertia/use_page_transition_key.spec.ts` : clé conservée sur une visite partielle du même chemin, changée sur une visite complète ou vers un autre chemin.
  - `tests/inertia/base_combobox.spec.ts` : la fermeture différée est annulée par un retour dans le champ.
  - Nouveau e2e `tests/browser/boat_catalog_form.spec.ts` : saisie conservée en enchaînant marque, modèle et changement de marque, sans pause ; voilier sans hauteur de mât renvoyé en erreur de champ, puis créé une fois le mât rempli.
