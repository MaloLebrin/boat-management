# 2026-12-25 — Tests navigateur : argent et location (#1269)

La suite navigateur couvre désormais les parcours clés de la location et de la facturation. Chaque test agit sur l'écran, puis relit la base. Aucun changement de comportement dans l'application.

- **Réservations.** Créer pour un client connu au prix estimé, modifier dates et prix, annuler, supprimer, encaisser l'acompte puis le solde ; affecter un skipper et le retirer.
- **États des lieux.** Saisir le départ puis le retour et lire la comparaison ; relever un dommage, corriger, supprimer ; faire signer au doigt, figer, envoyer au client.
- **Factures.** Devis de deux lignes converti en facture, brouillon modifié, envoi par e-mail puis encaissement, avoir partiel, suppression d'un brouillon ; lien de paiement créé par le loueur et payé par son client sur `/pay/:token`.
- **Réservation publique.** Choix du bateau, des dates et envoi de la demande sur `/book` ; ouverture de la page par le loueur.
- **Clients et saisons tarifaires.** Créer, modifier, supprimer.
- **Abonnement.** Passage au plan Pro annuel avec code promo, et connexion du compte Stripe du loueur. Stripe est simulé et la redirection interceptée dans le navigateur.
- **Défauts constatés, non corrigés ici.** Un champ `BaseField` sans `id` affiche un libellé qui n'est rattaché à aucun contrôle : les formulaires de réservation, de facture, de client et de saison n'ont pas de nom accessible. Sur l'écran d'état des lieux, les deux formulaires partagent les mêmes `id` : cliquer un libellé du retour place le curseur dans le champ du départ.
