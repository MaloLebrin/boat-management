# 2026-12-22 — Un message de contact envoyé avant l'hydratation n'est plus perdu (#1246)

Sur une connexion lente, ou avec un JavaScript bloqué ou en erreur, valider le formulaire de contact rechargeait la page, vide, sans avertissement. Rien n'arrivait au serveur.

- **Cause.** Le HTML du serveur contenait un `<form>` sans `method` ni `action`, et des champs sans `name` : le navigateur faisait un GET sans aucune donnée. La section était aussi invisible sans JavaScript, à cause de l'animation `.reveal`.
- **Correctif.** Le formulaire porte `method`, `action`, un `name` par champ et `<CsrfField />`. Le sujet et la taille de flotte sont de vrais boutons radio, de même apparence. La section n'est plus animée au défilement.
- **Après l'envoi.** La page revient sur le formulaire : confirmation si le message est parti, sinon les erreurs avec la saisie conservée (nouvelle prop `contactRefusal`). Un refus natif rend la page directement, en 422 : un long message ne tiendrait pas dans le cookie de session.
- **Saisie pendant le chargement.** Ce qui est tapé avant l'hydratation est repris par Vue au lieu d'être effacé.
- **Page de réservation.** Même défaut dans `PublicBookingRequestForm.vue` quand les dates sont déjà dans l'URL. Le calendrier exige JavaScript : le bouton d'envoi reste donc inactif jusqu'à l'hydratation.
- **Tests.** `tests/browser/contact_without_javascript.spec.ts` rejoue l'envoi réussi et refusé sans JavaScript, puis une hydratation retardée ; `csrf_before_hydration.spec.ts` vérifie que chaque champ du validateur a son `name` et que Shield accepte l'envoi.
