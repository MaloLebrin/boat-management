# Domaine — Auth & ACL

## Auth (signup/login/logout)

Référence routes: `start/routes/auth.ts`.

### Signup

- `GET /signup` (guest-only)
  - Controller: `app/controllers/new_account_controller.ts` → `create`
  - Page: `inertia/pages/auth/signup.vue`
- `POST /signup` (guest-only)
  - Controller: `NewAccountController.store`
  - Validation: `signupValidator` (`app/validators/user.ts`) — `firstName`, `lastName`, `email`, `password`, `organizationName`, `organizationType?`, `fleetSize?`, `acceptTerms`. Le schéma doit rester le miroir exact des champs rendus par la page, sinon l'inscription échoue en silence (#448) ; `tests/inertia/signup_form_validator_sync.spec.ts` le vérifie.
  - Service: `UserService.signupWithOrganization`
  - Limiteur: `signupThrottle` (`start/limiter.ts`) — 5/h/IP, route nommée `signup.store`.
    Fenêtre à l'heure et non à la minute : une inscription légitime est rare, et les 10/min
    d'`authThrottle` ne bornent rien sur la durée. 5 plutôt que 3 pour laisser passer une
    marina qui ouvre les comptes de son équipe derrière une IP partagée (#766). Le
    dépassement rend un flash `flash.auth.signupRateLimit` et une redirection, pas une 429
    brute — voir l'allowlist `RATE_LIMIT_FLASH_ROUTES` d'`app/exceptions/handler.ts`.
  - Auth: `auth.use('web').login(user)`
  - Redirect: route `home`
  - Mot de passe : `PASSWORD_MIN_LENGTH` / `PASSWORD_MAX_LENGTH` (`shared/constants/auth.ts`) — mêmes constantes côté formulaire, qui les affiche (#455). `store` connecte l'utilisateur immédiatement, envoie l'e-mail de bienvenue (`EmailQueueService.sendWelcome`) **et** un lien de vérification d'adresse (#768, voir ci-dessous) : l'essai reste sans friction, le compte part simplement non vérifié
  - Promesses affichées : `tests/functional/auth/signup_claims.spec.ts` relit les chaînes servies dans `appT` pour interdire tout retour d'un quota en dur, d'un « illimité » ou d'un essai 14 jours (#455)

### Inscription depuis une invitation (#1112)

- `GET /invitations/accept?token=…` : prop `accountExists`. Un visiteur anonyme sans compte pour l'adresse invitée voit le formulaire `InvitationSignupForm.vue`. Sinon, il voit le bouton de connexion.
- `POST /invitations/register` (`guest()`, nommée `invitations.register`)
  - Controller : `OrganizationInvitationsController.register`
  - Validation : `registerFromInvitationValidator` (`app/validators/organization_member.ts`), avec `token`, `firstName`, `lastName`, `password`, `acceptTerms`. **Pas d'email** : l'adresse est celle de l'invitation.
  - Service : `OrganizationInvitationService.registerFromInvitation`. Tout se fait en une transaction, invitation verrouillée (`forUpdate`) : le compte est créé dans l'organisation qui invite (**aucune organisation créée**), puis `joinOrganization` (partagé avec `accept`) pose l'adhésion, le rôle et le pivot `boat_owners`.
  - Adresse **vérifiée d'office** (`email_verified_at`) : le jeton n'a pu arriver que dans cette boîte. Aucun lien de vérification n'est envoyé.
  - Limiteur : `signupThrottle`, le **même compteur** que `POST /signup`. Le flash `flash.auth.signupRateLimit` passe par `RATE_LIMIT_FLASH_ROUTES`.
  - Ensuite : connexion, session, bienvenue, audit `invitation.accept` (`signup: true`), redirection vers `/dashboard`.
  - Erreurs `DomainError` : `InvitationUnusableError` (lien inconnu, expiré, accepté ou annulé) et `InvitationAccountExistsError` (adresse déjà inscrite, y compris une violation d'unicité de `users.email` en cas de course).
  - Jeton validé à 128 caractères exactement (`INVITATION_TOKEN_LENGTH`).
- **Compte existant** : la page range le jeton en session (`PENDING_INVITATION_TOKEN_SESSION_KEY`) et envoie l'invité sur `/login`. `SessionLoginService.complete` le ramène sur `/invitations/accept` sans query string (la page relit le jeton en session), après la 2FA imposée s'il y en a une. Le jeton est effacé à l'acceptation, au refus, à l'inscription et sur lien mort.

### Vérification d'adresse (#768)

L'inscription créait directement un utilisateur, une organisation et une
session : **rien ne prouvait que l'adresse saisie appartenait à la personne qui
s'inscrivait**. Or cette adresse est le pivot de l'app — clé de connexion,
canal de réinitialisation, cible des invitations, destinataire des factures et
des relances. Ce que cela permettait : s'inscrire avec l'adresse d'un tiers (qui
reçoit alors nos e-mails transactionnels), des comptes jetables en masse, et une
base de contacts dont les bounces dégradent la délivrabilité du domaine.

Le flux reprend le moule de `password_reset_tokens` : jeton en clair envoyé par
e-mail, **hash SHA-256 stocké**, expiration à
`EMAIL_VERIFICATION_TOKEN_TTL_HOURS` (24 h,
`shared/constants/email_verification.ts`).

| Route                               | Accès                                                 | Rôle                                   |
| ----------------------------------- | ----------------------------------------------------- | -------------------------------------- |
| `GET /verify-email`                 | auth                                                  | Écran de rappel, adresse et renvoi     |
| `POST /verify-email/resend`         | auth + `emailVerificationResendThrottle` (5 / 10 min) | Renvoie un lien, invalide le précédent |
| `GET /verify-email/confirm?token=…` | **public** + `authThrottle`                           | Consomme le lien                       |

#### Pourquoi la confirmation est publique

Le lien arrive par e-mail et rien ne dit que la session est encore ouverte dans
le navigateur qui l'ouvre. Exiger d'être connecté renverrait sur `/login` **en
perdant le jeton** — le piège de #770. Le jeton prouve à lui seul la possession
de l'adresse. La route est aussi hors du groupe `guest()`, pour qu'un
utilisateur déjà connecté qui clique puisse confirmer au lieu d'être renvoyé sur
son dashboard.

La redirection vers `/login` passe par `withQs(false)` : sans lui,
`redirect().toPath()` reporte la query string entrante et le jeton se
retrouverait dans `/login?token=…`, donc dans l'historique du navigateur et dans
le `Referer` envoyé aux ressources de la page de connexion. Même fuite que celle
corrigée en #770 — un test la couvre.

#### Portée du blocage

C'est le choix produit de l'issue, et il est délibérément intermédiaire :
**l'app reste accessible sans vérification**, seules les actions qui engagent un
tiers ou de l'argent attendent. Bloquer tout casserait l'essai immédiat que
l'inscription sans friction cherche à offrir ; ne rien bloquer rendrait la
vérification décorative.

`middleware.requireVerifiedEmail()` (`app/middleware/require_verified_email_middleware.ts`)
garde quatre routes :

| Route                                                           | Pourquoi                                              |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| `POST /organization/invitations`                                | l'adresse d'un tiers reçoit un e-mail à notre nom     |
| `POST /invoices/:id/send`                                       | met du courrier à notre nom dans la boîte d'un client |
| `POST /boats/:boatId/reservations/:reservationId/contract/send` | idem                                                  |
| `POST /settings/billing/checkout`                               | engage de l'argent                                    |

`POST /settings/billing/portal` reste **ouvert** : un client déjà payant doit
pouvoir gérer son abonnement, y compris le résilier.

Le rappel passe par `EmailVerificationBanner.vue`, monté dans le layout
applicatif et piloté par le booléen `user.emailVerified` de la prop partagée —
un booléen, pas la date : le front n'a besoin que de savoir s'il doit afficher
la bannière. Sans ce rappel, l'utilisateur découvrirait la garde au moment
d'envoyer sa première facture, sans savoir quoi faire.

#### Comptes antérieurs

La migration les marque **vérifiés**. Ce n'est pas une preuve rétroactive :
c'est le seul choix qui ne casse pas des comptes en service derrière une garde
qu'ils n'ont jamais eu l'occasion de franchir. La garde ne s'applique donc
qu'aux inscriptions postérieures. `UserFactory` fait de même — un utilisateur de
fabrique représente un compte établi, et la garde ne doit pas surgir dans des
tests qui n'ont rien à voir avec elle ; un compte fraîchement inscrit se
construit en remettant `emailVerifiedAt` à `null`.

Couverture : `tests/functional/auth/email_verification.spec.ts` (lien valide,
expiré, déjà consommé, inconnu, sans session ouverte, renvoi qui invalide le
précédent, renvoi indiscernable sur une adresse déjà vérifiée, les deux faces de
la garde).

### Réinitialisation du mot de passe : le jeton hors de l'URL (#770)

Le lien envoyé par e-mail porte le jeton en query string — c'est un lien. Ce
qui est corrigé, c'est qu'il n'y **reste** pas :

- `GET /reset-password?token=…` range le jeton en session
  (`PASSWORD_RESET_TOKEN_SESSION_KEY`, `shared/constants/auth.ts`) et rejoue la
  page **sans query string** ; le formulaire le reçoit en prop et le poste dans
  le corps de la requête. `update` l'oublie de la session une fois consommé.
- `GuestMiddleware` redirige désormais avec `.withQs(false)`. Un utilisateur
  déjà connecté qui clique sur son lien atterrissait sur
  `/dashboard?token=<jeton encore valide>` — donc dans l'historique, dans les
  journaux d'accès du reverse proxy, et dans le `Referer` des sous-requêtes de
  la page (la CSP autorise `res.cloudinary.com` en `imgSrc`).
- `SecurityHeadersMiddleware` (`server.use`, pas Shield, que le kernel retire
  en test) pose `Referrer-Policy: strict-origin-when-cross-origin` sur toutes
  les réponses. Défense indépendante, qui couvre aussi les jetons
  d'invitation — eux aussi en query string.

⚠️ `config/app.ts` garde `forwardQueryString: true` en global. Toute nouvelle
redirection depuis une route qui porte un paramètre sensible doit donc s'en
extraire explicitement avec `.withQs(false)`.

### Login

- `GET /login` (guest-only)
  - Controller: `app/controllers/session_controller.ts` → `create`
  - Page: `inertia/pages/auth/login.vue`
- `POST /login` (guest-only)
  - Controller: `SessionController.store`
  - `User.verifyCredentials(email, password)`
  - si la 2FA est active : état pré-authentifié, redirection vers `/login/2fa`
    — voir « Double authentification » ci-dessous
  - sinon `SessionLoginService.complete()` : `auth.use('web').login(user)`
  - `session.forget('demoSessionStartedAt')` — voir « Session démo » ci-dessous
  - Redirect: route `home`

**CSRF avant l'hydratation (#1197).** Le client Inertia envoie le jeton en
en-tête ; un POST natif (JS lent, bloqué ou en erreur) l'envoie par le champ
caché `_csrf` de `CsrfField.vue`. Aucune route d'authentification n'est exclue
de Shield. La prop partagée `csrfToken` n'est servie que sur un chargement
complet, jamais sur une visite Inertia.

**Durées de session (#951).** Une session tient `SESSION_IDLE_DAYS` (30 j)
sans activité — `age` de `config/session.ts` — et un remember-me
`REMEMBER_ME_DAYS` (90 j) — `rememberMeTokensAge` de `config/auth.ts`. Les deux
constantes vivent dans `shared/constants/auth.ts` et pilotent aussi
`UserSessionService.listActive` et le libellé de la case. Dimensionnées pour
une traversée de 2 à 4 semaines sans réseau : en deçà, la file hors-ligne
retombait sur `/login` au retour (#950). La case « Rester connecté »
(`LoginRememberCheckbox.vue`) est cochée par défaut quand l'app tourne
installée (`display-mode: standalone`), décochée dans un onglet.

### Bornage de la connexion (#767)

Deux compteurs, complémentaires, et un par route.

| Compteur                 | Clé              | Débit  | Où                                          |
| ------------------------ | ---------------- | ------ | ------------------------------------------- |
| `loginThrottle`          | IP               | 10/min | middleware de route `POST /login`           |
| `loginAccountLimiter`    | e-mail normalisé | 10/h   | `SessionController.store`, via `penalize()` |
| `forgotPasswordThrottle` | IP               | 10/min | middleware de route `POST /forgot-password` |
| `resetPasswordThrottle`  | IP               | 10/min | middleware de route `POST /reset-password`  |

Le compteur **par compte** répond au credential stuffing distribué, que le
bornage par IP ne couvre pas : 10/min/IP, mais depuis 200 IP résidentielles
cela fait 2 000 tentatives/minute sur la même adresse. Il n'est pas monté en
middleware mais consommé via `penalize()`, ce qui change son comportement :

- seules les tentatives **en échec** décomptent ;
- une connexion réussie **remet le compteur à zéro** ;
- au-delà du plafond, les identifiants ne sont même plus vérifiés.

La clé est normalisée en minuscules comme le fait `User.normalizeEmail` —
sinon changer la casse suffirait à repartir d'un compteur vierge.

**Le message de refus est le même dans les deux cas**
(`flash.auth.loginRateLimit`) : distinguer « bloqué par IP » de « bloqué par
compte » ferait du refus un signal sur l'activité visant ce compte. Le
compteur par compte porte sur l'adresse **tentée**, existante ou non, donc il
n'est pas non plus un oracle d'existence.

Les trois POST avaient auparavant un compteur commun (`authThrottle`, le seul
du fichier sans `usingKey`) : se tromper plusieurs fois de mot de passe
consommait le budget qui aurait permis de demander un lien de
réinitialisation, c'est-à-dire de se sortir d'affaire.

### Révocation des accès au changement de mot de passe (#763)

Changer son mot de passe est le seul geste de remédiation offert à quelqu'un
qui pense son compte compromis. Il ne révoquait rien : l'attaquant déjà
connecté le restait, jusqu'à **cinq jours** pour une session (`age: '5d'`,
`clearWithBrowser: false` — 30 jours depuis #951) et **trente** pour un
remember-me (90 depuis #951) — et ce dernier
suffit à se réauthentifier sans le mot de passe.

`PasswordResetService.revokeAllAccess(user)` coupe les deux :

1. **remember-me** — supprimés un par un via l'API du provider
   (`User.rememberMeTokens.all()` / `.delete()`), pas par un `DELETE` brut ;
2. **sessions** — `users.sessions_valid_after` est daté.
   `RevokedSessionMiddleware` (monté en dernier dans `router.use`, après la
   locale dont il a besoin pour flasher) compare cette date à l'estampille de
   la session courante et déconnecte vers `/login` si la session est
   antérieure.

**Le point de conception, et son piège.** Avec `SESSION_DRIVER=cookie` les
sessions ne sont pas listables côté serveur : le discriminant doit être porté
par l'utilisateur. L'estampille est posée par `stampAuthSession()` sur les
**trois points d'entrée** (`SessionController.store`,
`NewAccountController.store`, `DemoController.login`), jamais paresseusement
par le middleware — sinon deux choses cassent, dans les deux sens :

- posée au vol, la session de l'attaquant se réestampillerait à « maintenant »
  et survivrait ;
- pas posée du tout, la connexion légitime qui **suit** une réinitialisation
  serait coupée dès sa première requête.

Une session sans estampille est donc traitée comme antérieure à toute
révocation (échec fermé). Les sessions ouvertes au moment du déploiement n'en
ont pas, mais `sessions_valid_after` vaut `null` pour tout le monde jusqu'à la
première réinitialisation : personne n'est déconnecté par la migration.

Le changement depuis les réglages (`PUT /settings/password`) applique la même
révocation, puis **réestampille la session courante** avec la valeur même de
`sessions_valid_after` : la comparaison du middleware étant stricte (`<`), une
estampille égale survit. Celui qui agit reste connecté, ses autres appareils
non — ce que dit le message de succès.

### Double authentification TOTP (#884)

Second facteur optionnel par utilisateur, imposable par l'organisation.

**Activation** (`/settings/me`, carte « Double authentification ») —
`TwoFactorSettingsController` + `TwoFactorService` :

| Route                                      | Effet                                             |
| ------------------------------------------ | ------------------------------------------------- |
| `POST /settings/two-factor`                | nouveau secret (chiffré), QR code au rechargement |
| `DELETE /settings/two-factor/setup`        | abandonne une activation non confirmée            |
| `POST /settings/two-factor/confirm`        | premier code → active, 8 codes de secours flashés |
| `POST /settings/two-factor/recovery-codes` | second facteur → nouveau jeu de codes             |
| `DELETE /settings/two-factor`              | mot de passe **et** second facteur → désactive    |

- TOTP RFC 6238 (SHA-1, 6 chiffres, 30 s) implémenté dans `app/utils/totp.ts`
  sur `node:crypto`, testé contre les vecteurs de la RFC. Fenêtre ±1 pas.
- QR code `otpauth://` rendu côté serveur en SVG data-URI (`qrcode`) — la CSP
  autorise `data:` en `imgSrc`. La clé est aussi affichée pour saisie manuelle.
- Secret chiffré avec `ENCRYPTION_KEY` ; codes de secours hachés (SHA-256),
  usage unique. Les codes en clair ne passent que par le flash
  `twoFactorRecoveryCodes`, lu une fois par `SettingsController.me`.
- **Anti-rejeu** : `users.two_factor_last_used_step` ; un code n'est accepté
  que si son pas est strictement postérieur. L'écriture est un `UPDATE`
  conditionnel, comme la consommation d'un code de secours : deux requêtes
  concurrentes avec le même code ne passent pas toutes les deux.
- Activer la 2FA appelle `revokeAllAccess()` (#763) : autres sessions et
  remember-me coupés, session courante réestampillée.

**Connexion.** Après un mot de passe valide, `SessionController.store` ne
connecte rien : il pose en session `twoFactorPending` (`userId`, `remember`,
échéance à 5 min) et redirige vers `GET /login/2fa`
(`TwoFactorChallengeController`, groupe `guest()`). `POST /login/2fa` accepte
un code TOTP (6 chiffres) ou un code de secours (`xxxxx-xxxxx`, casse et
tirets ignorés), puis appelle `SessionLoginService.complete()` — le même
chemin que la connexion sans 2FA. **Le remember-me n'est posé qu'après le
second facteur.** Un état absent ou expiré renvoie à `/login`.

| Compteur                     | Clé  | Débit    | Où                                                     |
| ---------------------------- | ---- | -------- | ------------------------------------------------------ |
| `twoFactorChallengeThrottle` | IP   | 10/min   | middleware de `POST /login/2fa`                        |
| `twoFactorAccountLimiter`    | user | 5/15 min | `TwoFactorChallengeController.store`, via `penalize()` |

Au plafond, l'état pré-authentifié est effacé : il faut repasser par le mot de
passe. La réinitialisation du mot de passe **ne** désactive **pas** la 2FA.

**Politique d'organisation** (`/settings/org`, `organization.manage`) :
`PUT /settings/org/two-factor` (`requireTwoFactor`, `graceDays` 0–30). Pendant
le délai de grâce, la connexion flashe un avertissement daté. Ensuite,
`AuthMiddleware` (donc toutes les routes authentifiées) renvoie un membre sans
2FA vers `/settings/me` ; restent ouverts `/settings/me`,
`/settings/two-factor/*`, `/verify-email*` et `/logout`. L'annuaire
`/settings/members` a une colonne « 2FA ».

**Audit et e-mails.** `auth.2fa_enabled`, `auth.2fa_disabled`,
`auth.2fa_recovery_used`, `auth.2fa_recovery_regenerated`, `auth.2fa_failed`
(code refusé au login, sans le code) et `organization.2fa_required`
(métadonnées `required`, `graceDays`). Chaque changement côté utilisateur
envoie un e-mail à son titulaire (`EmailQueueService.sendTwoFactorChanged`,
gabarit `emails/two_factor_changed`, dans sa langue).

**Hors périmètre** : passkeys/WebAuthn (étape 2, même infrastructure de
second facteur). Le SSO OIDC est décrit ci-dessous ; SAML reste à faire.

### Connexion SSO OIDC — Google / Microsoft (#874, étape 1)

Plan **Entreprise** uniquement (`PLAN_LIMITS.enterprise.canUseSso`,
`QuotaService.canUseSso`). Driver `@adonisjs/ally` (Google) et driver maison
`app/utils/microsoft_ally_driver.ts` (Entra ID v2.0) ; configuration
`config/ally.ts`, clés **uniquement** dans l'environnement
(`GOOGLE_CLIENT_ID/SECRET`, `MICROSOFT_CLIENT_ID/SECRET`, `MICROSOFT_TENANT`) —
voir `docs/dev/sso.md`. Un fournisseur sans sa paire de clés n'a ni bouton ni
route utilisable.

**Routes** (groupe `guest()` ; le callback a son propre limiteur
`ssoCallbackThrottle`, 60/min par IP, distinct de `login_ip` — un bureau
derrière une seule IP ne doit pas être plafonné à 5 connexions par minute) :

- `GET /auth/sso/:provider/redirect` (`sso.redirect`) — pose le cookie `state`
  chiffré et redirige vers l'IdP ;
- `GET /auth/sso/:provider/callback` (`sso.callback`) — `SsoController.callback`.
- `:provider` ∈ `google | microsoft` (matcher), sinon 404.

**Règles du callback** (`SsoService`, dans l'ordre) :

1. **state** : un retour sans cookie ou dont le `state` diffère est refusé
   (`SsoStateMismatchError`) **avant** l'échange du code ;
2. **e-mail vérifié par l'IdP** obligatoire, même pour une identité déjà liée
   (`SsoEmailNotVerifiedError`). Google : `email_verified` **et** autorité de
   Google sur l'adresse — `gmail.com`/`googlemail.com`, ou compte Workspace
   (`hd` présent, domaines secondaires compris) ; une adresse d'entreprise
   rattachée à un compte Google grand public n'est jamais tenue pour vérifiée
   (`isGoogleEmailAuthoritative`). Microsoft : la revendication `email` est
   modifiable par l'admin du locataire (« nOAuth ») ; elle n'est tenue pour
   vérifiée qu'avec `xms_edov`, ou pour un compte personnel sur un domaine de
   messagerie Microsoft (outlook, hotmail, live, msn —
   `app/utils/microsoft_id_token.ts`) ;
3. identité déjà liée → retrouvée par `(provider, subject)` ;
4. sinon **liaison par e-mail** à un compte existant, seulement si
   `users.email_verified_at` est posé (#768) — sinon
   `SsoLocalAccountNotVerifiedError` : un compte créé par un tiers avec
   l'adresse d'autrui ne devient pas accessible ;
5. sinon **inscription par domaine** : organisation dont `sso_domain` = domaine
   de l'adresse et `sso_auto_signup` = vrai → compte `member`, adresse
   vérifiée, mot de passe aléatoire inconnu (« mot de passe oublié » pour en
   choisir un), `OrganizationMemberJoined` dispatché. Le quota de membres est
   relu dans la transaction, sous verrou de la ligne `organizations` ;
6. l'organisation doit avoir `canUseSso` à chaque connexion
   (`SsoPlanNotAllowedError`) : repasser en Pro coupe le SSO, le mot de passe
   reste. Si l'organisation courante ne l'a pas mais qu'une autre organisation
   du compte l'a, celle-ci devient l'organisation courante.

Deux retours concurrents (double clic, deux onglets) : le second bute sur un
index unique, `resolveUser` rejoue une fois et trouve ce que le premier a
écrit — pas de 500.

Purge du compte (#886) : `AccountService.anonymize` supprime les lignes
`user_sso_identities` (ancienne adresse, lien `(provider, subject)`).

Puis : 2FA FleetAi active → `/login/2fa` comme une connexion par mot de passe,
l'état pré-authentifié portant la connexion SSO ; sinon
`SessionLoginService.complete` (registre des sessions, audit `login`,
politique 2FA de l'organisation). `auth.sso_login` et
`user_sso_identities.last_login_at` ne sont écrits par
`SsoService.recordLogin` qu'**une fois la session ouverte** (après le code si
la 2FA est active). Pas de remember-me par SSO.

L'export « Mes données » (#886) liste les identités SSO (`ssoIdentities`).

Les erreurs étendent `DomainError` (`app/exceptions/sso_errors.ts`) et
reviennent sur `/login` **sans recopier** `code`/`state` (option
`forwardQueryString = false` de `DomainError`, ajoutée pour ce cas).

**Réglages** (`PUT /settings/org/sso`, `SsoSettingsController`,
`organization.manage`) : `domain` + `autoSignup`. Refus : plan non Entreprise,
messagerie grand public (`SSO_PUBLIC_EMAIL_DOMAINS`), domaine différent de
celui de l'adresse **confirmée** de l'administrateur (preuve de contrôle à
défaut de vérification DNS), domaine déjà pris (index unique, y compris en cas
de course : `SsoDomainTakenError`). Ces contrôles ne jouent que si le domaine
**change** : un admin d'un autre domaine peut couper l'inscription par domaine
sans retirer le domaine.

**Audit** : `auth.sso_login` (métadonnée `provider`, `resolution`),
`auth.sso_linked`, `auth.sso_signup`, `sso.config_changed` (avant/après).

**Reste à faire (#874)** : SAML 2.0 par organisation (`/settings/sso`,
`@node-saml/node-saml`, ACS, login par slug, « SSO obligatoire »), SCIM 2.0,
vérification DNS du domaine, rattachement des sessions SSO à
`sessionsValidAfter` sur révocation IdP, guides `docs/user-guide/sso-*.md`,
retrait de « SCIM » du marketing.

### Appareils et sessions connectés (#885)

`/settings/me` liste les sessions ouvertes du compte, permet d'en couper une,
de « déconnecter partout sauf ici », et prévient par e-mail d'une connexion
depuis un appareil inconnu.

**Un registre, pas un changement de store.** Le store de session reste celui
de `SESSION_DRIVER` (cookie en production) : passer au store `database`
aurait déconnecté tout le monde au déploiement et imposé un changement
d'environnement. La table `user_sessions` **recense** les sessions à la
place ; la session porte l'identifiant de sa ligne (`authSessionRecordId`).

- **Ouverture** — `UserSessionService.open()` sur les points d'entrée
  (`SessionLoginService.complete`, `NewAccountController.store`) : IP,
  user-agent, remember-me émis.
- **Contrôle** — `SessionRegistryMiddleware`, monté juste après
  `RevokedSessionMiddleware` : une ligne révoquée, absente ou d'un autre
  compte déconnecte la session vers `/login` dès la requête suivante. Une
  lecture par clé primaire par requête authentifiée ; `last_seen_at` n'est
  réécrit qu'au plus toutes les 15 minutes.
- **Adoption** — une session authentifiée sans ligne (restaurée par un
  remember-me, ou ouverte avant le déploiement) est recensée à sa première
  requête. Restaurée par un remember-me, elle reprend la ligne de ce jeton.
  Une ligne qui appartient à un **autre** compte que celui de la session
  (changement de compte sans passer par la connexion, comme `loginAs` des
  tests navigateur) déclenche aussi une adoption plutôt qu'une coupure : le
  contenu de la session n'est pas falsifiable.
- **Compte démo** hors registre : partagé par tous les visiteurs, il listerait
  leurs IP les uns aux autres.

**Le lien avec le remember-me.** Couper une session sans son remember-me ne
sert à rien : le cookie la rouvre aussitôt. Or le guard n'expose jamais le
jeton qu'il émet, et le **recycle** (nouvel identifiant) à chaque
restauration. `User.rememberMeTokens` est donc un
`TrackedRememberMeTokensProvider` : `create()` mémorise l'identifiant émis
pour la requête (`takeIssuedRememberMeTokenId`), `recycle()` crée le nouveau
jeton **avant** de supprimer l'ancien et reporte le lien — dans l'ordre
d'origine, la FK `ON DELETE SET NULL` l'aurait effacé.

Corollaire sur #763 : une session restaurée par un remember-me est
désormais estampillée par `RevokedSessionMiddleware` (`viaRemember`). Son
jeton a survécu à toute révocation — chacune supprime les remember-me —, et
sans estampille un compte qui avait déjà révoqué ne pouvait plus jamais être
restauré.

| Route                                  | Effet                                                                |
| -------------------------------------- | -------------------------------------------------------------------- |
| `DELETE /settings/sessions/:id`        | coupe une autre session et son remember-me (pas la session courante) |
| `DELETE /settings/sessions/others`     | toutes les autres lignes et remember-me, `sessions_valid_after` daté |
| `DELETE /settings/sessions/remembered` | remember-me antérieurs au registre, rattachés à aucune session       |
| `PUT /settings/sessions/notifications` | `enabled` : alerte e-mail « nouvel appareil »                        |

« Déconnecter partout sauf ici » date aussi `sessions_valid_after` pour les
sessions ouvertes avant le registre, puis réestampille la session courante,
comme le changement de mot de passe. `revokeAllAccess()` (#763 : reset,
changement de mot de passe, activation 2FA) clôt aussi toutes les lignes sauf
celle de la session qui agit.

**Nouvel appareil.** Un appareil est l'empreinte navigateur + système lue
dans le user-agent (`shared/helpers/user_agent.ts`). Si aucune ligne du compte
(révoquées comprises, sur les 90 jours de rétention) n'a la même, la connexion
envoie `EmailQueueService.sendNewLogin` (gabarit `emails/new_login`). La toute
première connexion recensée n'envoie rien. Désactivable
(`users.notify_new_login`).

**Audit.** `auth.session_revoked` (métadonnée `device`, ou
`rememberMeTokens` pour les remember-me orphelins) et `auth.logout_all`
(`sessions` : nombre coupé).

**Hors périmètre** : lieu approximatif par IP (aucune base de géolocalisation
embarquée).

### Compte et organisation en libre-service — RGPD (#886)

Le RGPD de l'**utilisateur de FleetAi lui-même** (accès, portabilité,
effacement), distinct de celui des clients du loueur (module CRM). Tout vit
dans la zone dangereuse de `/settings/me` et de `/settings/org`.

| Route                                    | Effet                                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /settings/me/export`                | fichier JSON `fleetai.personal-data` v1 (portabilité, art. 20), audit `account.export` |
| `DELETE /settings/me/memberships/:orgId` | quitter une organisation, audit `member.left`                                          |
| `DELETE /settings/me`                    | `password` + `confirm` : demande de suppression du compte, déconnexion, `/login`       |
| `DELETE /settings/org`                   | `organization.manage`, `password` + `organizationName` : suppression programmée        |
| `POST /settings/org/restore`             | `organization.manage` : annule la suppression pendant la grâce                         |

**Export.** Ce qui est rattaché à la personne : profil et préférences,
adhésions, sessions, abonnements push, notifications, journal d'audit dont
elle est l'auteur, saisies dont elle est l'auteur (incidents, actions
d'équipement, changements de statut, fichiers envoyés — références, pas le
contenu), conversations du copilote. Pas les données de l'organisation : elles
appartiennent à l'organisation et passent par les exports flotte (#879).
Synchrone : le volume d'une personne reste petit.

**Quitter.** Refusé au dernier admin (`LastAdminError`) et sur la seule
organisation du compte (`OnlyOrganizationError` — supprimer le compte,
plutôt). Les saisies gardent leur auteur ; les tâches ouvertes qui lui étaient
confiées redeviennent non assignées (`releaseOpenTasks`, comme un retrait par
un admin). Si l'organisation quittée était l'organisation active, le compte
bascule sur la plus ancienne des restantes.

**Supprimer son compte** — rétractation de `ACCOUNT_DELETION_GRACE_DAYS`
(14) jours :

- refusé au **dernier admin d'une organisation active** ; une organisation déjà
  programmée pour suppression ne bloque pas ;
- la demande pose `users.deletion_requested_at`, coupe tous les accès
  (`revokeAllAccess` : remember-me, `sessions_valid_after`, lignes
  `user_sessions`), supprime les abonnements push et envoie l'e-mail
  `emails/deletion_scheduled` ;
- **se reconnecter annule** la demande (`SessionLoginService.complete` →
  `AccountService.cancelDeletion`, audit `account.delete_cancelled`) ;
- au terme, `PurgeDeletedAccounts` (04:30) **anonymise** le compte. La ligne
  `users` survit : `boat_equipment_actions.created_by` est en `CASCADE`, un
  `DELETE` effacerait l'historique de la flotte. E-mail
  `deleted-user-<id>@deleted.invalid`, nom, préférences, 2FA, mot de passe
  (aléatoire) et organisation vidés, `anonymized_at` posé ; adhésions,
  notifications, push, sessions, remember-me, codes de secours, imports en
  attente, accès propriétaire, avatar, jetons par e-mail supprimés ; les
  invitations acceptées perdent l'adresse. Le journal d'audit garde ses
  lignes (`account.purged`), rattachées à un compte qui ne dit plus qui il
  était. Un compte devenu entre-temps dernier admin d'une organisation active
  est reporté.

**Supprimer l'organisation** — grâce de `ORGANIZATION_DELETION_GRACE_DAYS`
(30) jours :

- la demande pose `organizations.deletion_requested_at`, programme la fin de
  l'abonnement Stripe à l'échéance (`cancel_at_period_end`, réversible),
  prévient **tous** les membres par e-mail ;
- l'organisation reste utilisable et exportable pendant la grâce ; la prop
  partagée `organizationDeletionScheduledFor` affiche un bandeau à tous ses
  membres, avec le lien d'annulation pour `organization.manage` ;
- au terme, `PurgeDeletedOrganizations` (04:45) résilie l'abonnement, efface
  les fichiers Cloudinary **ligne par ligne** (`deleteFolder` ne vise que les
  images, un PDF y survivrait) puis le logo, purge chaque bateau corbeille
  comprise (`BoatHullService.purgePhysically` : `boats` n'a pas de clé
  étrangère vers l'organisation), bascule les membres qui ont une autre
  organisation et **anonymise ceux qui n'en ont pas**, puis supprime
  l'organisation (le reste suit en `CASCADE`).

Le compte démo est exclu de tout (`DemoAccountProtectedError`).

**Après une résiliation.** Aucune purge automatique : les CGV et la FAQ
promettent que l'organisation repasse sur Starter et garde ses données. La
suppression définitive reste une démarche de l'admin, ci-dessus.

**Hors périmètre** : le compte Stripe Connect de l'organisation (#876) n'est
pas fermé par la purge — il appartient au loueur, côté Stripe.

### Logout

- `POST /logout` (auth-only)
  - Controller: `SessionController.destroy`
  - clôt la ligne `user_sessions` de la session (#885)
  - `auth.use('web').logout()`
  - `session.forget('demoSessionStartedAt')` — voir « Session démo » ci-dessous
  - Redirect: route `session.create`

### Session démo

`POST /demo` (`DemoController.login`) connecte le compte `DEMO_EMAIL` et pose
`demoSessionStartedAt` en session ; `CheckDemoSessionMiddleware` déconnecte au-delà de
`DEMO_SESSION_DURATION_MS`, et `inertia_middleware` partage `demoSessionStartedAt` /
`demoSessionDurationMs` pour la bannière `DemoSessionBanner.vue`.

Invariants (#451) — `auth.logout()` ne vide pas la session, la clé doit donc être purgée
explicitement, sinon la bannière suit la session navigateur sur les comptes réels :

- la clé est oubliée au logout (`SessionController.destroy`), au login
  (`SessionController.store`) et à l'expiration (`CheckDemoSessionMiddleware`) ;
- `inertia_middleware` ne la partage que si `DemoService.isDemoUser(auth.user.email)`.

Couverture : `tests/functional/auth/demo_session_leak.spec.ts`.

#### Aucun e-mail pour la démo

Le compte démo ne reçoit ni n'envoie d'e-mail. `EmailQueueService` consulte
`DemoMailGuardService` avant toute mise en file et écarte :

- tout e-mail adressé à `DEMO_EMAIL` (casse et espaces ignorés) ;
- tout envoi émis au nom de l'organisation `marina-demo` (facture, relance, contrat,
  état des lieux, invitation, demande de réservation, rapports) — sinon un visiteur
  anonyme ferait écrire FleetAi à n'importe quelle adresse.

L'organisation est retrouvée par son slug à chaque contrôle (son id change à chaque
réinitialisation). L'écart est journalisé, sans erreur côté écran. Couverture :
`tests/integration/services/demo_mail_guard.spec.ts`.

## Dashboard

Référence: `app/controllers/home_controller.ts`.

`GET /dashboard` est derrière `middleware.auth()`. Le contrôleur rend `dashboard`
(ou `dashboard/mechanic`, ou redirige un `boat_owner` vers `/owner/boats`).
L'accueil public est `marketing/home`.

## ACL (Bouncer + Policies)

Références:

- Policies: `app/policies/*.ts` (19 fichiers, un par ressource)
- Base class partagée: `app/utils/org_scoped_policy.ts`
- Taxonomie de capacités: `shared/types/permissions.ts`
- Middleware d'enregistrement: `app/middleware/initialize_bouncer_middleware.ts` (instancie un `Bouncer` par requête à partir de `#generated/policies`, auto-découvertes via `indexPolicies()` dans `adonisrc.ts`)
- `app/abilities/main.ts` est un module vide : toute l'autorisation passe par les Policies, pas par des abilities.

### Modèle de rôles

Un utilisateur appartient à une organisation via deux mécanismes qui coexistent :

- `users.organization_id` — l'org "courante"/historique de l'utilisateur (FK nullable, sans contrainte FK en base, vérifiée côté app)
- `organization_memberships` (table pivot `user_id` × `organization_id` avec colonne `role`) — support pour un rattachement multi-org (peu exploité aujourd'hui : l'app suppose `user.organizationId` comme org active)

`OrgRole = 'admin' | 'member'` (`shared/types/organization.ts`) — seulement deux rôles, pas de rôle personnalisé par organisation.

Méthodes clés sur `User` (`app/models/user.ts`) :

- `getRoleInOrg(orgId): Promise<OrgRole | null>` — lit la ligne `organization_memberships` correspondante
- `isAdminOf(orgId): Promise<boolean>` — `role === 'admin'`
- `hasPermission(orgId, capability): Promise<boolean>` — résout la capacité via `ROLE_PERMISSIONS[role]`. **Cas particulier legacy** : si aucune ligne de membership n'existe mais que `user.organizationId === orgId` (utilisateur historique jamais "auto-réparé"), le rôle est traité comme `member` par défaut plutôt que refusé — cela préserve le comportement historique où tout utilisateur rattaché à une org avait au moins un accès de niveau membre.

### Taxonomie de capacités (`shared/types/permissions.ts`)

Chaque action sensible d'une ressource est identifiée par une **capacité** nommée (`<ressource>.<action>`, ex. `boats.delete`, `members.manage`). `ROLE_PERMISSIONS: Record<OrgRole, Set<Capability>>` associe à chaque rôle l'ensemble de ses capacités — `admin` est toujours un sur-ensemble strict de `member` (vérifié par `tests/unit/permissions_taxonomy.spec.ts`).

| Ressource                  | Capacités partagées (admin + member)                                                      | Capacités admin-only                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Organisation               | `members.view`, `invitations.view`, `audit_log.view`                                      | `members.manage`, `invitations.manage`, `ai.configure`, `branding.configure`, `organization.manage`, `import.run`, `reports.view` |
| Bateaux                    | `boats.view`, `boats.create`, `boats.edit`, `boats.manage`, `boats.reservations.delete`\* | `boats.delete`                                                                                                                    |
| Clients                    | `clients.create`, `clients.update`                                                        | `clients.delete`                                                                                                                  |
| Équipage                   | `crew.create`, `crew.update`                                                              | `crew.delete`                                                                                                                     |
| Carnet de bord / carburant | `navigation_logs.create`, `navigation_logs.update`, `fuel_logs.create`                    | `navigation_logs.delete`, `fuel_logs.delete`                                                                                      |
| Incidents                  | `incidents.view`, `incidents.create`, `incidents.edit`                                    | `incidents.delete`                                                                                                                |
| Entretien                  | `maintenance.view`, `maintenance.create`, `maintenance.edit`                              | `maintenance.delete`                                                                                                              |
| Factures/devis             | `invoices.create`, `invoices.update`                                                      | `invoices.delete`                                                                                                                 |
| Tarification               | `pricing_seasons.create`, `pricing_seasons.update`                                        | `pricing_seasons.delete`                                                                                                          |
| Spots                      | `spots.view`, `spots.create`, `spots.edit`                                                | `spots.delete`                                                                                                                    |
| Ports                      | `ports.view`                                                                              | `ports.create`, `ports.edit`, `ports.delete` ⚠                                                                                    |
| Mouillages                 | `mouillages.view`                                                                         | `mouillages.create`, `mouillages.edit`, `mouillages.delete` ⚠                                                                     |
| Abonnement                 | `subscription.view`                                                                       | `subscription.manage`                                                                                                             |
| Simulateur                 | —                                                                                         | `simulator.manage_leads`                                                                                                          |

`reports.view` garde le reporting financier de flotte (`/reports`, son export CSV, le widget « Marge du mois » et l'outil `fleet_financial_report` du copilote) depuis #887 : admin seul, **aligné sur la carte « Dépenses » du tableau de bord** (#832), déjà réservée à l'admin. Marge, revenus de location et coûts de toute la flotte sont une lecture de direction ; un membre garde le budget de chaque bateau (`boats.view`). La garde de plan (`canViewReports`, dès Pro) vient **après** la capability : un admin Starter voit la page, figée, avec l'invitation à passer au plan supérieur.

`organization.manage` garde le renommage de l'organisation (`PUT /settings/org`) depuis #761 : admin seul, **aligné sur `branding.configure` et non sur `members.view`**. Les deux écrivent ce que les clients de l'exploitant lisent sur ses documents — la raison sociale est reprise sur les factures émises, les contrats de location et les carnets d'entretien. Jusque-là la route n'appelait aucune policy du tout, et tout membre authentifié renommait l'organisation ; `/settings/members` et `/settings/org` ne gardaient pas davantage leur lecture, alors que `SettingsShell` n'en affiche les onglets qu'à `members.view` (le contrat n'existait que côté front). Deux frontières distinctes en résultent : **ouvrir** ces deux écrans est `members.view` (admin + member), **renommer** est `organization.manage`. Conséquence assumée : un `member` ne renomme plus l'organisation, alors qu'il pouvait — `SettingsOrgTab` lui rend le nom en lecture seule plutôt qu'un formulaire que le backend refuse.

`import.run` garde l'import CSV (`/settings/import`) depuis #715 : admin seul, **aligné sur `maintenance.delete` et non sur `maintenance.create`**. L'import écrit en masse dans l'historique d'entretien, que seul un admin peut ensuite corriger — un `mechanic` pouvait jusque-là écrire un historique qu'il ne pouvait pas défaire, et un `boat_owner`, qui n'a aucune capability, en faisait autant. S'y ajoute une garde de plan, vérifiée **avant** la capability : sur une organisation qui n'a aucun import (Starter), l'upsell vers la facturation dit plus qu'un 403 de rôle. Le palier dépend du **type** (`CSV_IMPORT_PLAN_FLAGS`) : l'historique d'entretien reste en Entreprise (`PlanQuotas.canImport`), les dépenses du budget s'importent dès Pro (`PlanQuotas.canImportExpenses`) — `preview` et `confirm` re-vérifient ce palier une fois le type connu. Les **exports** de la même page ne sont pas concernés — ils s'arrêtent à `canExport` (Pro et Entreprise, tous rôles), et c'est pourquoi `show` reste ouvert avec une prop `canImport` plutôt que fermé.

`*` `boats.reservations.delete` porte en plus une règle métier propre à la ressource : un member ne peut supprimer que les réservations **non confirmées** (`reservation.status !== 'confirmed'`), vérifiée après la capacité dans `BoatPolicy.deleteReservation`.

Les places (`spots.*`) sont lues par `SpotPolicy` depuis #719 : un member crée et renomme une place, seul l'admin la supprime. L'infrastructure qui les porte — ports, pontons, mouillages et leurs positions — reste sous `PortPolicy`, donc admin-only (voir `⚠` ci-dessous).

`⚠` Ports et Mouillages sont **admin-only sur create/edit/delete** (contrairement à toutes les autres ressources, où member peut créer/éditer et seul delete est admin-only). C'est un choix hérité, préservé tel quel lors de l'introduction des capacités — pas encore tranché s'il s'agit d'une règle métier voulue ou d'un oubli historique. `PortPolicy.edit/delete` et `MouillagePolicy.edit/delete` vérifient malgré tout `sameOrg` (comme `view`) en plus de la capacité, par défense en profondeur : le jour où `ports.edit`/`mouillages.edit` seraient déplacées vers les capacités partagées, l'isolation multi-tenant reste garantie sans action supplémentaire.

### Mécanisme (comment une Policy vérifie une capacité)

Toutes les policies org-scopées héritent de `OrgScopedPolicy` (`app/utils/org_scoped_policy.ts`) :

```ts
export default abstract class OrgScopedPolicy extends BasePolicy {
  async before(user: User, _action: string, ...resources: unknown[]) {
    if (!user.organizationId) return
    // Non-admin : le hook ne tranche pas, la méthode de policy décide
    if (!(await user.isAdminOf(user.organizationId))) return
    // Un admin de son org court-circuite tout — sauf sur une ressource étrangère
    return resources.every((resource) => !this.isForeignResource(user, resource))
  }
  protected async can(user: User, capability: Capability) {
    /* → user.hasPermission(...) */
  }
  protected sameOrg(user: User, resource: { organizationId: number }) {
    /* … */
  }
}
```

Une policy concrète (ex. `BoatPolicy`) compose `sameOrg()` (isolation multi-tenant) et `can()` (capacité du rôle) :

```ts
async delete(user: User, boat: Boat) {
  return this.sameOrg(user, boat) && (await this.can(user, 'boats.delete'))
}
```

**`before()` lit la ressource (#690).** Bouncer transmet l'action et ses arguments au hook — `before(user, action, ...args)` — et un retour booléen **court-circuite entièrement** la méthode de policy. Tant que la signature ne lisait que `user`, un admin de l'org A franchissait `bouncer.with(PortPolicy).authorize('edit', portDeB)` sans que `sameOrg` soit jamais atteint : le point de vigilance signalé ici était réel, seulement masqué par le scoping des Services. Il est refermé — la couche policy refuse désormais elle-même.

**Le hook distingue trois situations, pas deux (#771).** Il rendait un booléen dans tous les cas, ce qui revenait à traiter « je n'ai pas pu vérifier » comme « autorisé ». Désormais :

| Situation                                          | Retour      | Effet                                                   |
| -------------------------------------------------- | ----------- | ------------------------------------------------------- |
| Aucune ressource passée (`create`, `viewMembers`…) | `true`      | laissez-passer admin, il n'y a rien à vérifier          |
| Organisation lisible et **identique**              | `true`      | laissez-passer admin                                    |
| Organisation lisible et **différente**             | `false`     | refus, la méthode de policy n'est pas atteinte          |
| Organisation **non lisible**                       | `undefined` | le hook **ne tranche pas**, la méthode de policy décide |

Une seule ressource étrangère suffit à refuser ; une seule ressource illisible suffit à s'abstenir, même si les autres sont légitimes.

`organizationIdOf` reconnaît une **liste close** de formes : la colonne `organizationId` directe (c'est la forme de **tous** les sites d'appel actuels — `Boat`, `Port`, `Spot`, `BoatReservation`, `Invoice`), la relation `port` préchargée (`Mouillage`, `Pontoon`, qui n'ont pas de colonne propre) et la relation `boat` préchargée. Tout le reste est illisible. Étendre cette liste est préférable à laisser une forme y retomber : depuis #771, « illisible » ne veut plus dire « autorisé », il veut dire « à la policy de voir ».

⚠️ Corollaire pour les tests : `before()` n'est **jamais** exécuté quand on instancie une policy à la main (`new BoatPolicy().edit(...)`). Un test qui procède ainsi vérifie `sameOrg`, pas l'autorisation réelle. Ce qu'un admin obtient vraiment se teste à travers un vrai `Bouncer` — `tests/integration/permissions/policy_before_hook.spec.ts`.

`app/utils/org_scoped_policy.ts` vit **hors** de `app/policies/` intentionnellement : `indexPolicies()` (hook `adonisrc.ts`) indexe tout fichier `.ts` du dossier `app/policies/` comme une policy concrète instanciable — une classe abstraite placée là casserait la génération de `#generated/policies`.

### Ajouter une nouvelle capacité

1. Ajouter la valeur au type `Capability` dans `shared/types/permissions.ts`
2. L'ajouter à `MEMBER_CAPABILITIES` (si member+admin) ou `ADMIN_ONLY_CAPABILITIES` (si admin seul)
3. Utiliser `this.can(user, 'ma.capacite')` dans la Policy concernée
4. Étendre `tests/unit/permissions_taxonomy.spec.ts` et `tests/integration/permissions/policies_capabilities.spec.ts`
5. Déclarer l'action dans le spec unit de la policy (`tests/unit/policies/<policy>.spec.ts`) — la garde `tests/unit/hygiene/policies_covered.spec.ts` échoue si une action publique n'y est nommée nulle part

### Exposition frontend

`app/services/permission_service.ts` calcule `{ role, capabilities }` (rôle + capacités résolues) et `app/middleware/inertia_middleware.ts` les partage via la prop Inertia `permissions` sur chaque rendu.

Composable `inertia/composables/use_permissions.ts` :

```ts
const { role, isAdmin, isMember, can } = usePermissions()
// v-if="can('members.manage')"
```

### Règles métier annexes préservées

- **Dernier admin protégé** : `OrganizationMemberService.ensureNotLastAdmin` empêche de rétrograder/supprimer le dernier admin d'une organisation (`LastAdminError`)
- **Ajout de membre = invitation (#1186)** : il n'existe plus de rattachement direct d'un compte trouvé par e-mail (`POST /organization/members`, `OrganizationMemberService.addMember` et `UserNotFoundError` supprimés). Les deux écrans d'ajout — `/settings/members` et `/organization/members` — passent par `POST /organization/invitations` (`requireVerifiedEmail`, quota de membres, e-mail, audit `invitation.send`) : l'appartenance ne naît qu'à l'acceptation (`accept` / `registerFromInvitation` → `joinOrganization`), que le compte existe ou non. Un `boat_owner` exige au moins un bateau dès la validation : `inviteMemberValidator` rend `boatIds` obligatoire et non vide pour ce rôle (`vine.group`), erreur sous le champ, message `validator.messages.boatIds.*` (le controller passe `i18n.createMessagesProvider('validator')`). `OrganizationInvitationService.create` garde sa vérification (`BoatOwnerInvitationRequiresBoatsError`, bateaux de l'organisation). L'action d'audit `member.add` reste déclarée pour les entrées historiques.
- **Retrait d'un membre (#1283)** : `removeMember` supprime l'adhésion, les lignes `boat_owners` du compte dans l'organisation (le portail `/owner/boats` n'ouvre que sur ce pivot) et, si c'était l'organisation active du compte, bascule `users.organization_id` sur la plus ancienne de ses autres organisations, ou sur `null` (`OrganizationMemberService.detach`, partagé avec le départ volontaire). L'accès tombe dès la requête suivante ; la session reste ouverte, le compte garde son profil et peut accepter une nouvelle invitation
- **Auto-réparation des memberships** : `OrganizationMemberService.ensureMembershipsForOrgUsers` crée une ligne `organization_memberships` pour tout utilisateur rattaché via `organizationId` qui n'en a pas encore, avec le rôle `member` (celui que `getEffectiveRoleInOrg` lui accorde déjà). Si l'organisation n'a **aucun** admin — propriétaire d'avant la table pivot —, le compte le plus ancien devient `admin`

### Écrans et exports flotte (#845)

Les écrans qui agrègent toute la flotte et les exports par bateau s'arrêtaient au scope organisation. Un `boat_owner`, sans aucune capability staff, lisait donc la maintenance de tous les bateaux de l'exploitant. Chaque route porte désormais une garde de rôle :

| Route                                                          | Garde                                                     |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| `GET /planning`, `GET /maintenance/history`                    | `boatOwnerPortalRedirect()` puis `MaintenancePolicy.view` |
| `GET /maintenance/history.pdf`                                 | `MaintenancePolicy.view` (403)                            |
| `GET /boats/:id/maintenance-log.pdf`                           | `MaintenancePolicy.view` (bateau)                         |
| `GET /boats/:id/export/maintenance.csv`                        | `MaintenancePolicy.view` (bateau)                         |
| `GET /boats/:id/export/{fuel-logs,navigation-logs,budget}.csv` | `BoatPolicy.view` (bateau)                                |

`MaintenancePolicy.view` accepte un bateau optionnel, comme `BoatPolicy.view` : sans bateau, la capability seule décide (le service scope déjà par organisation). Les pages redirigent le `boat_owner` vers son portail, comme `/boats` ou `/engines`, plutôt que de lui opposer un 403 brut ; les téléchargements répondent 403.

### Outils moteur et analyse IA flotte (#900)

Suite de #845. Les pages moteur à l'échelle de la flotte vérifiaient `maintenance.view` par un `hasPermission` en dur, hors policy, et renvoyaient vers `/dashboard`. L'analyse IA flotte n'avait aucune garde de rôle : un `boat_owner` ou un `mechanic` déclenchait une synthèse de toute la flotte sur le quota IA de l'organisation.

| Route                                                                  | Garde                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /diagnostic`, `GET /diagnostic/first-contact`, `GET /spare-parts` | `boatOwnerPortalRedirect()` puis `MaintenancePolicy.view`    |
| `POST /ai/fleet-analysis`                                              | `BoatPolicy.view`, avant l'assertion de quota                |
| `POST /ai/boats/:id/suggestions` et `…/engines/:engineId/suggestions`  | `BoatPolicy.view`, avant l'assertion de quota (#1195)        |
| `POST /ai/boats/:boatId/engines/:engineId/diagnosis`                   | `MaintenancePolicy.view`, avant l'assertion de quota (#1195) |
| `POST /ai/chat`                                                        | aucune garde de rôle (voir ci-dessous)                       |

- Diagnostic et pièces détachées servent des données de maintenance : le `mechanic` y garde accès. Le `boat_owner` est renvoyé vers `/owner/boats`.
- L'analyse flotte agrège bateaux, maintenance urgente et ports (`DashboardService.getForUser`), comme les KPIs du tableau de bord. Elle exige donc `boats.view` : le `mechanic`, qui a son propre tableau de bord sans ces KPIs, est refusé comme le `boat_owner`. La garde passe avant `assertCanUseAI` pour qu'un rôle refusé ne consomme pas de quota.
- Les suggestions bateau et moteur suivent le même ordre depuis #1195 : `boats.view` sans cible, puis le plan, puis `BoatPolicy.view` sur le bateau chargé. Le diagnostic moteur fait de même avec `maintenance.view`. Un rôle refusé reçoit « accès refusé », quel que soit le plan.
- `POST /ai/chat` ne lit aucune donnée de l'organisation : il relaie à Mistral les messages envoyés par le client, sans contexte injecté. Aucune capability ne correspond aux données servies, la route reste donc ouverte à tout membre authentifié. Aucun écran ne l'appelle aujourd'hui.

### Onglets organisation des réglages (#1188)

`SettingsController.billing` ne vérifiait aucune capability — la page reste consultable par tous les rôles internes, CTA masqués (#843). Un `boat_owner`, client externe sans capability, y lisait pourtant le plan, l'abonnement Stripe (statut, échéance) et la consommation de l'organisation ; `/settings/import` et `/settings/exports` lui répondaient aussi 200.

`start/routes/settings.ts` range désormais ses routes en deux groupes :

| Groupe               | Routes                                                                                                                                                                                                                                                  | Garde                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Réglages personnels  | `/settings`, `/settings/me` (+ `/me/export`, `/me/memberships/:id`, `DELETE /me`), `/settings/two-factor/*`, `/settings/sessions/*`, `/settings/notifications` (+ `/preferences`), `/settings/{profile,password,locale,theme}`, `/exports/:id/download` | `auth()` seul — ouverts au `boat_owner`                                        |
| Onglets organisation | `/settings/org/*`, `/settings/members`, `/settings/billing/*`, `/settings/ai/*`, `/settings/audit-log`, `/settings/api/*`, `/settings/branding/*`, `/settings/exports`, `/settings/import/*`, `/settings/tags/*`                                        | `middleware.staffSettings()` → `OrganizationPolicy.accessOrganizationSettings` |

- **Policy** : `accessOrganizationSettings` accepte les rôles de `STAFF_ROLES` (`admin`, `member`, `mechanic` — `shared/types/permissions.ts`, liste positive). Pas de capability dédiée : la frontière est le rôle. Le `mechanic` garde `/settings/billing` (#843) ; chaque écran garde ensuite sa propre policy (`viewMembers`, `configureAI`, `runImport`…). Sans organisation : refus.
- **Refus en lecture** (GET/HEAD) : redirection vers `/owner/boats` (`boatOwnerPortalRedirect`), comme `/boats`, `/planning` ou `/diagnostic` (#396, #845, #900) — pas de 403 brut pour un rôle qui a toujours une destination. Sans organisation, 404.
- **Refus en écriture** : `authorize()` Bouncer, réponse habituelle (403 en JSON, flash + retour sur un formulaire Inertia).
- Une route `settings/*` qui n'est pas un réglage personnel **se range dans le groupe organisation** : elle est gardée d'office.
- `GET /settings/members` et `/settings/org` répondaient 403 au `boat_owner` depuis #761 ; il est désormais renvoyé sur son portail, avant même `viewMembers`. Le `mechanic` y garde son 403.
- Tests : `tests/functional/settings/boat_owner_settings_access.spec.ts`.

### Copilote réservé aux rôles internes (#1333)

Les routes `assistant/*` ne demandaient qu'une connexion et un plan avec IA. Un `boat_owner` qui les appelait directement obtenait une conversation dont le prompt porte le roster, le planning et les tags de toute l'organisation ; l'interface, elle, masquait seulement le panneau.

| Surface                                          | `admin`, `member`, `mechanic` | `boat_owner`                                            |
| ------------------------------------------------ | ----------------------------- | ------------------------------------------------------- |
| `assistant.start`, `.message`, `.action.confirm` | oui, selon le plan            | refus : flash `flash.assistant.staffOnly` + retour      |
| `assistant.action.dismiss`, `.archive`           | oui                           | oui, sur son propre fil : rien n'est lu ni envoyé       |
| Prop partagée `assistantConversation`            | oui                           | vide : ni conversation, ni consommation, ni suggestions |

- **Policy** : `OrganizationPolicy.useAssistant`, même frontière qu'`accessOrganizationSettings` (rôles de `STAFF_ROLES`, pas de capability dédiée). Elle passe avant `assertCanUseAI` : un rôle refusé n'est pas invité à souscrire et ne consomme rien.
- La confirmation garde ensuite le Bouncer de chaque kind, seconde barrière.
- **Fiche client dans le contexte de page** : `AssistantPageContextService` exige `clients.create`, le seuil de `ClientPolicy.view`. Un `mechanic` qui envoie `pageUrl=/clients/:id` n'obtient plus le nom du client.
- Tests : `tests/functional/assistant/staff_only_access.spec.ts`.

### Facturation en lecture du mechanic (#1220)

La page `/settings/billing` est ouverte au `mechanic` par `accessOrganizationSettings` (ci-dessus), mais `SettingsShell` n'en affichait l'onglet qu'à `subscription.view`, que le rôle n'avait pas : la page n'était joignable qu'en tapant l'URL. Option retenue (#843) : **le mechanic lit la facturation**.

- `MECHANIC_CAPABILITIES` porte `subscription.view`, **jamais** `subscription.manage`. La capability reste la seule règle de l'onglet, plutôt qu'un test de rôle ajouté dans `SettingsShell` : front, policy `SubscriptionPolicy.view` et copilote lisent la même table.
- Effets : l'onglet « Facturation » apparaît ; l'outil `get_organization_status` du copilote (plan, quotas, consommation — les données de la page) lui est ouvert. Rien d'autre ne lit `subscription.view` (navigation, CTA, audiences de notification lisent `subscription.manage`).
- Aucune écriture : checkout, portail Stripe, modules, add-on, paiement en ligne, relances et réglages comptables restent derrière `manageBilling` (`subscription.manage`), et la page rend leurs CTA masqués (`canManage: false`).
- Tests : `tests/functional/settings/mechanic_billing_access.spec.ts`, `tests/functional/billing/billing_authorization.spec.ts` (refus route par route), `tests/inertia/settings_shell.spec.ts`.

## Back-office plateforme et feature flags (#1104)

**« Admin plateforme » n'est pas « admin d'organisation »** : `users.is_platform_admin` ouvre `/admin/*`, sans lien avec le rôle `admin` des organisations (un admin d'organisation y reçoit un 404). Le champ n'est posé que par `node ace admin:grant <email> [--revoke]` (refuse les comptes démo et anonymisés), n'est jamais sérialisé ni dans un validateur, et repasse à `false` à l'anonymisation. 2FA obligatoire des admins plateforme : hors périmètre.

### Accès

Middleware `platformAdmin` sur le groupe `/admin` : **404** pour tout autre visiteur, anonyme compris. Il n'est volontairement pas précédé de `auth()` — la redirection vers `/login` trahirait l'existence du back-office.

Entrée dans l'app (#1121) : la prop partagée `isPlatformAdmin` n'existe que pour un admin plateforme (absente sinon) et affiche le lien « Back-office » de la sidebar et du tiroir mobile.

Écrans en lecture seule (#1123) : `/admin/organizations` et sa fiche montrent des données de toutes les organisations, démo exclue, sans aucun champ sensible des membres (pas de hash, de secret TOTP ni de jeton : colonnes explicites et transformer dédié). Une organisation absente renvoie vers la liste avec un flash.

`/admin/users` et sa fiche (#1124) suivent la même règle : compte démo exclu, comptes anonymisés exclus de la liste par défaut (filtre `anonymized=include|only`) mais leur fiche reste consultable. Ni hash de mot de passe, ni secret TOTP, ni code de secours, ni jeton, ni `subject` SSO ne sortent : le service lit des colonnes explicites et le transformer pose une liste blanche de champs. `is_platform_admin` y est **affiché**, jamais modifiable : il reste posé par `node ace admin:grant` seulement. Les sessions actives sont comptées par `UserSessionService.listActive`, la même règle que l'écran « Sessions » des réglages.

`/admin/contact-messages` et sa fiche (#1125) relisent les messages du formulaire de contact public, en lecture seule. L'adresse IP (`contact_messages.ip_address`), gardée contre l'abus, n'est jamais servie : colonnes explicites dans le service, liste blanche dans le transformer. Un message purgé par la rétention (24 mois) renvoie vers la liste avec un flash.

Leur **traitement** (#1136) est une écriture du back-office : `PATCH /admin/contact-messages/:id/status` (`action` = `handle` | `reopen` | `archive`) passe le message en `handled`, `new` ou `archived`, avec `handled_at` / `handled_by` (première clôture ; « rouvrir » les efface). Chaque action passe par `PlatformAdminActionService.record()` dans sa transaction, cible `contactMessage`. Une action qui ne change rien (statut déjà visé) est refusée par `AdminContactMessageStatusUnchangedError` (`DomainError` `conflict`), sans trace au journal. Pas d'envoi de réponse depuis l'app : la fiche ouvre le client mail (`mailto:` pré-rempli) ; pas de suppression, laissée à la rétention.

| Route                                                         | Action                                                                            |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `GET /admin`                                                  | `AdminDashboardController.index` — tableau de bord (#1121)                        |
| `GET /admin/feature-flags`                                    | `AdminFeatureFlagsController.index` — liste des flags                             |
| `GET /admin/feature-flags/:flag`                              | `show` — détail, exceptions, recherche d'organisation `?q=`                       |
| `PUT /admin/feature-flags/:flag`                              | `update` — état global (confirmation côté écran)                                  |
| `PUT /admin/feature-flags/:flag/overrides`                    | `storeOverride` — poser une exception (organisation, état)                        |
| `DELETE /admin/feature-flags/:flag/overrides/:organizationId` | `destroyOverride` — retirer l'exception                                           |
| `GET /admin/actions`                                          | `AdminActionsController.index` — journal des actions (#1127)                      |
| `GET /admin/jobs`                                             | `AdminJobsController.index` — santé des jobs, lecture seule (#1159)               |
| `GET /admin/data-transfers`                                   | `AdminDataTransfersController.index` — imports et exports (#1365)                 |
| `POST /admin/data-transfers/imports/:id/retry`                | `retryImport` — relancer un import en échec ou bloqué (#1365)                     |
| `POST /admin/data-transfers/exports/:id/retry`                | `retryExport` — relancer un export en échec ou bloqué (#1365)                     |
| `GET /admin/simulator-leads`                                  | `AdminSimulatorLeadsController.index` — leads du simulateur (#1335)               |
| `GET /admin/simulator-leads/export`                           | `export` — export CSV des leads, consigné au journal (#1335)                      |
| `GET /admin/announcements`                                    | `AdminAnnouncementsController.index` — annonces plateforme (#1364)                |
| `GET /admin/announcements/create`, `POST` sur la liste        | `create`, `store` — nouvelle annonce (#1364)                                      |
| `GET /admin/announcements/:id/edit`, `PUT …/:id`              | `edit`, `update` — modifier ou arrêter une annonce (#1364)                        |
| `DELETE /admin/announcements/:id`                             | `destroy` — supprimer une annonce (#1364)                                         |
| `PATCH /admin/contact-messages/:id/status`                    | `AdminContactMessagesController.updateStatus` — traité, rouvert, archivé (#1136)  |
| `POST /admin/users/:id/revoke-access`                         | `AdminUsersController.revokeAccess` — couper les accès (#1135)                    |
| `POST /admin/users/:id/verification-email`                    | `sendVerificationEmail` — renvoyer la vérification (#1135)                        |
| `POST /admin/users/:id/password-reset`                        | `sendPasswordReset` — lien de réinitialisation (#1135)                            |
| `POST /admin/users/:id/suspension`                            | `suspend` — suspendre le compte (#1135)                                           |
| `DELETE /admin/users/:id/suspension`                          | `unsuspend` — réactiver le compte (#1135)                                         |
| `POST /admin/users/:id/deletion`                              | `requestDeletion` — demander la suppression du compte (#1139)                     |
| `DELETE /admin/users/:id/deletion`                            | `cancelDeletion` — annuler la demande de suppression (#1139)                      |
| `POST /admin/organizations/:id/ownership`                     | `AdminOrganizationsController.transferOwnership` — transfert de propriété (#1140) |
| `PUT /admin/organizations/:id/ai-quota-override`              | `setAiQuotaOverride` — poser ou remplacer la surcharge du quota IA (#1140)        |
| `DELETE /admin/organizations/:id/ai-quota-override`           | `removeAiQuotaOverride` — retirer la surcharge avant son terme (#1140)            |
| `GET /admin/organizations/create`                             | `create` — formulaire de création d'une organisation (#1152)                      |
| `POST /admin/organizations`                                   | `store` — créer l'organisation et inviter son responsable (#1152)                 |
| `POST /admin/organizations/:id/owner-invitation`              | `inviteOwner` — (ré)inviter le responsable d'une organisation sans membre (#1152) |
| `POST /admin/organizations/:id/subscription`                  | `AdminOrganizationSubscriptionsController.offer` — offrir un abonnement           |
| `PUT /admin/organizations/:id/subscription/plan`              | `changePlan` — changer de plan, sans prorata                                      |
| `POST /admin/organizations/:id/subscription/free-period`      | `grantFreePeriod` — offrir des mois sur l'abonnement en cours                     |
| `PUT /admin/organizations/:id/granted-module`                 | `setGrantedModule` — offrir ou retirer un module                                  |

### Santé des jobs (#1159)

`/admin/jobs` lit directement les tables de `@boringnode/queue` (`queue_jobs`, `queue_schedules`, dates en epoch ms dans les deux depuis #1165), en lecture seule : l'API de la librairie ne liste pas les jobs par statut.

- **Payload jamais servi** : le nom du job et ses tentatives sont extraits en SQL du JSON `data` (`data::jsonb ->> 'name'`). Le payload n'en sort pas, alors qu'il peut porter le destinataire et le corps d'un e-mail (`SendEmail`).
- **Échecs gardés 14 jours**, 1 000 au plus par file (`defaultJobOptions.removeOnFail` dans `config/queue.ts`). La queue n'élague qu'au prochain échec de la même file : la purge quotidienne `PurgeFailedQueueJobs` (01:25) tient les 14 jours. Les jobs aboutis restent supprimés dès la fin.
- **Seuil d'alerte unique**, `ADMIN_JOBS_LATE_MINUTES` (15 min), pour trois signaux :
  - une tâche planifiée dont le prochain passage est dépassé. Un worker réclame les tâches dues, donc aucun ne tourne ;
  - une file dont le plus ancien job attend au-delà du seuil. L'âge se déduit de `score`, qui vaut `priorité × 1e13 + horodatage` ;
  - un job `active` dont le bail (`acquired_at`) n'a pas été renouvelé depuis ce seuil. Depuis `@adonisjs/queue` 0.8 (#1165), le worker renouvelle ce bail toutes les minutes tant que le job tourne : un job long n'y figure jamais, seul celui d'un worker tombé.
- Aucune écriture pour l'instant (un import ou un export se relance depuis `/admin/data-transfers`, #1365) : relancer ou supprimer un échec, mettre une tâche en pause viendront dans un lot à part, via `PlatformAdminActionService.record()`.

### Imports et exports (#1365)

`/admin/data-transfers` liste les imports CSV (`pending_imports`) et les exports en arrière-plan (`data_exports`) de toutes les organisations, et relance ceux qui sont en échec ou bloqués. Métadonnées seulement : ni lignes, ni fichier, ni lien, ni message d'erreur brut. États, relance et refus : `docs/domain/csv-import-export.md`.

### Leads du simulateur (#1335)

`/admin/simulator-leads` (`AdminSimulatorLeadService`) lit `simulator_leads`, `simulator_follow_up_consents`, `queue_dedup_keys` et `users` en une requête par page, sans écriture. Les règles (conversion, accord, état des relances) sont dans `docs/domain/simulator.md`.

`GET /admin/simulator-leads/export` sort des données personnelles : bien qu'en lecture, il est **consigné au journal** dans la transaction qui lit les lignes.

### Référentiels partagés (#1362)

`/admin/catalogs/:kind` consulte les sept tables de catalogue partagées par tous les clients et les ports des organisations. `ADMIN_CATALOG_SOURCES` (`app/utils/admin_catalog_sources.ts`) décrit la lecture de chaque table, `ADMIN_CATALOG_FIELDS` (`shared/constants/admin_catalog.ts`) ses champs modifiables : formulaire, validateur et écriture en découlent.

- **Ports en lecture seule.** `ports.organization_id` est obligatoire : un port est une donnée client, pas un référentiel. La regex de route n'admet pas `ports` en écriture (404).
- **Écritures** (`AdminCatalogWriteService`) : ajout et correction, jamais de suppression. Le slug et le parent sont figés à la création. Un nom ou un alias qui désigne déjà une autre entrée (de la même marque, pour un modèle) est refusé (`AdminCatalogDuplicateError`), sur le texte normalisé par `normalizeCatalogText()`. Un doublon déjà en base ne bloque pas une correction sans rapport. Un verrou consultatif par référentiel fait se suivre deux écritures simultanées. L'ordre des catégories et des alias n'est pas une correction. Un renommage ajoute l'ancien nom aux alias, et il est refusé si l'entrée en a déjà 50 (`AdminCatalogTooManyAliasesError`) : `resolveBrand()` reconnaît toujours les saisies existantes, qui ne sont pas réécrites.
- **Seeders** : toute écriture pose `admin_edited_at`. Les seeders de catalogue, joués à chaque déploiement, passent par `upsertCatalogRow` (`database/seeders_support/catalog_upsert.ts`), qui laisse ces lignes intactes. Rendre une entrée au corpus demande de remettre la colonne à `null` en base.
- **Utilisation** (`AdminCatalogUsageService`) : rattachés par clé étrangère, puis non rattachés dont le texte désigne l'entrée ; jamais comptés deux fois. La marque est rapprochée par `createCatalogBrandMatcher()`, comme dans `resolveBrand()` : « Yamaha 150cv » compte pour Yamaha. Corbeille et démo publique exclues. `normalizedCatalogSql()` reproduit `normalizeCatalogText()` en SQL : les deux changent ensemble.
- **Caches** : les hooks des modèles vident le cache du process web. Les autres process relisent la base au plus tard après `CATALOG_CACHE_TTL_MS`.
- **Fusion des doublons** : hors de ce lot, voir #1363.

### Annonces plateforme (#1364)

Bandeau de l'app connectée, adressé à toutes les organisations ou à un plan, entre deux dates. Table `platform_announcements` : `kind` (`maintenance`, `feature`), `audience` (`all` ou un plan), `message_fr`, `message_en` (texte simple, 280 caractères), `starts_at` **inclus**, `ends_at` **exclu** (contrainte `ends_at > starts_at`).

- **Calculé à la lecture**, par `PlatformAnnouncementService.sharedProps()` : ni envoi, ni ligne par utilisateur, ni cache de process. Prop partagée `platformAnnouncements` en fonction, hors `always()` : une visite partielle ne la recalcule pas, un anonyme reçoit `[]` sans requête.
- **Plan comparé** : `organizations.plan`. Un plan offert compte, une organisation sans abonnement est en Starter, un compte sans organisation ne reçoit que `all`.
- **`boat_owner`** ne reçoit que les maintenances.
- La prop ne porte que `key`, `kind` et `message` (langue de la session) : ni la cible ni les dates ne partent au navigateur.
- **Dates à l'heure de Paris**, saisies sans décalage et rendues à l'écran sous la même forme (`YYYY-MM-DDTHH:mm`) : l'admin lit l'heure de Paris même si son navigateur est ailleurs.
- Création : une fin passée est refusée. Modification : elle arrête l'annonce en la gardant dans la liste. Un enregistrement sans changement est refusé (`AdminAnnouncementUnchangedError`), car toute modification réaffiche le bandeau à ceux qui l'avaient fermé.

### Actions de support sur un compte (#1135)

La fiche `/admin/users/:id` porte cinq actions, chacune confirmée à l'écran puis rendue par une redirection et un flash. Elles vivent dans `AdminUserSupportService`, qui relit le compte **dans la transaction de l'écriture**, verrouillé (`FOR NO KEY UPDATE` : il laisse passer les insertions qui référencent ce compte, que `FOR UPDATE` bloquerait jusqu'au commit). Un id de route au-delà d'un `integer` PostgreSQL est traité comme introuvable (`isPgIntegerId`), pas comme une erreur 500, applique les garde-fous, écrit, puis consigne l'action par `PlatformAdminActionService.record()` (cible `user`, `target_id` = id du compte, pas d'organisation).

- **Couper tous les accès** (`userAccessRevoked`) : `PasswordResetService.revokeAllAccess(user, null, trx)` — remember-me supprimés, `sessions_valid_after` daté, lignes `user_sessions` closes — puis `ApiTokenService.revokeAllCreatedBy(user.id, trx)` : les jetons de l'API publique **créés par ce compte** sont supprimés, dans toutes ses organisations. Ils appartiennent à l'organisation, mais un compte compromis ou suspendu ne garde pas d'accès par eux ; les jetons créés par les autres membres restent. La date, les sessions et les jetons API sont écrits dans la transaction ; les remember-me passent par l'API du provider, avant elle.
- **Renvoyer l'e-mail de vérification** (`userVerificationEmailSent`, `after` = adresse) : seulement si l'adresse n'est pas vérifiée (sinon `AdminUserEmailAlreadyVerifiedError`). Même service que le renvoi par l'utilisateur, `EmailVerificationService.sendLink()`.
- **Lien de réinitialisation** (`userPasswordResetSent`, `after` = adresse) : `PasswordResetService.sendResetLink(email, { audit: false })`, le service de la page « mot de passe oublié », sans la ligne `auth.reset_requested` d'`audit_logs` que l'organisation lirait : le journal admin la remplace. Le lien part par e-mail : ni la réponse, ni la session, ni le journal ne le portent.
- **E-mails et transaction** : le jeton et la mise en file partent sur une autre connexion, après l'entrée du journal. Un envoi en échec annule la transaction (un jeton orphelin peut rester, inutilisable car jamais envoyé, et expire) ; un commit en échec après l'envoi laisse un e-mail parti sans entrée — cas accepté.
- **Suspendre** (`userSuspended`, `after` = date) / **réactiver** (`userUnsuspended`, `before` = date) : `users.suspended_at`, jamais sérialisé, jamais dans un validateur ni un `merge()`. La suspension coupe tous les accès comme ci-dessus ; la réactivation ne rouvre rien.

**Garde-fous** : compte démo introuvable (`AdminUserNotFoundError`, comme la fiche), compte anonymisé refusé pour toutes les actions (`AdminUserAnonymizedError`). On ne se suspend pas soi-même (`AdminCannotSuspendSelfError`) et on ne suspend pas un admin plateforme (`AdminCannotSuspendPlatformAdminError`) : retirer d'abord le droit avec `node ace admin:grant <email> --revoke`. Suspendre deux fois ou réactiver un compte actif est refusé. Toutes étendent `DomainError` (`app/exceptions/platform_admin_errors.ts`) : un refus ne laisse aucune entrée au journal.

**Un compte suspendu ne se connecte plus** — `AccountSuspendedError` (`app/exceptions/account_suspension_errors.ts`, flash `flash.auth.accountSuspended`, retour sur `/login` sans query string) :

- **mot de passe** : `SessionController.store` appelle `SessionLoginService.assertNotSuspended()` **après** `verifyCredentials` et avant le second facteur. Un mauvais mot de passe reçoit le refus de tout le monde : le message dédié ne révèle pas qu'une adresse existe ;
- **second facteur** : `SessionLoginService.complete()` refait la vérification avant `login()` — un compte suspendu entre le mot de passe et le code s'arrête là, sans session ni remember-me ;
- **SSO** : `SsoService` refuse le compte retrouvé (identité liée ou liaison par e-mail) **avant toute écriture** ; `complete()` sert de second verrou ;
- **session déjà ouverte, remember-me** : `RevokedSessionMiddleware` déconnecte un compte suspendu à sa première requête, même si une session avait échappé à la coupure.

### Suppression d'un compte depuis le back-office (#1139)

Une demande de suppression reçue par le support (RGPD, compte abandonné) se pose depuis la fiche `/admin/users/:id`. **Aucun second chemin d'anonymisation** : `AdminUserSupportService.requestDeletion()` reprend le parcours du libre-service (#886) d'`AccountService`.

- **Demander** (`POST /admin/users/:id/deletion`, champ `confirmEmail` validé par `adminUserDeletionValidator`) : l'admin ressaisit l'e-mail du compte, comparé sans casse ni espaces dans le service (`AdminUserDeletionConfirmationMismatchError` sinon). Dans la transaction, compte verrouillé comme pour les actions de support : `AccountService.scheduleDeletion(user, trx)` — la même écriture que le libre-service : `deletion_requested_at`, coupure des sessions et du remember-me (`revokeAllAccess`), abonnements push supprimés —, puis `record()` (`userDeletionRequested`, `after` = date d'effet), puis le **même e-mail** que le libre-service (`AccountService.notifyDeletionScheduled`, mis en file : un échec annule la demande et son entrée). Au terme d'`ACCOUNT_DELETION_GRACE_DAYS`, le job `PurgeDeletedAccounts` anonymise le compte (`AccountService.anonymize`) ; une reconnexion de l'utilisateur avant ce terme annule la demande, comme en libre-service.
- **Annuler** (`DELETE /admin/users/:id/deletion`) : remet `deletion_requested_at` à `null`, quelle que soit l'origine de la demande ; `record()` (`userDeletionCancelled`, `before` = date d'effet prévue). Les accès coupés ne sont pas rouverts.
- **Garde-fous** : compte démo introuvable (`AdminUserNotFoundError`), compte anonymisé refusé (`AdminUserAnonymizedError`), soi-même (`AdminCannotDeleteSelfError`), autre admin plateforme (`AdminCannotDeletePlatformAdminError` — retirer d'abord le droit avec `admin:grant --revoke`), demande déjà posée / absente (`AdminUserDeletionAlreadyRequestedError` / `AdminUserDeletionNotRequestedError`). **Seul admin d'une organisation active** : `AccountService.lastAdminOfActive()`, la règle du libre-service, refuse avec `AdminUserLastAdminError`, dont le flash nomme les organisations (`flashParams` de `DomainError`) ; la fiche l'annonce d'avance (`deletionBlockedBy`). Une organisation déjà en cours de suppression ne bloque pas. Un abonnement Stripe actif appartient à l'organisation : tant qu'un autre admin la porte, il continue ; sinon la règle du dernier admin bloque la demande.
- **Pas de ligne `audit_logs`** `account.delete_requested` pour une demande du back-office (le journal admin la remplace, comme pour le lien de réinitialisation) ; l'anonymisation, elle, écrit `account.purged` comme toujours.

### Gestion d'une organisation : propriété et quota IA (#1140)

La fiche `/admin/organizations/:id` porte deux actions, confirmées à l'écran puis rendues par une redirection et un flash. Elles vivent dans `AdminOrganizationManagementService`, qui relit l'organisation **dans la transaction de l'écriture**, verrouillée (`FOR NO KEY UPDATE`), applique les garde-fous, écrit, puis consigne l'action par `PlatformAdminActionService.record()` — cible `organization`, `target_id` = id de l'organisation, `organization_id` renseigné.

- **Transférer la propriété** (`organizationOwnershipTransferred`, `before` = ancien rôle, `after` = `admin`, `userId` = membre promu) : le modèle n'a pas d'autre notion de propriétaire que le rôle `admin`. Un membre existant (`member` ou `mechanic`) passe `admin` par `OrganizationMemberService.promoteToAdmin()`, puis `notifyRoleChanged()` après commit — la même règle et les mêmes notifications que le changement de rôle des réglages. **Personne n'est rétrogradé** : l'ancien propriétaire garde son rôle, l'organisation le retire elle-même. Refus : compte non membre (`AdminOrganizationMemberNotFoundError`), déjà admin (`AdminOwnershipAlreadyAdminError`), propriétaire de bateau, compte suspendu ou anonymisé (`AdminOwnershipIneligibleMemberError`).
- **Surcharge temporaire du quota IA** (`organizationAiQuotaOverrideSet`, `before`/`after` = plafonds, `expiresAt` = fin ; `organizationAiQuotaOverrideRemoved`, `before` = plafond retiré) : table `organization_ai_quota_overrides`, une ligne au plus par organisation. Plafond mensuel de tokens qui **remplace** celui du plan jusqu'à une date **obligatoire** (fin du jour choisi, UTC), au plus `ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS` (90) jours. Il doit dépasser le plafond du plan, sans aller au-delà de `ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS` (50 000 000) : pas d'« illimité ». Un plan sans plafond (Entreprise illimité, Starter sans IA) n'en reçoit pas (`AdminAiQuotaOverrideNotApplicableError`). Le retrait anticipé supprime la ligne ; une surcharge expirée est ignorée par `AiTokenQuotaService.monthlyLimit()` sans job de nettoyage, et la retirer est refusé (`AdminAiQuotaOverrideNotFoundError`).
- **Garde-fous communs** : démo et organisation absente introuvables (`AdminOrganizationNotFoundError`), suppression programmée refusée (`AdminOrganizationPendingDeletionError`). Un refus ne laisse aucune entrée au journal.
- **Le plan n'est pas touché ici** : l'offrir ou le changer passe par Stripe, voir la section suivante.

### Abonnement d'une organisation : offre, plan, mois et modules offerts

La fiche porte aussi les gestes commerciaux, dans `AdminOrganizationSubscriptionService`. **Stripe reste la source de vérité** : `organizations.plan` n'est toujours écrit que par `SubscriptionService.applyOrgPlan()`. Le service agit chez Stripe, puis passe l'abonnement rendu à `syncFromSubscriptionEvent()`, le chemin du webhook, sans attendre celui-ci. Règles côté Stripe : `docs/billing-and-quotas.md` §3.5.

- **Offrir un abonnement** (`organizationSubscriptionOffered`, `before`/`after` = plans, `offeredMonths`, `expiresAt`) : Pro ou Entreprise, 1 à 24 mois (`ADMIN_OFFER_MAX_MONTHS`) ou sans limite (`offeredMonths: null`), sans carte. Seulement sans abonnement en cours : aucun, `canceled` ou `incomplete_expired`. Le client Stripe est créé au nom du plus ancien admin, sinon du responsable invité (`AdminSubscriptionNoContactError` sans l'un ni l'autre).
- **Changer de plan** (`organizationPlanChanged`) : Pro ↔ Entreprise sur un abonnement en cours, **sans prorata**, remises et périodicité conservées.
- **Offrir des mois** (`organizationFreePeriodGranted`) : sur un abonnement en cours. Refus : impayé, fin déjà programmée, durée limitée sur une facturation annuelle.
- **Offrir un module** (`organizationModuleGranted` / `organizationModuleRevoked`, `module`, `before`/`after` = quantités) : `organization_modules` en `source = granted`, sans Stripe. Pose sur le plan Pro seulement, retrait sur tout plan ; un module souscrit n'est jamais modifié (`AdminModuleSubscribedError`). Le retrait d'un module prévient les admins comme une désactivation.
- **Transaction** : l'organisation reste verrouillée pendant l'appel Stripe, donc un double clic échoue sur le garde-fou au lieu de créer un second abonnement. Synchro et journal sont dans la même transaction. Si elle échoue après l'appel, le webhook rattrape une modification, et relancer la même offre reprend le même abonnement par sa clé d'idempotence (gardée 24 h par Stripe).
- **Échec de Stripe** : `AdminStripeRequestFailedError` (détail au logger) ou `AdminStripeNotConfiguredError` ; ni écriture, ni entrée au journal.
- **Hors périmètre** : arrêter un abonnement se fait dans Stripe.

### Création d'une organisation et invitation de son responsable (#1152)

`/admin/organizations/create` crée une organisation cliente sans passer par l'inscription. `AdminOrganizationCreationService` la crée par `OrganizationService.createForSignup()` (même chemin que `/signup` : nom, type, taille de flotte, slug unique), **sans membre**, puis pose une invitation au rôle `admin` par `OrganizationInvitationService.createOwnerInvitation()`, le tout dans une seule transaction.

- **Aucun compte créé par l'admin** : le responsable entre par l'invitation (`/invitations/accept`, #1112). Sans compte, il crée le sien sur place : il choisit son mot de passe, son adresse est vérifiée d'office et il devient `admin`. S'il a déjà un compte, il se connecte puis accepte. L'admin plateforme ne voit donc ni mot de passe ni jeton.
- **Invitant** : `invited_by_id` reste `null` (le nom de l'admin plateforme n'apparaît nulle part côté client) ; l'e-mail est signé « FleetAi ».
- **Langue de l'e-mail** (#1172) : l'admin choisit `fr` ou `en` (champ `locale`, `vine.enum(APP_LOCALES)`, obligatoire) à la création comme à la (ré)invitation ; l'e-mail part dans cette seule langue (`emails/invitation_localized`, clés `invitations.email.*`). Les invitations de membres depuis les réglages restent bilingues (`InvitationEmailParams.locale` absent).
- **Journal** : `organizationCreated` (`after` = nom) puis `organizationOwnerInvited` (`before` = adresse de l'invitation remplacée ou `null`, `after` = adresse invitée), cible `organization`. L'e-mail est mis en file dans la transaction, après le journal : s'il échoue, organisation, invitation et entrées sont annulées.
- **Réinvitation** (`POST /admin/organizations/:id/owner-invitation`) : tant que l'organisation n'a **aucun membre**, la fiche affiche l'invitation en attente (expirée ou non) et envoie un nouveau lien, à la même adresse ou à une autre. Toute invitation en attente est annulée : un seul lien vaut à la fois. Refus : organisation avec membres (`AdminOrganizationHasMembersError`, on passe alors par le transfert de propriété), suppression programmée, démo ou organisation absente.
- **Course avec l'acceptation** : le renvoi verrouille l'organisation (`FOR NO KEY UPDATE`) avant de compter ses membres et d'annuler les invitations. Les deux chemins d'acceptation (`accept`, `registerFromInvitation`) prennent le même verrou, puis celui de la ligne d'invitation, qu'ils relisent (`OrganizationInvitationService.lockForJoin`) : même ordre des deux côtés, pas d'interblocage. Un renvoi arrivé pendant une acceptation trouve donc le membre (`AdminOrganizationHasMembersError`), une acceptation arrivée pendant un renvoi trouve l'invitation annulée. Sans ce verrou, l'organisation pouvait garder un admin **et** une seconde invitation `admin` en attente.
- **Adresse refusée** : celle du compte démo public (`AdminOwnerEmailNotAllowedError`).
- **Pas de plan choisi** : l'organisation naît au plan par défaut ; un abonnement s'offre ensuite depuis sa fiche, même avant que le responsable n'accepte.

### Abonnements : MRR estimé et santé du webhook (#1155)

`/admin/subscriptions` (`AdminSubscriptionService`) lit **seulement** les tables tenues à jour par le webhook Stripe (`subscriptions`, `organization_modules`, `processed_stripe_events`) : aucun appel à l'API Stripe au rendu, aucune écriture. L'organisation démo est exclue.

- **MRR estimé** (`estimateMonthlyRevenueCents`, `shared/helpers/subscription_mrr.ts`) : prix du barème (`PLAN_PRICES`, `MODULE_PRICES`, `ADDON_PRICES`) du plan, plus les modules et add-ons de `source = 'subscription'` avec leur quantité — un module `granted` compte zéro. Un annuel compte `annualTotal / 12`. Une remise en cours s'applique au total : pourcentage, ou montant fixe ramené au mois pour un annuel ; une remise dont la fin est passée ne compte plus, une période offerte (100 %) vaut zéro. Seuls `active` et `past_due` comptent. Arrondi au centime par abonnement.
- **Prix hors barème** : un abonnement facturable dont `stripe_price_id` n'est pas le prix configuré (`STRIPE_<PLAN>_<MONTHLY|ANNUAL>_PRICE_ID`) pour son plan et sa périodicité n'entre **pas** dans l'estimation ; il est compté à part (`offCatalogCount`) et porte une pastille dans la liste.
- **Période offerte** : même définition que le rappel J-7 (#1144, `freePeriodEnd`) — `active`/`trialing`, coupon ≥ 100 %, durée `repeating`, fin future. « Rappel envoyé » : `free_period_reminded_for` égale `discount_end`.
- **Webhook muet** : aucun événement traité depuis `ADMIN_STRIPE_WEBHOOK_STALE_HOURS` (48 h), ou jamais. Stripe n'émet que sur changement : avec peu d'abonnés, l'avertissement peut apparaître sans panne ; il dit seulement que les chiffres ne peuvent pas être plus frais que le dernier événement.
- **Liens Stripe** : dashboard live si `STRIPE_SECRET_KEY` est une clé `sk_live_`/`rk_live_`, `/test` sinon.

### Impersonation en lecture seule d'un compte — sécurité (#1141)

Depuis la fiche `/admin/users/:id`, un admin plateforme peut **voir l'app comme l'utilisateur** pour reproduire un problème de support. C'est une **lecture seule stricte**, limitée à 30 minutes ; l'impersonation avec droits d'écriture est hors périmètre.

**Décision produit** : l'utilisateur n'est **pas** prévenu et l'admin ne saisit **pas** de motif. Seul le journal plateforme garde la trace (`userImpersonationStarted`, `after` = échéance ; `userImpersonationEnded`, `before` = début, `after` = raison : `exited`, `expired`, `logout`, `invalidated`).

**Mécanisme — aucune session n'est ouverte au nom du compte.**

- `POST /admin/users/:id/impersonation` (`AdminImpersonationService.start`) range dans **la session de l'admin** un état `{ adminUserId, targetUserId, startedAt, expiresAt }` (clé `IMPERSONATION_SESSION_KEY`, `shared/constants/impersonation.ts`), après l'entrée du journal écrite dans la transaction. Pas de `auth.login`, pas de remember-me, pas de ligne `user_sessions`, pas de `last_login_at`, rien dans `audit_logs`.
- `ImpersonationMiddleware` (`start/kernel.ts`, router) tourne **après** `revoked_session` et `session_registry` : ces contrôles portent toujours sur la session de l'admin, qui reste la sienne (registre des appareils, estampille, révocation). Ensuite seulement, il relit le compte visé et le **substitue en mémoire** dans `ctx.auth` (`ctx.auth.use('web').user = target`) pour la requête, et pose `ctx.impersonation`. Les middlewares nommés (`auth`, plans, feature flags), Bouncer et le contrôleur voient donc l'utilisateur, avec ses droits à lui.
- **Fin** : bandeau → `DELETE /admin/impersonation` (`exited`) ; échéance dépassée → la requête suivante consigne `expired`, retire l'état et renvoie à la fiche (le bandeau recharge la page à 0:00) ; `POST /logout` → fin `logout`, puis déconnexion **au nom de l'admin** ; compte devenu inéligible en cours de route (suspendu, anonymisé, promu admin) ou droit admin retiré à l'auteur → `invalidated`. La fin n'est consignée **qu'une fois** par impersonation : deux requêtes simultanées après l'échéance (deux onglets) ou un ancien cookie rejoué sont sérialisés par un verrou consultatif de transaction (`pg_advisory_xact_lock`, clé auteur + compte + début), et la seconde trouve l'entrée de la première. Un état qui n'appartient pas à l'utilisateur de la session est jeté sans substitution. La session admin d'origine reprend telle quelle : il n'y a rien à restaurer.

**Lecture seule.**

- Toute requête autre que `GET`/`HEAD`/`OPTIONS` est refusée par `ImpersonationReadOnlyError` (`DomainError` `forbidden`) **avant** tout middleware nommé et tout contrôleur : formulaires, `router.*`, uploads, `/api/**` (403 JSON), abonnement Transmit. Seules exceptions : la sortie (`DELETE /admin/impersonation`, où l'admin n'est pas substitué) et la déconnexion.
- **Lectures qui écrivent** : refusées, `HEAD` compris, par `ImpersonationRestrictedPageError` (retour au tableau de bord) quand leur **route résolue** est dans `IMPERSONATION_RESTRICTED_ROUTES` (par nom, jamais par l'URL : le routeur sert `/settings/me/export/` comme `/settings/me/export`, un motif de chemin laissait passer la variante) — exports (ligne `audit_logs`, job `GenerateExport`, données en masse), export des leads du simulateur (#1335), retour et rafraîchissement Stripe Connect, `/verify-email/confirm`, `/invitations/accept`. La liste est gardée par `tests/unit/hygiene/impersonation_restricted_routes.spec.ts`, qui lit la table de routage : chaque route refusée doit exister et rester couverte, et toute nouvelle route `GET` qui a l'allure d'un export, d'un téléchargement ou d'un lien d'e-mail doit être classée (refusée, ou passée en revue comme lecture pure). Les autres lectures à effet de bord sont neutralisées à la source : `listMembers(orgId, { repair: false })` (pas d'auto-réparation des adhésions), compteur de lancements PWA non incrémenté.
- **Côté client** : pas d'abonnement Transmit (`use_notifications`), pas de carte d'opt-in push, pas de rejeu de la file hors-ligne.

**Secrets jamais exposés.**

- Clés IA BYOK, codes de secours 2FA et jetons d'API publique ne sont jamais servis par une lecture (booléens seulement, ou flash unique après une création — impossible ici).
- Masqués pendant l'impersonation : secret TOTP / QR code d'un enrôlement 2FA en cours (`/settings/me`, `pendingSetup: null`), jeton du serveur Signal K (fiche bateau, `revealToken: false`), URL des flux iCal et du lien de paiement d'une facture (jeton remplacé par `IMPERSONATION_MASKED_TOKEN`, `maskUrlToken()`).

**Cibles refusées** (`DomainError`, sans entrée au journal) : compte démo (`AdminUserNotFoundError`, comme la fiche), anonymisé (`AdminUserAnonymizedError`), suspendu (`AdminImpersonationTargetSuspendedError`), tout admin plateforme, soi-même compris (`AdminCannotImpersonatePlatformAdminError`). Pas d'imbrication : pendant l'impersonation, `/admin/*` répond 404 au compte substitué et le démarrage, une écriture, est refusé ; `AdminImpersonationAlreadyActiveError` en second verrou.

**2FA — choix retenu.** L'admin doit avoir **sa propre 2FA active** pour démarrer (`AdminImpersonationRequiresTwoFactorError`) : sans elle, un mot de passe d'admin volé ouvrirait la lecture de tous les comptes, y compris ceux que leur 2FA protège. La 2FA du compte visé n'est pas rejouée (l'admin n'a pas son second facteur) ; la politique 2FA de son organisation (#884) n'est pas appliquée pendant l'impersonation (`AuthMiddleware`) — elle mènerait à l'écran d'enrôlement, qui génère un secret. Ce contournement est sans danger : rien ne s'écrit et aucun secret ne sort.

**Limites connues** : la locale reste celle de l'admin (détectée avant la substitution) ; le cache hors-ligne du service worker peut garder, dans le navigateur de l'admin, des pages vues pendant l'impersonation, comme pour n'importe quelle session.

### Journal des actions admin (#1127)

**Toute écriture du back-office passe par `PlatformAdminActionService.record()`**, appelé **dans la transaction de l'écriture** : une écriture refusée ou annulée ne laisse pas d'entrée, une écriture validée en laisse toujours une. Une nouvelle action d'écriture ajoute sa valeur à `PLATFORM_ADMIN_ACTIONS` (`shared/types/admin.ts`) et son libellé `admin.actions.types.<action>` dans les deux locales ; une nouvelle nature de cible ajoute sa valeur à `PLATFORM_ADMIN_TARGET_TYPES` et son lien dans `AdminActionsTable.vue`.

- Table `platform_admin_actions` : `admin_user_id`, `action`, `target_type`, `target_id` (chaîne : clé de flag, id ou uuid), `organization_id` (nullable), `metadata` jsonb (`{ before, after }`), `ip_address`, `created_at`. **Sans clé étrangère** : une trace d'audit survit à la suppression de son auteur comme de sa cible.
- L'auteur est un `PlatformAdminActor` (`{ userId, ipAddress }`), construit par le contrôleur depuis `auth` et `request.ip()`.
- Écritures tracées aujourd'hui : état global d'un flag (`featureFlagGlobalSet`), pose et retrait d'une exception d'organisation (`featureFlagOverrideSet`, `featureFlagOverrideRemoved`).
- Messages de contact (#1136) : `contactMessageHandled`, `contactMessageReopened`, `contactMessageArchived` — cible `contactMessage` (uuid du message, libellé « Message <8 premiers caractères> », lien vers la fiche), `metadata` `{ before, after }` = statuts, sans organisation.
- Actions de support sur un compte (#1135) : `userAccessRevoked`, `userVerificationEmailSent`, `userPasswordResetSent`, `userSuspended`, `userUnsuspended`, cible `user` liée à la fiche du compte (libellé : son e-mail actuel, lu par une seconde requête sur la clé primaire pour les ids de la page ; l'id seul si le compte a disparu).
- Suppression d'un compte (#1139) : `userDeletionRequested` (`after` = date d'effet), `userDeletionCancelled` (`before` = date d'effet prévue), cible `user`.
- Impersonation en lecture seule (#1141) : `userImpersonationStarted` (`after` = échéance), `userImpersonationEnded` (`before` = début, `after` = raison, libellée par `admin.actions.impersonationEndReasons.*`), cible `user`.
- Gestion d'une organisation (#1140) : `organizationOwnershipTransferred` (`metadata.userId` = membre promu, lié à sa fiche ; rôles traduits), `organizationAiQuotaOverrideSet` (`metadata.expiresAt` affiché « jusqu'au … »), `organizationAiQuotaOverrideRemoved`, cible `organization` liée à la fiche (libellé : le nom actuel de l'organisation, l'id si elle a disparu).
- Création d'une organisation (#1152) : `organizationCreated` (`after` = nom), `organizationOwnerInvited` (`before` / `after` = adresse invitée), cible `organization`.
- Export des leads du simulateur (#1335) : `simulatorLeadsExported`, cible `simulatorLeads` (`target_id` = `all`, lien vers l'écran), `metadata.count` = nombre de lignes, `before` et `after` à `null`. Ni la recherche ni une adresse n'y entrent.
- Référentiels (#1362) : `catalogEntryCreated`, `catalogEntryUpdated`, cible `catalogEntry` (id de l'entrée, lien vers sa correction), `metadata` `{ before, after, catalog, fields }` = noms avant et après, référentiel, champs corrigés sans leurs valeurs.
- Imports et exports (#1365) : `dataImportRetried` et `dataExportRetried`, cibles `dataImport` et `dataExport` (`target_id` = id de la ligne, lien vers la liste), organisation du traitement, `before` = `failed` ou `stalled`, `after` = `queued`. Rien du fichier ni du demandeur.
- Annonces plateforme (#1364) : `announcementCreated`, `announcementUpdated`, `announcementDeleted`, cible `announcement` liée à la liste (l'annonce peut avoir été supprimée). `before` / `after` = extrait du message français, `expiresAt` = fin de l'affichage, `fields` = champs changés par une modification.
- **Jamais côté client** : aucune jointure avec `audit_logs`, rien dans les props partagées ; seul `/admin/actions` le lit.

### Feature flags

- **Déclarés dans le code** : `FEATURE_FLAG_KEYS` (`shared/types/feature_flag.ts`) et `FEATURE_FLAGS` (`shared/constants/feature_flags.ts`, défaut par flag). La base (`feature_flags`, `feature_flag_overrides`) ne stocke que l'état ; une clé inconnue est ignorée.
- **Résolution** (`FeatureFlagService`) : exception d'organisation > état global > défaut du code. **Pas de cache de process** (web + workers, pas de Redis). Une exception « forcé actif » survit à une coupure globale : l'écran la liste (`forcedOnCount`) et permet de la retirer. Pas de rollout en pourcentage.
- **Traçabilité** : `updated_by`, logger et journal des actions admin (#1127) — pas `audit_logs`, visible des clients.
- **Garde** : `middleware.requireFeature({ flag })` — 404 en lecture, flash `flash.featureFlags.unavailable` + retour en écriture (`FeatureUnavailableError`). Un traitement en file appelle `assertEnabled()`.
- **Côté front** : prop partagée `featureFlags` (clés **actives** seulement, `[]` pour un anonyme) lue par `useFeatureFlags().isEnabled()`.
- **`csvImport`** : coupé, `POST /settings/import/preview|confirm` répondent « indisponible », l'écran annonce l'indisponibilité, le bouton « Importer des dépenses » du budget disparaît et un import en file échoue proprement (demandeur notifié). Exports et `cancel` restent disponibles.
- **`tags`** (épopée #1156, socle #1157) : actif par défaut depuis le lot inventaire (#1163). Coupé, il cache `/settings/tags` (404 en lecture, « indisponible » en écriture), l'entrée « Tags » de la navigation Réglages, les pastilles, le filtre et le champ de tags de l'inventaire, des moteurs et des équipements (#1255, #1329) ; le serveur ignore alors les tags envoyés.
- Libellés dans `featureFlags.json` (backend-only, hors `appT`) ; écrans dans `admin.json`.

### Tests

- `tests/functional/maintenance/fleet_capability_guard.spec.ts` — matrice des rôles sur les écrans et exports flotte (#845)
- `tests/functional/maintenance/engine_tools_capability_guard.spec.ts` — matrice des rôles sur les pages moteur flotte et l'analyse IA flotte (#900)
- `tests/functional/admin/impersonation.spec.ts` — impersonation en lecture seule (#1141) : cibles refusées, écritures refusées (formulaire, `/api`), expiration, sortie, déconnexion, journal ; `impersonation_secrets.spec.ts` : jeton Signal K, flux iCal et lien de paiement masqués, `HEAD` refusé, fin consignée une seule fois ; `tests/unit/hygiene/impersonation_restricted_routes.spec.ts` : classement des lectures à effet de bord
- `tests/functional/admin/simulator_leads.spec.ts` — leads du simulateur (#1335) : accès, indicateurs, filtres, export et sa trace au journal
- `tests/functional/admin/announcements.spec.ts` — annonces plateforme (#1364) : accès, écritures et journal, bandeau selon les dates, le plan, le rôle et la langue
- `tests/unit/permissions_taxonomy.spec.ts` — invariant `member ⊂ admin`, couverture de la taxonomie
- `tests/integration/permissions/user_has_permission.spec.ts` — `User#hasPermission()` avec de vraies lignes DB
- `tests/integration/permissions/policies_capabilities.spec.ts` — admin autorisé / member refusé / cross-org refusé sur plusieurs policies représentatives
- `tests/inertia/use_permissions.spec.ts` — composable frontend
