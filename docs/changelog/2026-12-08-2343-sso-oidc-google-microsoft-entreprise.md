# 2026-12-08 — Connexion SSO Google / Microsoft pour le plan Entreprise (#874, étape 1)

La home annonçait le SSO pour le plan Entreprise sans qu'il existe. Cette étape
livre la connexion OIDC « Continuer avec Google / Microsoft » via
`@adonisjs/ally` ; SAML 2.0 et SCIM restent à faire.

- **Flag de plan.** `PLAN_LIMITS.<tier>.canUseSso` : `true` en Entreprise
  seulement ; `QuotaService.canUseSso()`.
- **Routes.** `GET /auth/sso/:provider/redirect` et
  `GET /auth/sso/:provider/callback` (`google` | `microsoft`, groupe `guest()`,
  throttle du login) ; `PUT /settings/org/sso` (`organization.manage`).
- **Sécurité.** Le paramètre `state` est contrôlé contre un cookie chiffré
  avant tout échange du code. Un compte existant n'est lié que par une adresse
  **vérifiée par l'IdP** et **confirmée chez FleetAi** (#768). Microsoft :
  l'adresse n'est tenue pour vérifiée qu'avec la revendication `xms_edov`
  (parade « nOAuth »), ou pour un compte personnel sur un domaine Microsoft ;
  Google : seulement pour gmail.com ou un compte Workspace (`hd`).
  `auth.sso_login` n'est journalisé qu'une fois la session ouverte (après la
  2FA si elle est active). L'export « Mes données » liste les identités SSO.
  Une autre organisation Entreprise du compte devient courante si la courante
  n'ouvre pas le SSO. Les identités SSO sont supprimées à
  la purge du compte. Le callback a son propre limiteur (60/min par IP). Chaque connexion revérifie le plan Entreprise. Une 2FA
  FleetAi active reste exigée. `code`/`state` ne sont jamais recopiés dans
  l'URL de redirection.
- **Inscription par domaine.** Une organisation Entreprise déclare son domaine
  e-mail (unique, hors messageries grand public, égal au domaine de l'adresse
  confirmée de l'administrateur) et peut ouvrir la création de compte : une
  adresse vérifiée de ce domaine obtient un compte `member` à sa première
  connexion SSO.
- **Base de données.** Table `user_sso_identities` (`provider`, `subject`
  uniques ensemble) ; colonnes `organizations.sso_domain` (unique) et
  `sso_auto_signup`.
- **Configuration.** `GOOGLE_CLIENT_ID/SECRET`, `MICROSOFT_CLIENT_ID/SECRET`,
  `MICROSOFT_TENANT` dans `start/env.ts` et `.env.example` — voir
  `docs/dev/sso.md`. Aucun secret dans le code.
- **UI.** Boutons SSO sous le formulaire de `/login` ; carte « Connexion SSO »
  dans `/settings/org`.
- **Audit.** `auth.sso_login`, `auth.sso_linked`, `auth.sso_signup`,
  `sso.config_changed`.
- **Tests.** `tests/functional/auth/sso.spec.ts` (state, e-mail non vérifié,
  plan refusé, liaison, inscription par domaine, 2FA, réglages),
  `tests/unit/utils/microsoft_id_token.spec.ts`,
  `tests/unit/helpers/sso_domain.spec.ts`, `tests/inertia/sso.spec.ts`.
- **Reste à faire.** SAML 2.0 par organisation, SCIM 2.0, vérification DNS du
  domaine, révocation des sessions SSO côté IdP, guides utilisateur, retrait de
  « SCIM » du marketing.
