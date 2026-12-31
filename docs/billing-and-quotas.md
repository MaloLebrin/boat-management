# Billing & Quotas — Documentation technique

> Système de paiement par abonnement (Stripe) et application des quotas par plan.

---

## 1. Plans et limites

Les trois plans sont définis dans [`shared/types/plan.ts`](../shared/types/plan.ts) et constituent la source de vérité unique pour l'ensemble du système de quotas.

```
Plan        maxBoats   maxMembers   canUseAI   aiTokensPerMonth   canExport   canCustomizeAI
─────────────────────────────────────────────────────────────────────────────────────────────
starter         2           1         non           —                non            non
pro             8           5         oui       1 000 000           oui            non
enterprise    illimité    illimité    oui         illimité           oui            oui
```

`null` pour `maxBoats`/`maxMembers` signifie illimité — `QuotaService` court-circuite la requête COUNT si la valeur est `null`.

La progression de plan suit toujours : `starter → pro → enterprise`. La fonction `getUpgradeTier(current)` renvoie le palier suivant (ou `null` si déjà enterprise).

Le plan courant est stocké directement sur `organizations.plan` (colonne string). C'est ce champ qui pilote les quotas — pas la table `subscriptions`.

### 1.1 Modules add-ons (épic #327)

En plus du tier, une organisation **Pro** peut souscrire des **modules add-ons** activables à la carte, stockés dans la table `organization_modules` :

| Module          | Prix (mensuel / annuel) | Flags accordés (`MODULE_FLAGS`)             |
| --------------- | ----------------------- | ------------------------------------------- |
| `charter`       | 15 € / 144 €            | `canManagePricing`, `canManageReservations` |
| `crm_invoicing` | 15 € / 144 €            | `canManageClients`, `canManageInvoices`     |

- **Source de vérité** : `OrganizationModuleService` (jamais le modèle en direct). Colonne `source` = `subscription` (item Stripe) ou `granted` (offert / grandfathering — insensible à la sync Stripe).
- **Quotas effectifs** : `resolveEffectiveQuotas(tier, modules)` ([`shared/helpers/plan.ts`](../shared/helpers/plan.ts)) fusionne les flags du tier avec ceux des modules actifs. Helper pur partagé backend (policies, `QuotaService`) / frontend (`use_plan.ts`, navigation) — jamais recombiné ailleurs.
- **Règle commerciale** : modules vendables uniquement sur Pro. Starter n'y a pas droit ; Enterprise les inclut déjà tous (`PLAN_LIMITS.enterprise`).
- **Résiliation** : le retrait d'un item Stripe émet `OrganizationModuleDeactivated` (notification + email) ; les données du module restent en **lecture seule** (factures/devis consultables + PDF/export, clients consultables). Écriture rétablie à la réactivation.
- **Idempotence** : `addSubscriptionItem` passe une clé d'idempotence Stripe (`add-module:{subscriptionId}:{priceId}`) — deux ajouts concurrents ne créent qu'un item. Le garde applicatif `hasModule` couvre en amont le double-clic.

### 1.2 Add-on quantitatif `extra_boats` (épic #333)

| Add-on        | Prix (mensuel / annuel-équivalent / total annuel) | Effet                   |
| ------------- | ------------------------------------------------- | ----------------------- |
| `extra_boats` | 4 € / 3 € / 36 €                                  | `maxBoats` +1 par unité |

Vendable sur Pro uniquement (Enterprise a `maxBoats: null`), quantité 0–100, ligne `module = 'extra_boats'` de `organization_modules` avec sa colonne `quantity`.

### 1.3 Barème et catalogue Stripe (#612)

`PLAN_PRICES` / `MODULE_PRICES` / `ADDON_PRICES` sont les montants **affichés** ; Stripe détient les montants **facturés**. Deux garde-fous :

- `tests/unit/plan_prices.spec.ts` fige les invariants internes — `annualMonthly === Math.round(annualTotal / 12)` (Entreprise est le seul palier où l'arrondi se voit : 950 / 12 = 79,17 affichés « 79 »), remise annuelle ≥ 20 %, progression des paliers.
- `node ace pricing:check` (`PricingCatalogService`) lit les 10 prix configurés chez Stripe et compare montant, devise et intervalle, en sortant en code 1 au premier écart. Un prix annuel Stripe porte le **total annuel**, pas le mensuel-équivalent. Les identifiants non renseignés sont listés à part, pour qu'un environnement sans Stripe reste utilisable.

### Rollout grandfathering (une fois au déploiement)

Après migration, exécuter la commande Ace pour qu'aucune organisation Enterprise existante ne perde de fonctionnalité :

```bash
node ace modules:grant-enterprise
```

Elle accorde tous les modules en `source = 'granted'` à chaque org Enterprise. **Idempotente** : relançable sans effet de bord (ne recrée ni ne requalifie les lignes existantes).

---

## 2. Architecture générale

```
Stripe Dashboard
      │  webhooks
      ▼
POST /webhooks/stripe ──► BillingController.webhook()
                                │
                                ▼
                     SubscriptionService.sync*()
                                │
                          upsert subscriptions
                          + update organizations.plan
                                │
                    ┌───────────┴──────────────┐
                    ▼                          ▼
           QuotaService                 UI / API
       (lit org.plan + PLAN_LIMITS)  (lit subscriptions
       (COUNT bateaux/membres)        pour affichage)
```

### 2.1 Autorisations (#843)

Toutes les actions de `BillingController` qui parlent à Stripe ou changent les modules de l'organisation exigent la capability `subscription.manage` (rôle `admin` seul), via `bouncer.with(OrganizationPolicy).authorize('manageBilling')` **en tête d'action** — avant la validation du payload et avant tout appel à `StripeService`. Un `member`, un `mechanic` ou un `boat_owner` reçoit un 403.

| Route                                        | Action                       | Journal d'audit             |
| -------------------------------------------- | ---------------------------- | --------------------------- |
| `POST /settings/billing/checkout`            | `checkout`                   | `billing.checkout`          |
| `POST /settings/billing/portal`              | `portal`                     | `billing.portal`            |
| `POST /settings/billing/module`              | `addModule`                  | `billing.module_add`        |
| `DELETE /settings/billing/module`            | `removeModule`               | `billing.module_remove`     |
| `POST /settings/billing/module/enterprise`   | `activateEnterpriseModule`   | `billing.module_activate`   |
| `DELETE /settings/billing/module/enterprise` | `deactivateEnterpriseModule` | `billing.module_deactivate` |
| `POST /settings/billing/addon`               | `setAddon`                   | `billing.addon_set`         |

L'entrée d'audit n'est écrite qu'après un appel Stripe réussi (ou l'écriture en base pour les modules Entreprise) ; un refus, une erreur Stripe ou un court-circuit d'idempotence n'en laissent aucune. Seul le webhook (`POST /webhooks/stripe`) reste hors bouncer : il est authentifié par la signature Stripe.

La page `GET /settings/billing` reste consultable par tous les rôles (usage et quotas) ; côté UI, `SettingsBillingTab.vue` masque les boutons portail / checkout, et les sous-composants leurs CTA, quand `can('subscription.manage')` est faux, et affiche « seul un administrateur… » à la place.

---

## 3. Flux de souscription (Checkout)

### 3.1 Initiation

L'utilisateur choisit un plan et un intervalle (mensuel/annuel) dans `SettingsBillingTab.vue` (ou la modale `UpgradePlanModal.vue`), saisit éventuellement un **code promo**, puis soumet le formulaire Inertia vers `POST /settings/billing/checkout` (`preserveState: true`, pour que la saisie et l'erreur restent à l'écran en cas de refus).

`BillingController.checkout()` :

1. Valide le payload (`checkoutValidator`) → `{ planTier: 'pro'|'enterprise', interval: 'month'|'year', modules?, promoCode? }`. La route est sous `checkoutThrottle` (10 requêtes par minute et par utilisateur, `start/limiter.ts`) : chaque envoi avec un code interroge Stripe, la limite empêche d'énumérer les codes existants
2. **Code promo (#955)** : si `promoCode` est présent, `PromoCodeService.resolve(code)` le lit chez Stripe (`promotionCodes.list({ code, active: true, expand: ['data.promotion.coupon'] })`, comparaison insensible à la casse) et applique les règles vérifiables localement (`evaluatePromotionCode` : coupon valide, `expires_at`, `max_redemptions`). Refus → `InvalidPromoCodeError(reason)` rendu **sous le champ** (`inputErrorsBag.promoCode`, messages `validator.billing.promoCode.*`), `flashAll()` conserve la saisie, aucune session n'est ouverte
3. Résout le `priceId` Stripe via `StripeService.priceIdFor(planTier, interval)` (lecture des variables d'env `STRIPE_*_PRICE_ID`)
4. Crée ou récupère le client Stripe via `StripeService.getOrCreateCustomer(org, email)` :
   - Si `org.stripeCustomerId` est déjà renseigné → utilise l'ID existant
   - Sinon → `stripe.customers.create()` + sauvegarde en base
5. Crée la session Checkout via `StripeService.createCheckoutSession(...)` avec `mode: 'subscription'`, `payment_method_collection: 'if_required'` (#1144 — Stripe ne demande une carte que si le premier montant dû n'est pas nul : sans remise ou avec une remise partielle, la carte reste exigée ; seule une période offerte à 100 % s'en dispense, voir §3.4) et, si un code a été résolu, `discounts: [{ promotion_code }]`. `allow_promotion_codes` n'est **jamais** posé : Stripe interdit de le combiner avec `discounts`, et le code est saisi dans l'app, pas sur la page Stripe. Les restrictions que seul Stripe évalue (première transaction, montant minimum, coupon limité à d'autres produits) remontent ici en `StripeInvalidRequestError`, traduite en erreur de champ `notApplicable` **uniquement si l'erreur vise la remise** (`isPromotionRefusal` : paramètre `discounts`/`promotion_code`/`coupon` ou message qui les nomme) : un prix inconnu ou une clé invalide remonte en 500 même quand un code a été saisi
6. Journalise `billing.checkout` (`planTier`, `interval`, `modules`, et `promoCode` seulement si un code a été appliqué)
7. Retourne `inertia.location(url)` → le navigateur reçoit HTTP 409 + header `X-Inertia-Location` → redirection vers Stripe Checkout

```
Navigateur → POST /settings/billing/checkout
          ← 409 X-Inertia-Location: https://checkout.stripe.com/...
          → redirect vers Stripe
```

### 3.2 Retour après paiement

Stripe redirige vers `APP_URL/settings/billing?checkout=success` (succès) ou `APP_URL/settings/billing` (annulation). Ces URLs sont configurées dans `createCheckoutSession()`. À ce stade, l'abonnement **n'est pas encore synchronisé** — c'est le webhook qui en est responsable.

### 3.3 Portail client

`BillingController.portal()` crée une session Customer Portal Stripe (gestion CB, annulation, switch plan) et redirige via `inertia.location(url)`. Nécessite que `org.stripeCustomerId` soit renseigné.

### 3.4 Période offerte sans moyen de paiement (#1144)

Un plan offert est **toujours un abonnement Stripe** remisé à 100 % (décision de #1140), par un code promo (#955) ou depuis le back-office (§3.5). Avec un code, comme le premier montant dû est nul, Checkout ne demande pas de carte (`if_required`, §3.1).

**Cycle de vie**

1. Checkout sans carte → `checkout.session.completed` → abonnement `active`, remise persistée (`discount_*`), `has_payment_method = false`.
2. Pendant la période : bandeau dans l'onglet Facturation (`SettingsBillingFreePeriodBanner.vue`) avec la date de fin et le bouton du portail client pour ajouter une carte. Il s'affiche quand `SubscriptionInfo.freePeriodEndsAt` est posé et `hasPaymentMethod` faux. `freePeriodEndsAt` vient de `freePeriodEnd()` (`shared/helpers/free_period.ts`) : remise ≥ 100 %, `repeating`, fin future, statut `active`/`trialing` — un abonnement `past_due` garde son affichage de statut.
3. **J-7** : le job quotidien `daily-send-free-period-reminders` (09:15, `FreePeriodReminderService`) repère les périodes offertes qui finissent dans les 7 jours, sans moyen de paiement ni fin programmée (`cancel_at_period_end`). La fenêtre couvre toute la semaine : un passage manqué est rattrapé le lendemain.
   - **Une seule fois par période** : `free_period_reminded_for` reçoit la fin de la période par un `UPDATE … WHERE (free_period_reminded_for IS NULL OR free_period_reminded_for <> discount_end) RETURNING id` — deux passages concurrents ne rappellent qu'une fois, une nouvelle période (autre date de fin) rouvre le rappel. Le rappel est réservé avant l'envoi : un échec d'envoi perd ce rappel plutôt que d'en envoyer deux.
   - **Destinataires** : les rôles portant la capability `subscription.manage` (`NotificationAudienceService.billingManagersOf`, lu dans `ROLE_PERMISSIONS`), comptes anonymisés exclus.
   - **Préférences (#888)** : une notification `plan.free_period_ending` (famille `billing`) passe par `NotificationService.create()` — in-app et push suivent les préférences. Pour l'e-mail, une personne qui reçoit déjà les e-mails de la famille `billing` les reçoit par ce canal (immédiat ou résumé quotidien) ; sinon l'e-mail dédié (`free_period_ending.edge`, textes par `i18n.t()` dans sa langue) part quand même — perdre son plan faute de carte ne dépend pas d'une case jamais cochée d'office. Une seule fois par personne dans les deux cas.
4. Fin de la remise sans carte : Stripe facture, la facture échoue, l'abonnement passe `past_due` (le plan est conservé pendant les relances), puis Stripe l'**annule** à la fin des relances. `customer.subscription.deleted` ramène l'organisation au plan gratuit avec l'e-mail de downgrade existant. **Aucun code d'annulation côté app.**

**État « carte enregistrée »** (`has_payment_method`) : à chaque synchro (§4.4, §4.5), vrai si l'abonnement porte un `default_payment_method`/`default_source`, sinon si le client a un `invoice_settings.default_payment_method`/`default_source` — lu par `StripeService.customerHasDefaultPaymentMethod`, **seulement si l'abonnement a une remise** (l'état ne sert qu'à la période offerte, et un abonnement sans remise ne touche pas Stripe). Quand le client ajoute une carte par le portail, Stripe la pose en moyen par défaut **du client** : aucun `customer.subscription.updated` n'est émis, c'est `customer.updated` qui le signale (§4.3).

> **Réglage Stripe requis** : Dashboard → **Facturation → Recouvrement des revenus** (Billing → Revenue recovery) → « Si toutes les relances échouent » : **annuler l'abonnement**. Avec « laisser impayé » ou « marquer comme impayé », l'abonnement resterait `past_due`/`unpaid` et l'organisation garderait son plan payant. L'endpoint webhook doit aussi écouter `customer.updated` (`docs/dev/stripe.md`).

### 3.5 Offres du back-office

Depuis la fiche d'une organisation, un admin plateforme offre un abonnement, change le plan, offre des mois ou des modules (droits, garde-fous et journal : `docs/domain/auth-acl.md`).

| Geste                | Appel Stripe                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| Offrir un abonnement | `subscriptions.create` : prix **mensuel**, coupon à 100 %, `default_incomplete` — 0 € dû, donc `active` |
| Changer de plan      | `subscriptions.update` : prix de l'item de plan, `proration_behavior: 'none'`                           |
| Offrir des mois      | `subscriptions.update` : coupon à 100 % **en tête** de `discounts`                                      |
| Offrir un module     | aucun (`organization_modules`, `source = granted`)                                                      |

- **Coupons** : `fleetai-offer-<N>m` et `fleetai-offer-forever`, créés à la première utilisation par `StripeService.ensureOfferCoupon()`, puis réutilisés. Ne pas les modifier dans Stripe.
- **Ordre des remises** : la synchro ne lit que `discounts[0]`, d'où le coupon en tête. Une offre à 100 % déjà en place est remplacée et la durée repart d'aujourd'hui ; une autre remise du client est gardée.
- **Vers Entreprise** : les items de modules et d'add-ons sortent de l'abonnement, le plan les inclut. Aucun e-mail « module désactivé » ne part.
- **Facturation annuelle** : une remise de quelques mois ne s'applique qu'à une facture émise pendant ces mois. Elle offrirait l'année entière ou rien : seule l'offre sans limite est admise.
- **Fin d'une offre** : même cycle que §3.4 (bandeau, rappel J-7, puis annulation par Stripe sans carte).
- **Course avec le webhook** : `applySync()` relit l'organisation sous verrou ; le second passage voit le plan déjà à jour et ne renvoie pas l'e-mail de changement de plan.

---

## 4. Flux de synchronisation (Webhooks)

### 4.1 Endpoint

`POST /webhooks/stripe` — route publique (hors middleware auth), déclarée dans [`start/routes/webhooks.ts`](../start/routes/webhooks.ts).

### 4.2 Vérification de signature

```ts
const event = stripeService.constructWebhookEvent(request.raw(), signature)
// Lève une erreur → HTTP 400 si signature invalide
```

`request.raw()` est toujours populé par le bodyparser AdonisJS avant parsing JSON, ce qui garantit l'intégrité du corps brut nécessaire à la vérification HMAC.

La vérification passe par le **statique** `Stripe.webhooks` et non par une instance : le HMAC est
purement local, il n'a pas besoin de `STRIPE_SECRET_KEY`. Les coupler ferait répondre 400 à _tous_
les événements dès que la clé API manque — et Stripe rejouerait indéfiniment (#698).

### 4.3 Événements traités

| Événement Stripe                | Handler                                                                                                                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkout.session.completed`    | `SubscriptionService.syncFromCheckoutSession()`                                                                                                                                                                                             |
| `customer.subscription.updated` | `SubscriptionService.syncFromSubscriptionEvent()`                                                                                                                                                                                           |
| `customer.subscription.deleted` | `SubscriptionService.syncFromSubscriptionEvent()`                                                                                                                                                                                           |
| `customer.updated`              | `SubscriptionService.syncPaymentMethodFromCustomer()` (#1144) — carte par défaut ajoutée/retirée via le portail : met à jour `has_payment_method`. Client sans carte par défaut : l'abonnement n'est relu chez Stripe que s'il a une remise |

### 4.4 `syncFromCheckoutSession(session)`

1. Trouve l'organisation via `stripe_customer_id`
2. Relit l'abonnement (`retrieveSubscription`, `expand: ['items.data.price', 'discounts.source.coupon', 'discounts.promotion_code']`), résout l'**item du tier** (voir §4.5 bis), calcule les modules désirés et la **remise** (voir §4.5 ter)
3. Dans une transaction : `upsertSubscription` + `reconcileSubscriptionModules` + `applyOrgPlan`

### 4.4 bis Idempotence du webhook (#703)

`POST /webhooks/stripe` ne gardait **aucune trace** des événements déjà traités : chaque livraison était rejouée intégralement. Si le rejeu était inoffensif, c'était par **effet de bord** — l'upsert de synchro, clé sur `organizationId`, réécrivait les mêmes valeurs. Personne n'avait conçu cette idempotence, et rien ne la protégeait : il suffisait d'ajouter au chemin de synchro une écriture non idempotente (compteur, ligne d'historique, notification, écriture comptable) pour que le rejeu la duplique.

`StripeWebhookService.process(event)` ouvre désormais **une** transaction et y fait deux choses :

1. **réserver** l'événement — `INSERT … ON CONFLICT (stripe_event_id) DO NOTHING RETURNING id` dans `processed_stripe_events`. Aucune ligne rendue ⇒ c'est un rejeu : on sort, on répond `200 { received: true }`, on n'écrit rien ;
2. sinon, **aiguiller** vers `SubscriptionService`, qui reçoit cette même transaction (paramètre `trx` optionnel) au lieu d'en ouvrir une seconde.

Les deux points comptent :

- **`ON CONFLICT` plutôt qu'un `SELECT` puis un `INSERT`** : deux livraisons simultanées du même `evt_…` passeraient toutes deux la lecture, et la seconde casserait sur l'index unique — une 500, donc un rejeu de plus. PostgreSQL tranche en une instruction.
- **Même transaction que la synchro** : une trace commitée _avant_ marquerait l'événement traité alors qu'un échec du traitement l'a annulé — Stripe ne le rejouerait jamais, l'événement serait perdu. Commitée _après_, elle laisserait une fenêtre où un rejeu concurrent rejouerait tout. Ensemble, les deux issues sont exclues.
- Les events applicatifs (`OrganizationPlanUpgraded`…) partent via `trx.after('commit')` : leurs listeners envoient e-mails et notifications, qui ne doivent jamais s'appuyer sur une transaction encore annulable.

La rétention est de **30 jours** (`PROCESSED_EVENT_RETENTION_DAYS`), purgée par le cron `daily-purge-processed-stripe-events` à 02:00 : Stripe ne rejoue pas au-delà de trois jours, le reste est de la marge de diagnostic.

### 4.5 `syncFromSubscriptionEvent(stripeSub)`

1. Trouve l'organisation via `stripe_customer_id`
2. Résout l'item du tier et détermine le nouveau plan :
   - Si `stripeSub.status === 'canceled'` → `'starter'`
   - Sinon → plan déduit du `priceId` de l'item du tier (mapping env vars)
3. Résout la **remise** (voir §4.5 ter) — hors transaction, car elle peut appeler Stripe
4. Dans une transaction : `upsertSubscription` + `reconcileSubscriptionModules` + `applyOrgPlan`

C'est ici que le downgrade vers Starter s'opère automatiquement à l'annulation.

### 4.5 bis Abonnements multi-items (épic #327)

Avec les modules add-ons, un abonnement Stripe porte **plusieurs items** : un item de base (le tier Pro/Enterprise) + un item par module. La sync gère cela ainsi :

- **`resolveTierItem(stripeSub)`** : retient le premier item dont le prix mappe un tier (via `planFromPriceId`). L'item du tier n'est plus forcément à l'index 0 — c'est lui qui fixe le plan, les bornes de période et l'intervalle de facturation. Rend **`null`** sur un abonnement sans aucun item (#704) : il ne décrit aucun plan et ne porte aucune borne de période.
- **Abonnement sans item (#704)** : `syncFromCheckoutSession` et `syncFromSubscriptionEvent` sortent alors sans rien écrire — ni `subscriptions`, ni le plan de l'organisation, ni les modules — en loggant l'événement ignoré en `warn`, et le webhook répond **200**. Un 4xx/5xx ferait rejouer Stripe indéfiniment sur un événement qu'aucun rejeu ne peut rendre traitable. Corollaire assumé : un `customer.subscription.deleted` arrivant sans item **ne rétrograde pas** l'organisation — l'annulation se traite sur l'événement qui porte ses items.
- **`desiredModulesFrom(stripeSub, plan)`** : mappe chaque item de module via `StripeService.moduleForPriceId(priceId)`. Un abonnement annulé (plan `starter`) ne conserve aucun module.
- **`OrganizationModuleService.reconcileSubscriptionModules(orgId, desired, trx)`** : dans la même transaction que l'upsert, retire les modules `subscription` absents des items, ajoute/actualise les désirés (avec leur `stripe_subscription_item_id`), et **ne touche jamais un module `granted`**.

### 4.5 ter Remise de l'abonnement (#955)

`resolveDiscount(stripeSub)` retient `discounts[0]` (Checkout n'en pose qu'une, la page Facturation n'en affiche qu'une) et rend `null` quand `discounts` est vide/absent ou que l'abonnement est `canceled`. Dans un payload webhook, `discounts` est une liste d'**identifiants** non développés : la synchro relit alors l'abonnement avec `expand` — l'appel réseau n'a lieu **que** dans ce cas, un abonnement sans remise ne touche jamais Stripe (c'est ce qui garde toutes les fixtures de test hors réseau). `discountFromStripe` (`app/services/promo_code_service.ts`) est le seul endroit qui connaît la forme Stripe de la remise : coupon sous `source.coupon`, code promo sous `promotion_code.code` (connu seulement si développé — un coupon posé depuis le Dashboard n'a pas de code), fin sous `end`.

### 4.6 `upsertSubscription(organizationId, stripeSub, tierItem, discount)`

`Subscription.updateOrCreate({ organizationId }, { ... })` — un seul enregistrement par organisation (contrainte UNIQUE sur `organization_id`). Les neuf colonnes `discount_*` sont réécrites à chaque synchro : toutes à `null` quand la remise a disparu.

**Garde d'attribution (#705).** `subscriptions` porte **deux** clés d'unicité : `organization_id` et `stripe_subscription_id`. L'upsert n'étant clé que sur la première, un `sub_…` rattaché à l'organisation A qui arriverait sur l'organisation B (abonnement déplacé d'un client à l'autre côté Stripe, `stripe_customer_id` réattribué, deux organisations créées depuis le même client) déclenchait un `INSERT` rejeté par PostgreSQL sur la seconde — une 500, donc un rejeu Stripe indéfini. `subscriptionHolderElsewhere(organizationId, stripeSubscriptionId, trx)` détecte désormais le conflit **dans la transaction de synchro**, avant toute écriture : rien n'est écrit (ni `subscriptions`, ni le plan, ni les modules), le conflit est loggé en `error` avec les deux `organizationId`, et le webhook répond **200**. C'est une incohérence de données qui demande un arbitrage humain : deviner laquelle des deux organisations garde l'abonnement reviendrait à retirer son plan payant à l'autre sur la foi d'un webhook.

**Bornes de période (Stripe v22+)** : les champs `current_period_start/end` ont quitté l'objet `Stripe.Subscription` en v22 pour l'**item d'abonnement**. `getPeriodBounds(tierItem)` les **lit** sur l'item du tier (voir §4.5 bis) — aucun recalcul. Les bornes de Stripe font foi : elles intègrent déjà essais, pauses et ajustements en cours de cycle, qu'une reconstruction depuis `billing_cycle_anchor` et `recurring.interval` fausserait (correctif A-07).

---

## 5. Système de quotas

### 5.1 Source de vérité

`organizations.plan` — mis à jour par le webhook, jamais par l'utilisateur directement. `PLAN_LIMITS` dans `shared/types/plan.ts` traduit ce plan en limites concrètes.

### 5.2 `QuotaService`

Quatre méthodes d'assertion ; toutes lèvent `QuotaExceededError` si dépassement :

| Méthode                   | Type de vérification  | Modèle compté            |
| ------------------------- | --------------------- | ------------------------ |
| `assertCanAddBoat(org)`   | COUNT vs `maxBoats`   | `Boat`                   |
| `assertCanAddMember(org)` | COUNT vs `maxMembers` | `OrganizationMembership` |
| `assertCanUseAI(org)`     | booléen `canUseAI`    | —                        |
| `assertCanExport(org)`    | booléen `canExport`   | —                        |

`canCustomizeAI` (Enterprise) n'a pas d'assertion `QuotaService` : la garde est faite directement dans `SettingsController` via `PLAN_LIMITS[org.plan].canCustomizeAI`. Voir [`docs/domain/ai-customization.md`](domain/ai-customization.md).

`canAddBoat(org)` est la version booléenne (non-throwing) utilisée pour afficher l'état du bouton côté UI.

**Court-circuit illimité** : si `maxBoats === null` (enterprise), aucune requête COUNT n'est effectuée.

### 5.3 Points d'application

```
Action utilisateur           Controller                   QuotaService
─────────────────────────────────────────────────────────────────────
Créer un bateau         BoatsController.store()      assertCanAddBoat()
Inviter un membre       OrganizationInvitationsController  assertCanAddMember()
Ajouter un membre       OrganizationMembersController      assertCanAddMember()
Utiliser l'IA           AiController.*               assertCanUseAI()
Exporter                (selon implémentation)       assertCanExport()
```

### 5.4 `QuotaExceededError`

Définie dans `app/exceptions/quota_errors.ts`. Porte `{ feature, limit, current, upgradeTo, alreadyOverLimit }`.

**Le handler global est le seul à traiter un refus de quota** : il flashe le
message et l'action `errorAction` vers `/settings/billing` (l'upsell « Voir les
offres », #418), puis redirige en arrière. Un contrôleur n'intercepte donc pas
`QuotaExceededError` pour reproduire ce comportement — il la laisse remonter.

Deux cas justifient encore un `catch` :

- **rediriger ailleurs** que vers la page précédente (`client_media_controller`
  vers la facturation, `spare_part_chat_controller` vers la fiche pièces, les
  middlewares de plan qui gardent l'entrée d'une page) ;
- **flasher sans rediriger**, quand la méthode poursuit et choisit sa propre
  destination (`ai_controller`, `assistant_controller`, les deux chats
  publics).

Dans ces cas, la clé du message vient de **`quotaFlashKey(error)`**, jamais
d'un littéral : `flash.quota.${feature}Exceeded` ne marche pas pour
`ai_tokens`, dont la clé traduite est `aiTokensExceeded`. `quotaFlashKey` porte
aussi le cas du stockage déjà dépassé (`storageOverflow`).

---

## 6. Affichage des quotas (frontend)

`SettingsController.billing()` calcule `QuotaUsage` en parallèle avec `getActive()` :

```ts
const [boatCount, memberCount, activeSub] = await Promise.all([
  Boat.query().where('organizationId', org.id).count('* as total'),
  OrganizationMembership.query().where(...).count(...),
  this.subscriptionService.getActive(org.id),
])
```

La prop `quotaUsage` transmise au frontend :

```ts
{
  boats:   { used: N, limit: PLAN_LIMITS[org.plan].maxBoats },
  members: { used: N, limit: PLAN_LIMITS[org.plan].maxMembers },
  canUseAI: PLAN_LIMITS[org.plan].canUseAI,
  canExport: PLAN_LIMITS[org.plan].canExport,
}
```

`SettingsBillingTab.vue` affiche des barres de progression et des badges de feature à partir de cette prop. La prop `subscription: SubscriptionInfo | null` contrôle l'affichage du bouton "Gérer l'abonnement" vs les boutons d'upgrade.

---

## 7. Table `subscriptions`

| Colonne                       | Type            | Notes                                                                                                 |
| ----------------------------- | --------------- | ----------------------------------------------------------------------------------------------------- |
| `organization_id`             | FK unique       | 1 abonnement max par org                                                                              |
| `stripe_subscription_id`      | string unique   | ID Stripe `sub_xxx`                                                                                   |
| `stripe_price_id`             | string          | ID du prix actif                                                                                      |
| `plan_tier`                   | enum            | starter / pro / enterprise                                                                            |
| `status`                      | enum            | active, trialing, past_due, canceled, incomplete, incomplete_expired, unpaid, paused                  |
| `billing_interval`            | enum            | month / year                                                                                          |
| `current_period_start`        | datetime        | lu sur l'item Stripe du tier (`getPeriodBounds()`)                                                    |
| `current_period_end`          | datetime        | date de prochain renouvellement                                                                       |
| `cancel_at_period_end`        | boolean         | annulation programmée                                                                                 |
| `discount_coupon_id`          | string, null    | coupon Stripe de la remise active (#955) — `null` sans remise, comme toutes les colonnes `discount_*` |
| `discount_promo_code`         | string, null    | code promo saisi (graphie canonique Stripe), `null` pour un coupon posé sans code                     |
| `discount_name`               | string, null    | nom du coupon                                                                                         |
| `discount_percent_off`        | float, null     | pourcentage de remise (exclusif avec le montant)                                                      |
| `discount_amount_off_cents`   | integer, null   | montant de remise en centimes, par période de facturation                                             |
| `discount_currency`           | string(3), null | devise du montant                                                                                     |
| `discount_duration`           | enum, null      | `forever` / `once` / `repeating`                                                                      |
| `discount_duration_in_months` | integer, null   | nombre de mois — `repeating` uniquement                                                               |
| `discount_end`                | datetime, null  | fin de la remise (`Discount.end`) — `repeating` uniquement                                            |
| `has_payment_method`          | boolean         | moyen de paiement par défaut (abonnement ou client Stripe), #1144 — voir §3.4                         |
| `free_period_reminded_for`    | datetime, null  | fin de la période offerte déjà rappelée (J-7) — garde d'idempotence, #1144                            |

`SubscriptionService.getActive()` interroge les statuts `active`, `trialing` et `past_due` — un abonnement `past_due` est encore considéré actif pour ne pas bloquer l'accès immédiatement.

---

## 8. Variables d'environnement Stripe

Toutes optionnelles (`Env.schema.string.optional()`) pour permettre les migrations sans credentials Stripe.

| Variable                                       | Rôle                                               |
| ---------------------------------------------- | -------------------------------------------------- |
| `STRIPE_SECRET_KEY`                            | Clé secrète API Stripe (`sk_live_…` / `sk_test_…`) |
| `STRIPE_WEBHOOK_SECRET`                        | Secret de signature webhook (`whsec_…`)            |
| `STRIPE_PUBLIC_KEY`                            | Clé publique (usage frontend si besoin)            |
| `STRIPE_CUSTOMER_PORTAL_ID`                    | ID de configuration du Customer Portal (`bpc_…`)   |
| `STRIPE_PRO_MONTHLY_PRICE_ID`                  | Prix Pro mensuel                                   |
| `STRIPE_PRO_ANNUAL_PRICE_ID`                   | Prix Pro annuel                                    |
| `STRIPE_ENTERPRISE_MONTHLY_PRICE_ID`           | Prix Enterprise mensuel                            |
| `STRIPE_ENTERPRISE_ANNUAL_PRICE_ID`            | Prix Enterprise annuel                             |
| `STRIPE_MODULE_CHARTER_MONTHLY_PRICE_ID`       | Prix module Location mensuel (15 €)                |
| `STRIPE_MODULE_CHARTER_ANNUAL_PRICE_ID`        | Prix module Location annuel (144 €)                |
| `STRIPE_MODULE_CRM_INVOICING_MONTHLY_PRICE_ID` | Prix module CRM & Facturation mensuel              |
| `STRIPE_MODULE_CRM_INVOICING_ANNUAL_PRICE_ID`  | Prix module CRM & Facturation annuel               |

Si `STRIPE_SECRET_KEY` est absent, `StripeService` lève `StripeNotConfiguredError` → le controller flash un message d'erreur et redirige sans crasher.

> **Note tests** : `.env.test` fixe `STRIPE_SECRET_KEY=` (vide) pour empêcher tout appel réseau réel, et des IDs de prix factices (`price_test_*`) pour un mapping priceId↔tier/module déterministe.

---

## 9. Séquence complète : premier achat

```
Utilisateur                App                    Stripe
    │                       │                        │
    │  POST /billing/checkout│                        │
    │──────────────────────►│                        │
    │                       │  customers.create()    │
    │                       │───────────────────────►│
    │                       │◄───────────────────────│
    │                       │  (stripeCustomerId sauvegardé)
    │                       │                        │
    │                       │  checkout.sessions.create()
    │                       │───────────────────────►│
    │                       │◄───────────────────────│
    │  409 X-Inertia-Location│                        │
    │◄──────────────────────│                        │
    │                       │                        │
    │  redirect → Stripe Checkout                    │
    │───────────────────────────────────────────────►│
    │  (paiement CB)                                 │
    │◄───────────────────────────────────────────────│
    │  redirect → /settings/billing?checkout=success │
    │──────────────────────►│                        │
    │                       │                        │
    │                       │◄── POST /webhooks/stripe│
    │                       │    checkout.session.completed
    │                       │                        │
    │                       │  upsert subscriptions  │
    │                       │  org.plan = 'pro'      │
    │                       │                        │
    │  GET /settings/billing │                        │
    │──────────────────────►│                        │
    │◄──────────────────────│                        │
    │  (affiche plan Pro + quotas mis à jour)        │
```

---

## 10. Fichiers de référence

| Fichier                                                                                 | Rôle                                                          |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [`shared/types/plan.ts`](../shared/types/plan.ts)                                       | `PLAN_LIMITS`, `PlanTier`, `QuotaUsage`                       |
| [`shared/types/billing.ts`](../shared/types/billing.ts)                                 | `SubscriptionInfo`, `CheckoutPayload`, `DiscountDetails`…     |
| [`app/services/quota_service.ts`](../app/services/quota_service.ts)                     | Assertions de quotas                                          |
| [`app/services/pricing_catalog_service.ts`](../app/services/pricing_catalog_service.ts) | Confrontation du barème au catalogue Stripe (`pricing:check`) |
| [`app/services/stripe_service.ts`](../app/services/stripe_service.ts)                   | Client Stripe, sessions, `findPromotionCode`                  |
| [`app/services/promo_code_service.ts`](../app/services/promo_code_service.ts)           | Résolution d'un code promo, lecture de la remise (#955)       |
| [`app/services/subscription_service.ts`](../app/services/subscription_service.ts)       | Sync webhooks, `getActive`, `toInfo`                          |
| [`app/controllers/billing_controller.ts`](../app/controllers/billing_controller.ts)     | Checkout, portal, webhook                                     |
| [`app/exceptions/quota_errors.ts`](../app/exceptions/quota_errors.ts)                   | `QuotaExceededError`                                          |
| [`app/exceptions/billing_errors.ts`](../app/exceptions/billing_errors.ts)               | `StripeNotConfiguredError`, `InvalidPromoCodeError`…          |
| [`app/models/subscription.ts`](../app/models/subscription.ts)                           | Modèle Lucid                                                  |
| [`app/models/organization.ts`](../app/models/organization.ts)                           | `plan`, `stripeCustomerId`, relation subscription             |
| [`start/routes/webhooks.ts`](../start/routes/webhooks.ts)                               | Route publique webhook                                        |
| [`start/routes/settings.ts`](../start/routes/settings.ts)                               | Routes billing (checkout, portal)                             |

Les cartes de test Stripe standard :

Numéro Résultat
4242 4242 4242 4242 Paiement réussi
4000 0000 0000 0002 Carte refusée
4000 0025 0000 3155 Authentification 3D Secure requise
4000 0000 0000 9995 Fonds insuffisants
Pour toutes : date d'expiration n'importe quelle date future, CVC n'importe quels 3 chiffres, code postal n'importe quoi.
