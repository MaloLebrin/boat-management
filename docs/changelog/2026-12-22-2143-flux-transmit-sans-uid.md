# 2026-12-22 — Flux Transmit sans `uid` : 400 au lieu de 500 (#1245)

Un `GET /__transmit/events` sans `uid` répondait 500 et laissait une entrée `ERROR` dans les logs. La route est ouverte aux anonymes ; le client officiel envoie toujours un `uid`, seules les requêtes mal formées étaient touchées.

- **Cause.** `@adonisjs/transmit` lève une exception quand `uid` manque ou est vide. Un tableau ou un objet, lui, passait et servait d'identifiant au flux.
- **Correctif.** `start/transmit.ts` pose une garde sur la route : sans chaîne non vide, la réponse est 400, comme pour un abonnement sans canal (#1198). Le flux d'un client valide ne change pas.
- **Tests.** `tests/functional/notifications/transmit_events.spec.ts` : `uid` absent, vide, blanc, tableau, objet, et ouverture normale du flux.
