# CLAUDE.md — Contexte Global

## Stack principale

- **Backend** : AdonisJS v7 (TypeScript strict)
- **Frontend** : Vue 3 (Composition API) + Inertia.js (SSR)
- **Base de données** : PostgreSQL via Lucid ORM (PostgreSQL aussi en test — service `postgres_test` du `docker-compose.yml`, jamais SQLite)
- **ORM** : Lucid (migrations, seeders)
- **Auth** : @adonisjs/auth ; ACL par les **policies** Bouncer (`app/policies/`) — `app/abilities/main.ts` est volontairement vide
- **IA** : Mistral AI via `@mistralai/mistralai` + système de queue AdonisJS
- **Tests backend** : Japa — suites `unit`, `integration`, `functional` (`pnpm test`) et `browser`/Playwright (`pnpm test:e2e`, hors `pnpm test`)
- **Tests frontend** : Vitest + @vue/test-utils
- **Package manager** : pnpm
- **Déploiement** : Docker + CI/CD GitHub Actions

## Dépendances système

### Ghostscript (compression PDF)

Les PDFs uploadés sont compressés avant envoi sur Cloudinary via `app/services/pdf_service.ts` (`-dPDFSETTINGS=/ebook`).

- **Local** : `brew install ghostscript`
- **Docker/prod** : `apt-get install -y ghostscript` dans le Dockerfile
- **Fallback** : si `gs` n'est pas disponible, le PDF original est envoyé sans compression (warning loggé, pas de crash)

## Conventions de code

### TypeScript

- Strict mode activé (`"strict": true`)
- Interfaces préférées aux types pour les objets
- Pas de `any` — utiliser `unknown` si nécessaire
- Nommage : `camelCase` pour variables/fonctions, `PascalCase` pour classes/interfaces

### AdonisJS

- Controllers fins : logique métier dans les Services (`app/services/`)
- Un fichier par ressource : `user_service`, `boat_service`, etc.
- Validation via VineJS (validators dans `app/validators/`)
- Transformers dans `app/transformers/` pour formater les données envoyées au frontend
- Routes RESTful : nommage `resource.action` (ex: `users.index`, `users.store`)
- Routes découpées par domaine dans `start/routes/` (auth.ts, boats.ts, ai.ts…)
- Middleware dans `app/middleware/`
- Events dans `app/events/` + Listeners dans `app/listeners/`
- ACL : policies Bouncer dans `app/policies/` (`app/abilities/main.ts` reste vide, on n'y ajoute pas d'ability)
- Jobs de queue dans `app/jobs/`
- **Types des controllers/services dans `shared/types/`** : tout type utilisé dans un controller ou service doit vivre dans `shared/types/<domaine>.ts` — jamais défini inline ou dans `app/`. Le frontend importe directement ces types quand pertinent (props, composables, stores).
- **Classes d'erreur dans `app/exceptions/`** : toute classe d'erreur métier doit vivre dans `app/exceptions/<domaine>_errors.ts` — jamais définie inline dans un controller ou service.

#### Erreurs métier : `DomainError`, traduite une seule fois (#1061)

Une erreur métier qui doit finir en message pour l'utilisateur **étend `DomainError`** (`app/exceptions/domain_error.ts`) : le service la lève, **le controller ne la rattrape pas**, et `app/exceptions/handler.ts` la traduit.

- La classe déclare un `kind` (`not_found`, `conflict`, `validation`, `forbidden`, `quota`) et une `flashKey` (`flash.<domaine>.<clé>`, présente dans les deux locales). `redirectTo` est facultatif : sans lui, la redirection se fait en arrière.
- Écran Inertia : flash `error` + redirection. `/api/**` : JSON `{ error: kind, message }` au statut de `DOMAIN_ERROR_STATUS` (404, 409, 422, 403, 402).
- Pas de `try/catch` de traduction (flash + redirection) dans un controller. Un `catch` n'y reste que s'il fait autre chose : reprendre un traitement, tolérer un appel externe, choisir une destination que l'erreur ne peut pas connaître.
- **Cliquet** : `tests/unit/hygiene/controller_catch_ratchet.spec.ts` compte les `catch` de `app/controllers` et refuse toute hausse. Une migration abaisse `MAX_CATCHES` dans la même PR et ajoute son controller à la liste des domaines migrés.
- Migration **domaine par domaine, une PR par domaine**, sans changement de comportement. Migré : `invoices` (`InvoicesController`). Les autres classes d'`app/exceptions/` étendent encore `Error` et restent rattrapées par leur controller.

### Base de données

- Migrations : toujours avec rollback (`down()` implémenté)
- Nommage tables : snake_case pluriel (`user_profiles`, `refresh_tokens`)
- Seeders pour les données de démo (`database/seeders/`)
- **Le compte `ADMIN_EMAIL` est le compte réel de l'exploitant, pas un compte de test** : seul `malo_seeder.ts` y écrit (un seul bateau « 3D », plan `pro`). Aucun autre seeder ne doit lui rattacher de données ni changer son plan — voir `docs/dev/seeders.md`
- Jamais de `SELECT *` en production — colonnes explicites

### Frontend (Vue 3 + Inertia)

- `<script setup>` systématiquement
- Pages dans `inertia/pages/` (organisées par domaine : auth, boats, marketing…)
- Composants dans `inertia/components/`
- Composables dans `inertia/composables/`
- Props typées avec `defineProps<{}>()`, pas d'Options API
- Code partagé backend/frontend dans `shared/` (types, helpers, constants)
- **Taille max des composants Vue et des composables : 250 lignes**, hors lignes vides et commentaires — ESLint `max-lines` en erreur sur tous les `.vue` et sur `inertia/composables/`, donc `pnpm lint` échoue (#1065). Au-delà, extraire en sous-composants ou en modules.
  - **Exceptions figées** dans `eslint_max_lines.js` — les fichiers qui dépassaient déjà quand la règle est devenue bloquante, chacun **plafonné à sa taille de ce jour-là** : `components/boats/show/BoatShowTabContent.vue` (254), `pages/boats/engine_show.vue` (297), `pages/design_system.vue` (570), `pages/marketing/home.vue` (428), `pages/marketing/simulator.vue` (278) et `composables/use_offline_queue.ts` (491). Un fichier exempté ne grossit donc pas non plus : le code ajouté s'extrait.
  - **Règle du cliquet** : on **retire** un fichier de la liste dès qu'il repasse sous 250 lignes, ou on **baisse** son plafond ; on n'en **ajoute jamais** et on ne relève aucun plafond — ni dans la liste, ni par un `eslint-disable max-lines`. `tests/unit/hygiene/max_lines_ratchet.spec.ts` échoue si la liste grossit, si un plafond monte ou si un fichier listé est repassé sous la limite sans en être retiré. Sa référence figée se met à jour dans le même sens (retrait ou baisse), jamais dans l'autre.
  - **La liste ne se rallonge pas en modifiant le test** : sur chaque PR, le job `lint` lance `scripts/check_max_lines_ratchet.mjs`, qui compare `eslint_max_lines.js` à sa version sur la branche de base et refuse un fichier ajouté, un plafond relevé ou une limite relevée.
  - Le hook pre-commit (`lint-staged`) lance ESLint sur les `.ts`/`.js`/`.vue` indexés : le dépassement est refusé dès le commit, puis par le job `lint` de la CI.
- Pages complexes à onglets : chaque onglet = un composant dans `components/<domaine>/show/tabs/`
- **Navigation interne : toujours `<Link>` (`@adonisjs/inertia/vue`)**, jamais une ancre `<a href="...">` brute — préserve le routing SPA Inertia (pas de full page reload). Règle ESLint `vue/no-restricted-static-attribute` + `vue/no-restricted-v-bind` sur `inertia/**/*.vue` (#533). Trois exceptions, à marquer par un `eslint-disable` **motivé** :
  - **lien externe**, `mailto:`, `tel:` ;
  - **téléchargement / export** (PDF, CSV, média) : une visite Inertia rendrait le binaire comme une page. Sur `BaseButton`, passer `external-href` ;
  - **ouverture en nouvel onglet** : `shouldIntercept()` d'Inertia ne regarde que les touches de modification et le bouton de la souris, **jamais `target`**. Un clic gauche sur `<Link target="_blank">` est intercepté et navigue dans le même onglet — pour un vrai nouvel onglet il faut une ancre `<a target="_blank" rel="noopener">`.
- **`BaseButton` suit la même règle** : un `href` commençant par `/` est rendu en `<Link>`, un `href` absolu (`https:`, `mailto:`, `tel:`) ou marqué `external-href` reste une ancre brute.

#### Contrat de props serveur ↔ page (#1062)

`tsc -b` ne lit pas les `.vue` : rien ne vérifie qu'`inertia.render('page', props)` correspond aux `defineProps` de la page. Le contrat passe donc par des types communs.

- **Props partagées** : `useSharedProps()` (`inertia/composables/use_shared_props.ts`), typé depuis `InertiaMiddleware.share()` — jamais `page.props as …`. Hors composant (écouteur `router.on`, `onSuccess`) : `sharedPropsOf(page)`. Une valeur servie par `share()` est un alias `type`, pas une `interface` (Inertia exige une signature d'index), et ne passe pas par `as unknown as JSONDataTypes`.
- **Props de page** : le transformer déclare son type de retour, tiré de `shared/types/<domaine>.ts` ; la page importe ce même type. Une prop lue par un composable hors page : `usePage<Partial<XFormProps>>()`.
- `inertia/types/` ne déclare plus de nouveau type : on y migre vers `shared/types`. `tests/unit/hygiene/inertia_props_contract.spec.ts` refuse un cast de `page.props` et un nom de type déjà pris dans `shared/types`.

#### Mutations Inertia (obligatoire sur pages/composants Inertia)

Sur tout écran rendu par Inertia (`inertia/pages/**`, `inertia/components/**`), **ne jamais** appeler `fetch` / `axios` avec `Content-Type: application/json` ni gérer le CSRF à la main (`X-XSRF-TOKEN`, lecture du cookie).

**À la place :**

- Formulaires : `<Form>` (`@adonisjs/inertia/vue`) ou `useForm` + `form.post` / `form.patch`…
- Actions ponctuelles (drag, toggle, assignation canvas…) : `router.patch` / `router.post` / `router.put` / `router.delete` avec `preserveScroll: true` ; partial reload via `only: ['nomDeProp']` quand seule une prop change
- CSRF : automatique via Shield + client Inertia (pas de helper `getCsrf()`)

**Côté contrôleur** (routes utilisées par ces écrans) :

- Répondre par **redirection Inertia** : `response.redirect().back()` ou `response.redirect('/chemin')` — **pas** `response.json({ ok: true })`
- Validation VineJS + erreurs de session comme pour les autres formulaires Inertia

**Exceptions autorisées** : endpoints dédiés API (`/api/**`, clients externes, exports) — jamais dans un composant/page Inertia si une visite `router.*` ou un `<Form>` suffit.

**Exception documentée — abonnement Transmit** (`inertia/composables/use_notifications.ts`, `addCsrfHeader`) : le client `@adonisjs/transmit-client` envoie lui-même ses requêtes `POST` d'abonnement/désabonnement (`/__transmit/subscribe`), hors de toute visite Inertia ; ses hooks `beforeSubscribe` / `beforeUnsubscribe` y posent `X-XSRF-TOKEN` lu dans le cookie `XSRF-TOKEN` pour passer Shield. C'est le seul endroit autorisé à lire ce cookie ; ne pas reprendre ce motif pour une mutation métier (#1073).

Références : [Inertia — Link and Form](https://docs.adonisjs.com/guides/frontend/inertia#link-and-form-components), [Manual visits](https://inertiajs.com/manual-visits).

#### État de module et SSR

Le SSR est actif sur toutes les pages et le bundle SSR est chargé **une seule fois par process** : un `ref`/`reactive` déclaré au niveau d'un module (hors de la fonction du composable) y est partagé entre toutes les requêtes. **Pas d'état de module alimenté pendant le SSR** (#1074) :

- Un singleton qui doit survivre aux navigations Inertia passe par `createClientSingleton()` (`inertia/utils/client_singleton.ts`) : singleton dans le navigateur, état neuf à chaque appel pendant le rendu serveur.
- Côté serveur, cet état n'est **pas partagé entre deux appelants** d'un même rendu : chaque appelant doit s'alimenter lui-même depuis `page.props` — ne jamais écrire chez l'un pour lire chez l'autre pendant le SSR.
- **Le premier rendu client doit égaler le HTML du serveur** : un état lu dans le navigateur (`localStorage`, `matchMedia`…) se restaure dans `onMounted`, pas au `setup`, sinon l'hydratation diverge.
- Sinon, l'écriture reste hors du rendu serveur : dans `onMounted`, un gestionnaire d'événement, ou derrière `isServerRender()` / `typeof window !== 'undefined'`.
- Un `watch(..., { immediate: true })` posé dans un composable **s'exécute aussi côté serveur** : c'est le piège à éviter quand il écrit dans un état de module.
- Tout composable à état partagé a son cas dans `tests/inertia/ssr_module_state.spec.ts` (deux rendus à la suite, puis entrelacés).

### Feature flags et back-office plateforme (#1104)

- **« Admin plateforme » ≠ admin d'organisation** : `users.is_platform_admin` ouvre `/admin/*` (middleware `platformAdmin` : **404** pour tout autre, anonyme compris — ne jamais y mettre `auth()` devant). Le champ n'est posé que par `node ace admin:grant <email> [--revoke]`, jamais sérialisé, jamais dans un validateur ni un `merge()` de formulaire, remis à `false` à l'anonymisation.
- **Un flag se déclare dans le code** : clé dans `FEATURE_FLAG_KEYS` (`shared/types/feature_flag.ts`), défaut dans `FEATURE_FLAGS` (`shared/constants/feature_flags.ts`), libellé et description dans `resources/lang/{en,fr}/featureFlags.json`. La base ne stocke que l'état (`feature_flags` global, `feature_flag_overrides` par organisation) ; une clé inconnue y est ignorée.
- **Résolution** : exception d'organisation > état global > défaut du code, par `FeatureFlagService`. **Aucun cache de process** (web + workers, pas de Redis) : on relit la base. Une exception « forcé actif » survit à une coupure globale. Pas de rollout en pourcentage.
- **Garder une feature** : routes d'écriture par `middleware.requireFeature({ flag })` (404 en lecture, flash `flash.featureFlags.unavailable` + retour en écriture, sans upsell) ; un traitement en file appelle `FeatureFlagService.assertEnabled()` et échoue proprement ; le front lit `useFeatureFlags().isEnabled('clé')`. La prop partagée `featureFlags` ne contient que les clés **actives**.
- **`featureFlags.json` est backend-only** (hors `appT`) : les libellés d'une feature cachée ne partent pas au navigateur d'un client. Les changements sont tracés par `updated_by`, le logger et le journal `platform_admin_actions` — **pas** par `audit_logs`, visible des clients.
- **Toute écriture du back-office passe par `PlatformAdminActionService.record()`**, dans la transaction de l'écriture (#1127) : une action ajoutée au back-office déclare sa valeur dans `PLATFORM_ADMIN_ACTIONS` (`shared/types/admin.ts`) — voir `docs/domain/auth-acl.md`.

### Couleurs et thème clair/sombre

L'app supporte un thème sombre (issue #416) piloté par l'attribut `data-theme` sur `<html>`. Il repose entièrement sur les design tokens de `inertia/css/app.css` : **le thème bascule en redéfinissant des variables, pas en ajoutant des classes**.

- **Toujours utiliser les tokens sémantiques** : `bg-surface`, `bg-surface-elevated`, `bg-surface-muted`, `text-fg`, `text-fg-muted`, `text-fg-subtle`, `border-border`, `text-brand`/`bg-brand`, `text-danger`, `text-success`, `text-warning`, `text-info`.
- **Texte posé sur un aplat `bg-brand`/`bg-accent`** : `text-on-brand` / `text-on-accent`, jamais `text-white` (le brand s'éclaircit en sombre). Règle ESLint sur `inertia/`, templates et scripts (#1189).
- **Palettes de marque** (`coral`, `mint`, `amber`, `violet`, `sky`, `lilac`, `peach`) : les paliers `-50`/`-100` sont des **fonds**, `-700`/`-800` de l'**encre** posée dessus, `-300` à `-600` des **tons moyens** (aplats pleins, icônes). Le bloc `[data-theme='dark']` inverse les deux extrémités — respecter ces rôles, sinon le composant s'inverse à l'envers.
- **Le `navy` n'est pas une palette de marque comme les autres** : c'est celle des surfaces **permanentes** (sidebar, bandeaux, panneaux Assistant IA), et le bloc `[data-theme='dark']` ne l'inverse pas. `bg-navy-25`/`-50`/`-100` en fond ou `text-navy-700`/`-900` en encre sur une surface qui bascule figent donc un bloc clair au milieu d'une page sombre — utiliser `bg-brand-soft` / `text-brand` / `bg-brand` + `text-on-brand`. Ce qui reste correct : l'aplat sombre (`bg-navy-800`/`-900`) avec son encre claire (`text-navy-100`/`-300`, `text-white`) et les tons moyens `-300` à `-500`.
- **Ne jamais introduire** : une couleur Tailwind par défaut (`bg-red-100`, `text-gray-600`, `slate`, `emerald`…), un `bg-white`/`text-navy-900` sur une surface qui bascule, un hex brut ou un `style="background: #…"` dans un composant d'UI.
- **Classes `dark:`** : inutiles dans le cas général — si vous en avez besoin, c'est probablement qu'un token manque. Elles suivent `data-theme` (pas la media query), via `@custom-variant dark`.
- **Exceptions légitimes** : les bandeaux et panneaux navy permanents (sidebar, hero marketing, `AuthNavyPanel`) et les illustrations autonomes (carte marina, dégradés mesh, SVG décoratifs) gardent leurs couleurs brutes — elles sont sombres ou cohérentes dans les deux thèmes.
- Banc d'essai : `/design-system` rend toute la palette et tous les composants `base` — le vérifier dans les deux thèmes après une modification de tokens.

### Branding (graphie canonique)

- **Marque : toujours `FleetAi`** (F et A majuscules, `i` minuscule) — logo, header, footer, titres d'onglet, assistant IA, emails, PDFs, SEO/JSON-LD. Ne jamais écrire `FleetAI`, `Fleet AI` (avec espace) ni `FleetView` (ancienne marque).
- **Nom du plan « entreprise »** : côté **FR** toujours `Entreprise` (francisé) dans les chaînes d'affichage ; côté **EN** toujours `Enterprise`. Les **noms de clés i18n** et **identifiants de code** (slug `enterprise`, `ModulesRequireEnterprisePlanError`, clés `header_enterprise`, `subtitleEnterprise`…) restent en anglais et ne se renomment pas.

### Internationalisation

- **Toute chaîne visible par l'utilisateur doit passer par `t()`** — jamais de texte en dur dans les templates
- Pattern obligatoire : `import { useT } from '~/composables/useT'` → `const { t } = useT()` → `{{ t('clé') }}`
- Clés organisées par domaine dans `resources/lang/{en,fr}/` — **un fichier par domaine** : `common.json`, `nav.json`, `auth.json`, `dashboard.json`, `planning.json`, `maintenance.json`, `settings.json`, `errors.json`, `equipment.json`, `boats.json`, `homePreview.json`, `public.json`, `ports.json` + namespaces backend-only : `flash.json`, `marketing.json`, `validator.json`, `csv.json`, `featureFlags.json`, `emails.json`
- Le middleware Inertia exclut les namespaces `flash`, `marketing`, `validator`, `csv`, `featureFlags`, `emails` et passe tout le reste dans `appT`
- Interpolation ICU : `t('clé', { count: String(n) })` — les valeurs doivent être des strings
- Pas de ternaire inline `locale === 'fr' ? '...' : '...'` — utiliser `t()` à la place. Côté backend (`app/**`), une règle ESLint le refuse : `i18n.t()` pour un texte (y compris dans un gabarit d'e-mail Edge, en passant `i18n` à `edge.render`), `toAppLocale()`/`isAppLocale()` pour normaliser une locale — voir `docs/frontend/i18n.md`
- Toute PR qui ajoute un composant ou une page doit ajouter les clés correspondantes dans les **deux locales** (`en` et `fr`)

#### Dates et heures

- **Toute date affichée passe par `useDateFormat()`** (`inertia/composables/use_date_format.ts`) — jamais `toLocaleDateString` / `toLocaleString` / `new Intl.DateTimeFormat` dans un composant (issue #461)
- Un écran choisit un **style** dans le catalogue, il n'écrit pas ses propres options `Intl` : `formatDate` (tableaux/listes), `formatDateLong` (titres, cartes), `formatDayMonth`, `formatMonthYear`, `formatYear`, `formatDayOfMonth`, `formatDateTime`, `formatTime`, `formatWeekdayDay`, `formatWeekdayShort`. Il manque un cas ? Ajouter un style dans `shared/helpers/date_format.ts`, pas un appel local
- Sans locale explicite, `Intl` suit le **navigateur** (et non l'app) : c'est ce qui faisait cohabiter trois formats dans une même session EN
- **Le process serveur tourne toujours à l'heure de Paris** : `start/time_zone.ts` (`APP_TIME_ZONE`), premier import des trois fichiers de `bin/`, l'impose quel que soit `TZ` (#1356). `DateTime.now()` rend donc le jour de Paris ; un calcul voulu en UTC le dit (`toUTC()`, `{ zone: 'utc' }`)
- Côté backend (PDF, e-mails), importer `#shared/helpers/date_format` et passer `i18n.locale` — jamais la locale du serveur
- `YYYY-MM-DD` pour un `<input type="date">` est un **format machine** : `todayDateInputValue()` / `toDateInputValue()` (`inertia/utils/local_datetime.ts`), pas une locale détournée comme `'en-CA'`

#### Tutoiement / vouvoiement (FR)

- **Marketing (`marketing.json`, pages publiques `home`, `pricing`, `about`, `contact`, `guide`…) : tutoiement.** Le site s'adresse au visiteur en "tu" du hero à la FAQ, y compris dans les questions/réponses qui s'adressent au lecteur.
- **App (tous les autres namespaces, y compris `auth.json` — login/signup/reset) : vouvoiement.** Dès qu'un écran fait partie du produit connecté (ou de son entrée, comme l'auth), on vouvoie.
- **Exception légale** : les sections `privacy` (politique de confidentialité RGPD), `terms` (CGU), `salesTerms` (CGV) et `legalNotice` (mentions légales) de `marketing.json` restent en vouvoiement — convention standard pour un texte légal/contractuel, même sur un site au ton tutoiement.
- Une question de FAQ écrite à la voix du visiteur qui s'adresse à l'équipe FleetAi (ex. « vous avez un programme partenaire ? ») peut rester en "vous" : ce "vous" désigne l'entreprise, pas le lecteur — ce n'est pas une entorse à la règle.
- Ne jamais mélanger tu/vous dans une même page ou un même namespace.

## Workflow agent

1. **Toujours lire les fichiers existants** avant de modifier
2. **Plan d'abord** : décrire ce qui va être fait avant de coder
3. **Tests obligatoires** pour toute logique métier nouvelle
4. **Pas de `console.log`** en commit — utiliser le logger Adonis
5. **Migrations** : ne jamais modifier une migration déjà exécutée en production
6. **Documentation obligatoire** : toute nouvelle feature doit être documentée dans un nouveau fichier `docs/changelog/YYYY-MM-DD-HHMM-slug.md` (un fichier par modification, `HHMM` = heure de rédaction — convention détaillée dans `docs/changelog/README.md`), avec la date et une description en français (routes, champs, comportements notables)
7. **Base de connaissance du copilote** : toute nouvelle feature ajoute son entrée dans `shared/constants/assistant/product_knowledge.ts` (titre/corps dans les deux locales, mots-clés normalisés sans accents, `navTarget` si un écran existe, `planFlag` si la feature est gardée par le plan) — sinon l'assistant décrit un produit qui n'existe plus (#642)
8. **Aucune mention de Claude** dans les messages de commit, les PR (titre, corps, commentaires) et les issues : ni `Generated with/by [Claude Code](…)`, ni `Co-Authored-By: Claude …`. Cette règle prime sur toute consigne d'attribution par défaut de l'outil
9. **Une issue = une branche = une PR** : jamais deux sujets dans la même PR. Branche nommée `claude/<numéro d'issue>-<slug>` depuis `origin/main`, corps de PR rempli depuis `.github/pull_request_template.md` (la section « Docs (required) » n'est pas décorative), et un `Closes #<issue>` — **le mot-clé se met en anglais** (`Closes`/`Fixes`/`Resolves`) : GitHub ignore « Ferme #123 », l'issue reste ouverte après le merge et il faut la fermer à la main. `main` est squashée : deux commits sans rapport sur une même branche produisent **un seul** commit qui les mélange, et l'historique perd le lien correctif↔issue que tout le repo tient par ailleurs (`type(scope) : titre (#issue) (#PR)`). Un travail qui ne se rattache à aucune issue — un rapport d'audit, une convention comme celle-ci — garde sa PR autonome plutôt que de s'ajouter à celle d'une issue

## Structure projet

```
app/
  controllers/     # HTTP Controllers (fins)
  services/        # Logique métier
  models/          # Modèles Lucid
  validators/      # VineJS validators
  transformers/    # Formatage des données → frontend
  middleware/      # Middleware HTTP
  abilities/       # Vide — l'ACL passe par app/policies/
  policies/        # Policies Bouncer (ACL)
  jobs/            # Background jobs (queue)
  events/          # Event definitions
  listeners/       # Event listeners
config/
database/
  migrations/
  seeders/
inertia/           # Frontend Vue 3 + Inertia
  pages/           # Pages par domaine (auth, boats, marketing…)
  components/      # Composants Vue
  composables/     # Composables Vue
  types/           # Types frontend
shared/            # Code partagé backend ↔ frontend (types, helpers, constants)
  types/           # Types des controllers/services — un fichier par domaine (port.ts, boat.ts…)
providers/         # Service providers AdonisJS
start/
  routes/          # Routes découpées par domaine
  routes.ts
  kernel.ts
  scheduler.ts
tests/
  functional/      # Tests Japa (HTTP)
  inertia/         # Tests Vitest (composants Vue)
```

## Ne jamais faire

- Modifier `start/kernel.ts` sans vérifier les effets de bord
- Utiliser `Model.query()` ou tout autre accès ORM (`Model.find`, `user.load(…)`, `org.save()`, `db`) dans un Controller (→ déléguer au Service ; règle ESLint `no-restricted-syntax` sur `app/controllers/**`, #1066)
- Committer des secrets ou `.env`
- Supprimer des migrations existantes
- Mettre de la logique de formatage dans les controllers (→ utiliser un transformer)
- **Écrire des données de test/démo sur le compte `ADMIN_EMAIL`** (→ compte réel ; seul `malo_seeder.ts` y écrit, un seul bateau « 3D », plan `pro`)
- **Définir des types de controllers/services ailleurs que dans `shared/types/`** (→ un fichier par domaine dans `shared/types/`, réutilisé côté front)
- **Définir des classes d'erreur inline dans un controller ou service** (→ `app/exceptions/<domaine>_errors.ts`)
- **Ajouter un `try/catch` dans un controller pour flasher et rediriger une erreur métier** (→ la classe étend `DomainError`, le handler la traduit ; le cliquet `controller_catch_ratchet.spec.ts` refuse la hausse)
- **Écrire du texte visible en dur dans un template Vue** (→ utiliser `t('clé')`)
- **Utiliser une couleur Tailwind par défaut ou un hex brut dans un composant d'UI** (→ tokens sémantiques ou palettes de marque, sinon le thème sombre casse)
- **Utiliser des ternaires `locale === 'fr' ? ... : ...`** (→ utiliser `t()` avec clé dans les deux JSON)
- **Appeler `toLocaleDateString` / `toLocaleString` / `Intl.DateTimeFormat` dans un composant ou un service** (→ `useDateFormat()` côté Inertia, `#shared/helpers/date_format` + `i18n.locale` côté backend)
- **`fetch` / `axios` + JSON + CSRF manuel dans `inertia/**`** pour des mutations déjà couvertes par une page Inertia (→ `router.patch`/`useForm`/`<Form>`+`response.redirect().back()` côté contrôleur)
- **`response.json({ ok: true })` sur des routes appelées depuis l’UI Inertia** (→ redirection ; réserver le JSON aux vraies routes API)
- **Écrire dans un `ref`/`reactive` de niveau module pendant le rendu serveur** (→ `createClientSingleton()`, ou écriture gardée côté client — l'état d'un utilisateur ne doit pas rester en mémoire du serveur)
- **Ancre `<a href="...">` pour une navigation interne** (→ `<Link>` d'Inertia ; `<a>` seulement pour liens externes/`mailto:`/`tel:`)
