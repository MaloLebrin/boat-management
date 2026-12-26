# 2026-12-26 — Fiche bateau : un refus de validation garde le formulaire et la saisie (#1287)

Sur la fiche bateau, une saisie refusée par le serveur fermait la modale sans message et tout était à ressaisir : papier administratif daté « 31/12/2030 », événement ou fiche d'entretien au titre d'un caractère, plein à 0 L, achat passé à « fait » sans coût réel. Cocher une étape repliait aussi la fiche d'entretien.

- **Cause commune.** La réponse à un formulaire ressert la page sans ses props différées. Elles repassaient à `undefined`, et `BoatShowTabContent` remplaçait l'onglet, donc son formulaire, par le squelette.
- **Deuxième cause.** Un onglet ouvert par un clic change l'adresse sans qu'Inertia le sache. Au retour du formulaire, le layout voyait une nouvelle URL et remontait toute la page.
- **Troisième cause, coût réel.** Ce refus partait en simple toast : Inertia le prenait pour un succès et la modale se fermait.
- **Correctif.**
  - `useKeptDeferredProps` (`inertia/composables/use_kept_deferred_props.ts`) garde les dernières props différées pendant leur rechargement, pour un même bateau seulement. Le squelette reste affiché au premier chargement.
  - `usePageTransitionKey` ne remonte plus la page quand la réponse ramène à l'adresse déjà affichée.
  - `PUT /boats/:boatId/equipment-actions/:actionId` renvoie l'absence de coût réel comme erreur du champ `actualCost`.
- **Composants qui comptaient sur le remontage.** La modale d'événement se vide et le plein rapide de la sortie en cours se ferme après l'enregistrement. Une étape cochée le reste si une note est enregistrée avant le retour des données. Dans l'onglet Instruments, l'inventaire et les courbes restent affichés, et le formulaire avancé suit les réglages de l'assistant.
- **Tests.** `tests/browser/boat_show_refused_form.spec.ts` joue les cas de l'issue, onglet ouvert par son adresse puis par un clic. `boat_show_deferred_tabs`, `use_page_transition_key` et `boat_maintenance_sheet_item_list` couvrent le premier chargement, le changement de bateau et la clé de page.
