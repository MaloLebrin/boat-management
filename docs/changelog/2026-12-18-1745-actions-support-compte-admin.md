# 2026-12-18 — Back-office : actions de support sur un compte utilisateur (#1135)

Premières écritures du back-office plateforme hors feature flags, sur la fiche `/admin/users/:id`. Chaque action passe par une confirmation et laisse une entrée dans le journal des actions admin (`/admin/actions`, cible « compte »).

## Actions

- **Couper tous les accès** — `POST /admin/users/:id/revoke-access` : sessions, connexions mémorisées et `sessions_valid_after`, comme après une réinitialisation de mot de passe.
- **Renvoyer l'e-mail de vérification** — `POST /admin/users/:id/verification-email` : proposé seulement si l'adresse n'est pas vérifiée ; le lien précédent devient caduc.
- **Envoyer un lien de réinitialisation** — `POST /admin/users/:id/password-reset` : envoyé au titulaire, jamais affiché à l'admin.
- **Suspendre / lever la suspension** — `POST` / `DELETE /admin/users/:id/suspension`.

## Suspension

- Nouvelle colonne `users.suspended_at` (nullable, jamais sérialisée, index partiel).
- La suspension coupe tous les accès du compte.
- Un compte suspendu est refusé à la connexion, par mot de passe comme par SSO, **après** des identifiants valides : message « Ce compte est suspendu. Contactez le support FleetAi… ». Un mauvais mot de passe garde le message habituel.
- Une session qui aurait survécu est déconnectée à sa requête suivante.
- Liste `/admin/users` : filtre « Suspendus » et pastille ; fiche : alerte de suspension.

## Garde-fous

- Compte démo introuvable, compte anonymisé refusé.
- Pas de coupure d'accès ni de suspension de son propre compte.
- Pas de suspension d'un autre admin plateforme : retirer d'abord son accès (`admin:grant --revoke`).
- Suspendre deux fois, ou lever la suspension d'un compte actif, ne fait rien et ne laisse pas d'entrée au journal.

## Journal

- Nouvelles actions : `userAccessRevoked`, `userVerificationEmailSent`, `userPasswordResetSent`, `userSuspended`, `userUnsuspended` ; nouvelle cible `user`, affichée par l'adresse actuelle du compte et liée à sa fiche.
- Une action dont l'effet n'a pas de transaction (e-mail mis en file) s'exécute dans la transaction du journal : si l'envoi échoue, aucune entrée n'est gardée.
