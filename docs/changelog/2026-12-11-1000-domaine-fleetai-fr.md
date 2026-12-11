# 2026-12-11 — Domaine de production : `fleetai.fr`

Le domaine public de l'app passe de `fleetai.app` à **`fleetai.fr`** (site marketing et app sur le même hôte, sans sous-domaine `app.`).

- **URL canonique** : `SITE_URL` (`shared/helpers/locale_path.ts`) vaut `https://fleetai.fr` — sitemap, `hreflang`, Open Graph et JSON-LD (`resources/views/inertia_layout.edge`) suivent ; `public/robots.txt` pointe vers `https://fleetai.fr/sitemap.xml`.
- **Adresses e-mail** : `support@`, `hello@`, `press@`, `partners@`, `privacy@`, `noreply@` et `demo@` passent en `@fleetai.fr` (pages auth, contenus marketing et légaux EN/FR, `marketing_content_service.ts`, défaut de `DEMO_EMAIL`, CI).
- **`.env.example`** : `APP_DOMAIN=fleetai.fr` et `APP_URL=https://fleetai.fr` en production.
- Mentions dans la base de connaissance du copilote, la doc API, le guide Signal K et les aperçus d'e-mails de dev mises à jour.

## À faire hors code au déploiement

- `.env` de production : `APP_URL=https://fleetai.fr`, `APP_DOMAIN=fleetai.fr`, `MAIL_FROM_ADDRESS`, `CONTACT_INBOX_EMAIL`, `LEGAL_CONTACT_EMAIL`, `DEMO_EMAIL`.
- DNS de `fleetai.fr` vers le serveur (Caddy obtient le certificat), domaine d'envoi vérifié chez Resend, boîtes de réception des adresses ci-dessus.
- SSO Google / Microsoft : déclarer les nouvelles URI de rappel `https://fleetai.fr/auth/sso/{google,microsoft}/callback`.
- Webhooks Stripe et plugins Signal K déjà installés (leur `endpoint`) à repointer vers `fleetai.fr`.
- Compte démo : un compte `demo@fleetai.app` existant n'est pas renommé ; régler `DEMO_EMAIL` ou recréer le compte.
