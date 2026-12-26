# 2026-12-25 — Parcours navigateur : back-office, portails, rapports et notifications (#1272)

Lot de l'épopée e2e #1273 : la suite navigateur couvre les parcours clés de ces domaines, jusqu'ici prouvés en HTTP seulement.

- **Back-office.** Créer une organisation et y faire entrer son responsable par le lien reçu, la retrouver et la consulter, transférer la propriété, surcharger le quota IA ; suspendre et réactiver un compte, envoyer un lien de réinitialisation, demander puis annuler une suppression ; impersonation aller-retour ; flag global et exception d'organisation, avec leur effet chez le client ; message de contact traité ou archivé ; abonnements, jobs en échec et journal.
- **Portails.** Propriétaire : demande au gestionnaire, accord ou refus d'un devis, dépenses partagées. Mécanicien : ses tâches ou toute la flotte, report d'une intervention.
- **Rapports et notifications.** Filtres et export CSV ; cloche, lecture, « tout marquer lu », suppression ; désabonnement d'une famille d'e-mails et du résumé hebdomadaire.
- **Simulateur.** Partage lu par un autre visiteur, rapport par e-mail, ajout du bateau à la flotte d'un compte connecté.
- **Défauts constatés, non corrigés ici.**
  - Demander le rapport du simulateur pour une longueur décimale (8,5 m) répond 500 : `simulator_leads.length_m` est un entier.
  - Ce rapport ignore la zone d'hivernage choisie : ses montants diffèrent alors de ceux de l'écran.
  - `t()` affiche brut un pluriel ICU qui contient `=0` ou une variable imbriquée (`{count, plural, =0 {…} …}`), par exemple dans `/settings/org` et `/admin/organizations`.
  - Un `BaseInput` ou un `BaseSelect` sans `id` n'est pas relié à son libellé : le champ n'a pas de nom accessible.
