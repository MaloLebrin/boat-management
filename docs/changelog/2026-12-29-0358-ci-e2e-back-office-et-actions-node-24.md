# 2026-12-29 — CI : e2e du back-office réparés, actions GitHub sous Node.js 24

Les shards `test-e2e` échouaient sur `main`, et chaque job affichait « Node.js 20 is deprecated ».

- **Cause (e2e).** Le helper `openAdminSection` (`tests/browser/admin_helpers.ts`) cherchait le `<nav>` « Back office sections », retiré de la sidebar par la #1341 : tous les parcours qui ouvrent une rubrique du back-office expiraient au bout de 30 s.
- **Correctif (e2e).** Le helper vise la liste nommée par son titre (« Back office »), qui a remplacé ce `<nav>`.
- **Correctif (avertissements).** Actions de `ci.yml` et `docker.yml` montées vers une version majeure qui tourne sous Node.js 24 : `checkout` v7, `setup-node` v7, `pnpm/action-setup` v6, `cache` v6, `upload-artifact` v7, `download-artifact` v8, `docker/setup-buildx-action` v4, `docker/build-push-action` v7, `docker/login-action` v4, `tailscale/github-action` v4.
