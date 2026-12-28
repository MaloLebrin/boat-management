# 2026-12-28 — Simulateur : accord, désinscription et bateau conservé dans les e-mails (#1314)

- **Accord.** Laisser son adresse suffit pour recevoir le rapport. Une case à part, non cochée, demande les deux relances ; elles ne partent qu'après confirmation depuis l'e-mail du rapport (`/:locale/simulator/confirm/:token`), 3 et 7 jours plus tard. Personne ne peut donc y inscrire l'adresse d'un autre. La dernière réponse vaut.
- **Une séquence par accord.** Accepter de nouveau, après une désinscription ou des mois plus tard, relance une séquence complète.
- **Vérification à l'envoi.** Une relance ne part que si l'accord tient toujours et si aucun compte n'existe à cette adresse.
- **Adresses déjà enregistrées.** Elles n'ont pas d'accord et ne reçoivent plus de relance, même déjà programmée. La migration clôt aussi celles qui attendaient en file déjà rédigées.
- **Désinscription.** Les relances, et le rapport quand l'accord est demandé, portent un lien signé et les en-têtes `List-Unsubscribe`. `GET /:locale/simulator/unsubscribe/:token` demande confirmation, `POST` désinscrit (exempté de CSRF, comme les autres liens de désinscription).
- **Bateau conservé.** « Créer mon compte » passe par `GET /:locale/simulator/signup/:token`, qui remet en session le bateau de cet e-mail ; il est créé avec le compte.
- **Déjà un compte.** Le bouton du rapport devient « Ajouter ce bateau à ma flotte ». Après connexion si besoin, `GET /simulator/add-boat` montre l'estimation et crée le bateau en un clic. `POST /boats/from-simulator` exige désormais le droit `boats.create` : un propriétaire de bateau pouvait en ajouter un.
- **Adresse enregistrée telle quelle.** Les points et suffixes d'une adresse Gmail ne sont plus retirés : l'adresse correspond à celle du compte.
- **Lien invalide.** Il affiche la page 404 au lieu d'une réponse vide.
- **Base.** Nouvelle table `simulator_follow_up_consents` (demande, confirmation, retrait : la preuve reste après une désinscription) ; `simulator_leads` gagne `year_built` et `navigation_category`.
- **En-tête des e-mails.** Le logo FleetAi (`public/email-logo.png`) précède le nom dans tous les e-mails envoyés sous la marque FleetAi. En marque blanche, l'en-tête garde le logo ou le nom de l'organisation.
- **Politique de confidentialité.** Elle décrit le rapport, les relances et comment les arrêter.
