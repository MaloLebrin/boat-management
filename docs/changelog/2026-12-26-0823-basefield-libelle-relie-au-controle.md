# 2026-12-26 — a11y : le libellé d'un champ sans id est relié à son contrôle (#1279)

Sur les formulaires de réservation, de facture et de client, les filtres du back-office et la demande du propriétaire, un lecteur d'écran annonçait des champs sans nom, et cliquer le libellé ne donnait pas le focus.

- **Cause.** `BaseField` rendait `<label :for="htmlFor">` sans valeur de repli : quand l'appelant ne donnait pas d'`id`, le libellé ne visait rien, et le contrôle n'avait pas d'id à viser.
- **Correctif — `BaseField`.** Sans `htmlFor`, le champ génère un id avec `useId()` (identique au rendu serveur et à l'hydratation), le donne à son contrôle par le slot (`controlId`) et le vise par `for`. Avec `htmlFor`, rien ne change.
- **Champs imbriqués.** Le contexte `FIELD_ARIA_KEY` (#959) transmet cet id : dans `<BaseField label><BaseInput /></BaseField>`, le contrôle reprend l'id visé par le champ englobant. Seul le premier contrôle le reprend, les suivants gardent le leur : aucun id en double.
- **Contrôles secondaires.** Un contrôle placé dans `trailing`, `label-right` ou le slot d'une case à cocher garde son propre id : les contrôles `Base*` déclarent à leur `BaseField` ce qu'il contient (`control="single"` ou `"group"`), et `label-right` est isolé du contexte du champ.
- **Contrôles natifs dans le slot.** Ils sont reliés après le montage, sans modifier l'appelant ; c'est ce qui nomme les sélecteurs de couleur des réglages de marque.
- **Groupes.** Pour `BaseRadio`, `BaseRadioList`, `BaseSegmentedControl` et les radios ou cases natives, le libellé nomme le groupe (`aria-labelledby`) et n'a pas de `for`. Le clic donne le focus à l'option choisie, sinon à la première, sans changer la valeur.
- **`BaseToggle`.** L'`id` passe de l'`<input type="hidden">`, qu'un libellé ne peut pas viser, au bouton `role="switch"`. Cliquer le libellé bascule donc l'interrupteur, comme pour une case à cocher. Cela vaut aussi quand un `id` est fourni (carte de réservation publique).
- **Tests.** `tests/inertia/field_accessible_name.spec.ts` : chaque contrôle seul et imbriqué, groupes, contrôles natifs, ids uniques, rendu serveur puis hydratation, formulaire de réservation, filtres des utilisateurs du back-office et couleurs de marque.
  `tests/browser/data_exports.spec.ts` vise maintenant la fenêtre d'export : les filtres « From » / « To » de la liste des factures, désormais nommés, portent les mêmes libellés.
- **Docs.** `docs/frontend/ui-map.md` (section « Champs de formulaire — libellé relié au contrôle »).
