# 2027-01-01 — Tests navigateur : la connexion attend la session (#1373)

- **Symptôme.** Un parcours du back-office échouait par intermittence en CI : la liste des organisations semblait vide.
- **Cause.** `loginAs()` (plugin navigateur d'`@adonisjs/auth`) lançait la pose du cookie de session sans l'attendre. La visite pouvait partir en anonyme et recevoir un 404.
- **Correctif.** `tests/support/browser_login.ts` fait attendre la session par `loginAs()`, pour toute la suite navigateur.
- **Test.** `tests/browser/login_as_session.spec.ts` ralentit la pose du cookie et vérifie que la connexion est effective.

Aucun changement dans l'application.
