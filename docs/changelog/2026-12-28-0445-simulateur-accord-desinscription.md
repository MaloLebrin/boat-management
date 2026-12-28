# 2026-12-28 — Simulateur : accord, désinscription et bateau conservé dans les e-mails (#1314)

- **Accord.** Laisser son adresse suffit pour recevoir le rapport. Une case à part, non cochée, demande l'accord pour les deux relances (J+3 et J+7) ; sans elle, aucune ne part. La dernière réponse vaut.
- **Vérification à l'envoi.** Une relance ne part que si l'accord tient toujours et si aucun compte n'existe à cette adresse.
- **Adresses déjà enregistrées.** Elles n'ont pas d'accord et ne reçoivent plus de relance, même déjà programmée. La migration clôt aussi celles qui attendaient en file déjà rédigées.
- **Désinscription.** Les relances, et le rapport quand l'accord est donné, portent un lien signé et les en-têtes `List-Unsubscribe`. `GET /:locale/simulator/unsubscribe/:token` demande confirmation, `POST` désinscrit (exempté de CSRF, comme les autres liens de désinscription).
- **Bateau conservé.** « Créer mon compte » passe par `GET /:locale/simulator/signup/:token`, qui remet en session le bateau de cet e-mail ; il est créé avec le compte.
- **Adresse enregistrée telle quelle.** Les points et suffixes d'une adresse Gmail ne sont plus retirés : l'adresse correspond à celle du compte.
- **Base.** `simulator_leads` gagne `follow_up_consent_at`, `year_built` et `navigation_category`.
- **Politique de confidentialité.** Elle décrit le rapport, les relances et comment les arrêter.
