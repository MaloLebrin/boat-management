# 2027-01-01 — Annonces plateforme : un bandeau ciblé par plan (#1364)

Lot G de l'épopée #1154. L'exploitant peut prévenir ses clients dans l'app d'une maintenance prévue ou d'une nouveauté.

- **Back-office** : écran `/admin/announcements` (liste, filtre par statut), création (`/create`, `POST`), modification (`/:id/edit`, `PUT /:id`) et suppression (`DELETE /:id`). Champs : `kind` (maintenance, nouveauté), `audience` (toutes ou un plan), `messageFr` et `messageEn` (texte simple, 280 caractères), `startsAt` et `endsAt` à l'heure de Paris.
- **Bandeau** dans l'app connectée, dans la langue de l'utilisateur. Un seul à la fois, les maintenances d'abord ; le fermer montre le suivant. La fermeture est retenue par le navigateur, et modifier l'annonce la réaffiche.
- **Ciblage** sur `organizations.plan` : un plan offert compte comme un plan payé, une organisation sans abonnement est en Starter, un compte sans organisation ne voit que les annonces à tous. Les propriétaires de bateaux ne voient que les maintenances.
- **Calcul à la lecture** : prop partagée `platformAnnouncements`, une requête indexée par visite complète, sans cache de process. Aucun envoi en masse, ni notification, ni e-mail.
- **Arrêter une annonce** : lui donner une fin passée la garde dans la liste ; la supprimer la retire.
- **Journal** : `announcementCreated`, `announcementUpdated`, `announcementDeleted`, avec un extrait du message, la fin et les champs changés.
- **Migration** : table `platform_announcements`.
- **Tests** : `tests/functional/admin/announcements.spec.ts`, `tests/inertia/announcement_banner.spec.ts`, `tests/inertia/admin_announcements.spec.ts`, et les trois pages au registre navigateur.
