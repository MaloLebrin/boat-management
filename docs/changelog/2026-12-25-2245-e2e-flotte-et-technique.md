# 2026-12-25 — Tests navigateur : flotte et technique (#1270)

Lot « flotte et technique » de l'épopée e2e (#1273) : 30 parcours joués dans le navigateur, qui agissent sur l'écran puis vérifient l'écran et la base. Aucun changement de code de production.

- **Équipements** : moteurs (ajout, modification, heures, suppression) et pièces moteur ; voiles et gréement ; équipements de sécurité et génériques ; batterie et réservoir.
- **Maintenance** : tâche créée, modifiée et clôturée ; saisie rapide ; événement avec pièce ; fiche guidée menée à son terme ; achat d'équipement.
- **Navigation** : incident avec photo jusqu'à la clôture, tâche tirée d'un incident ; sortie ouverte, pointée et clôturée ; plein de carburant.
- **Coûts et documents** : budget (dépense, escale, export CSV), simulateur du bateau, documents PDF et papiers administratifs.
- **Inventaire** : article et comptage ; fournisseur, commande, réception, stock et budget.
- **IA et pièces détachées** : identification et liste de réparation, chat de références, diagnostic de panne, assistant (fournisseur IA simulé).
- **Ports** : création, modification, suppression, ajout d'un ponton.
- **`tests/browser/fleet_tech_helpers.ts`** : champ par libellé visible, retour à un onglet de la fiche bateau, soumission de modale, vignettes Cloudinary simulées.
- **Défauts constatés, non corrigés ici.**
  - Page ouverte par son adresse ou rechargée : les listes déroulantes ignorent la valeur enregistrée. Enregistrer la fiche d'un bateau, d'un moteur, d'une voile ou du gréement écrase alors ces champs.
  - Fiche bateau : un refus de validation referme le formulaire sans message et perd la saisie.
  - Supprimer une fiche d'entretien ignore le refus de la demande de confirmation.
  - Liste des incidents d'un bateau : le nombre de photos est faux (le premier incident est toujours « photo manquante »).
  - Les pluriels avec `=0` s'affichent bruts côté Vue (« {count, plural, =0 … »).
  - Inventaire : le compteur « stock bas » ne bouge pas après un ajout ou un comptage.
  - Formulaires de voile et de gréement : le libellé des notes affiche sa clé (« boats.equipment.notes.label »).
