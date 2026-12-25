# 2026-12-25 — Parcours navigateur du compte et de l'organisation (#1271)

Les réglages du compte et de l'organisation n'avaient presque aucun parcours joué dans un vrai navigateur. Vingt-cinq tests Japa + Playwright (`tests/browser/`) agissent désormais par l'écran, puis vérifient l'écran **et** la base. Aucun code de production n'est modifié.

- **Compte** : double authentification (activation avec un code TOTP calculé, défi à la connexion, code de secours, désactivation), mot de passe oublié et vérification d'adresse par le lien reçu, profil, changement de mot de passe, déconnexion d'un autre appareil, préférences de notification.
- **Organisation** : nom et devise, invitation d'un membre et son annulation, changement de rôle, retrait, journal d'audit filtré.
- **Équipage** : fiche et titre d'un équipier, indisponibilité et affectation à une réservation lues sur le planning.
- **Outils** : logo (Cloudinary simulé), nom et couleur, réglages IA, tags, jeton d'API (affiché une fois, utilisé, révoqué).
- **Imports et exports** : CSV d'entretien et de bateaux de l'aperçu à la ligne en base, export direct et export en arrière-plan réellement téléchargés.
- **Défauts relevés, non corrigés ici** : un membre retiré dont l'organisation active est celle-ci y revient **administrateur** à l'ouverture de `/settings/members` ; un `BaseSelect` rendu par le serveur affiche sa première option au lieu de la valeur enregistrée, et l'enregistre ; les pluriels ICU à branche `=0` s'affichent bruts ; la marque blanche n'atteint pas la plupart des e-mails ni l'interface.
