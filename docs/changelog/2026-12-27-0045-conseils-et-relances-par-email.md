# 2026-12-27 — Conseils et relances par e-mail (#1318)

Un nouvel inscrit ne recevait qu'un rappel « compte sans bateau », et un compte inactif un rappel sans contenu. Deux séries courtes les remplacent, fondées sur l'état réel du compte.

- **Après l'inscription (admins).** J+1 : ajouter un bateau. J+3 : planifier une maintenance. J+7 : ajouter un bateau s'il en manque toujours un, sinon inviter l'équipe si le plan le permet. Une étape déjà faite n'envoie rien.
- **Après une absence (tous rôles).** À 14, 30 et 60 jours, puis silence. L'e-mail liste les tâches en retard, les échéances de documents et de sécurité et les réservations, selon le rôle ; message court s'il n'y a rien.
- **Destinataires.** Compte actif, adresse vérifiée, abonné, hors démo, sans suppression demandée. Au plus un e-mail par personne et par jour, une fois par étape, même avec plusieurs organisations.
- **Désinscription.** Colonne `users.lifecycle_emails` (`true` par défaut), case « Conseils et relances » dans `/settings/notifications`, page `GET /emails/lifecycle/unsubscribe/:token` et `POST` sur la même URL (jeton signé, seule route exemptée de CSRF).
- **En-têtes.** `SendEmailPayload.listUnsubscribeUrl` (facultatif) ajoute `List-Unsubscribe` et `List-Unsubscribe-Post`.
- **Retiré.** Rappels et gabarits `reminder_inactive_account` et `reminder_inactive_login`. Les autres rappels ne changent pas.
- **Au déploiement.** Le premier passage écrit à tous les comptes éligibles absents depuis 14 à 89 jours, une fois chacun.
- **Tests.** `tests/integration/services/lifecycle_email_service.spec.ts` (ciblage, fenêtres, déduplication), `tests/functional/notifications/lifecycle_unsubscribe.spec.ts`, `tests/inertia/notifications_lifecycle_unsubscribe.spec.ts`.
