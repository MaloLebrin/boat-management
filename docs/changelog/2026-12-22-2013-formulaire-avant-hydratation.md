# 2026-12-22 — Un formulaire soumis avant l'hydratation ne renvoie plus de 419 (#1197)

Sur une connexion lente, ou avec un JavaScript bloqué ou en erreur, valider le formulaire de connexion affichait la page « session expirée » (419). Même effet à l'inscription, au mot de passe oublié et à la réinitialisation.

- **Cause.** Tant que Vue n'a pas pris la main, c'est le navigateur qui envoie le formulaire. Le HTML du serveur ne contenait aucun champ `_csrf`, et l'en-tête `X-XSRF-TOKEN` n'est posé que par le client Inertia : Shield refusait la requête.
- **Correctif.** Nouveau composant `components/auth/CsrfField.vue`, posé dans les `<Form>` publics. Il rend le champ caché `_csrf` dans le HTML du serveur, depuis la nouvelle prop partagée `csrfToken`, servie seulement sur un chargement complet.
- **Retrait après l'hydratation.** Shield lit `_csrf` avant l'en-tête : un champ laissé en place ferait échouer une soumission Inertia dès que le jeton de la page est périmé. Le champ disparaît donc une fois la page hydratée.
- **Écrans couverts.** Connexion, second facteur, inscription, inscription sur invitation, mot de passe oublié, réinitialisation, renvoi de l'e-mail de vérification, désinscription des notifications et du digest.
- **Sécurité.** La protection CSRF est inchangée : aucune route n'est ajoutée aux exclusions de Shield, un jeton absent ou venu d'une autre session est toujours refusé.
- **Tests.** `tests/functional/security/csrf_before_hydration.spec.ts` rejoue le vrai Shield sur le vrai rendu serveur des neuf écrans, puis le POST natif ; `tests/inertia/csrf_field_hydration.spec.ts` vérifie le retrait du champ sans écart d'hydratation.
