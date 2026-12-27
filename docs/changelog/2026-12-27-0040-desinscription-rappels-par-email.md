# 2026-12-27 — Désinscription des rappels par e-mail et du résumé quotidien (#1317)

- **Rappels d'échéance.** Tâches en retard, moteur, inspections, documents et certifications n'avaient ni lien de désinscription ni réglage. Ils se coupent maintenant depuis le pied de l'e-mail ou dans `/settings/notifications`. Nouvelle colonne `users.deadline_reminder_email`, à `true` par défaut.
- **Bateaux et ports incomplets.** Ces deux rappels suivent le réglage « Conseils et relances » (`users.lifecycle_emails`, #1318) et portent son lien.
- **Résumé quotidien.** Il reçoit aussi un lien. Il arrête toutes les notifications par e-mail et vide celles en attente : couper le seul résumé aurait fait repartir un e-mail par notification.
- **Page de désinscription.** `GET /notifications/unsubscribe/:token` confirme sans rien changer, `POST` désinscrit. Les liens déjà envoyés restent valables. La prop `family` de la page devient `target`.
- **Bouton « Se désabonner » des messageries.** Notifications, résumé, rapports de flotte et rappels portent aussi les en-têtes `List-Unsubscribe` et `List-Unsubscribe-Post`. `/notifications/unsubscribe/:token` et `/reports/digest/unsubscribe/:token` sont exemptées de CSRF, car Gmail ou Apple Mail postent sans session ; le jeton signé authentifie l'appel.
- **Réglages.** Bloc « Rappels par e-mail » : case « Rappels d'échéance » (`deadlineReminders`, facultatif dans `PUT /settings/notifications/preferences`), proposée aux seuls admins, et « Conseils et relances ».
- **Inchangé.** Les e-mails de service restent sans désinscription : sécurité, mot de passe, factures et leurs relances, contrats, réservations, quotas, abonnement. Les relances du simulateur sont traitées dans #1314.
