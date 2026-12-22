# 2026-12-22 — Abonnement Transmit sans canal : 400 au lieu de 500 (#1198)

Un `POST /__transmit/subscribe` sans `channel` répondait 500 et laissait une entrée `ERROR` dans les logs. Le client officiel envoie toujours un canal : seules les requêtes mal formées étaient touchées.

- **Cause.** `@adonisjs/transmit` passe `channel` sans contrôle à la recherche du canal sécurisé, qui appelle `charCodeAt` dessus. Tout ce qui n'est pas une chaîne plantait : canal absent, `null`, vide, nombre, booléen, tableau ou objet.
- **Correctif.** `start/transmit.ts` pose une garde sur la route d'abonnement : sans chaîne non vide, la réponse est 400, comme pour un canal refusé. Elle passe après Shield et l'authentification, et avant l'autorisation du canal, toutes trois inchangées.
- **Désabonnement.** `POST /__transmit/unsubscribe` n'a pas ce défaut : il ne cherche pas de canal sécurisé, une requête mal formée y est sans effet (204). Comportement inchangé, désormais testé.
- **Tests.** `tests/functional/notifications/transmit_subscribe.spec.ts` : canaux invalides, requête anonyme, abonnement puis désabonnement sur un vrai flux SSE, refus du canal d'un autre utilisateur.
