# Stripe — Configuration et utilisation

> Guide opérationnel : variables d'environnement, dev local, mise en production.  
> Pour l'architecture technique (webhooks, services, quotas), voir [`docs/billing-and-quotas.md`](../billing-and-quotas.md).

---

## Variables d'environnement

| Variable                                       | Obligatoire | Description                                                                             |
| ---------------------------------------------- | ----------- | --------------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`                            | Oui         | Clé secrète API (`sk_live_...` en prod, `sk_test_...` en dev)                           |
| `STRIPE_WEBHOOK_SECRET`                        | Oui         | Secret de signature webhook (`whsec_...`)                                               |
| `STRIPE_CONNECT_WEBHOOK_SECRET`                | Connect     | Secret de l'endpoint « comptes connectés » `/webhooks/stripe/connect` (#876)            |
| `STRIPE_PUBLIC_KEY`                            | Non         | Clé publique (`pk_live_...` / `pk_test_...`)                                            |
| `STRIPE_PRO_MONTHLY_PRICE_ID`                  | Oui         | Price ID mensuel plan Pro (`price_...`)                                                 |
| `STRIPE_PRO_ANNUAL_PRICE_ID`                   | Oui         | Price ID annuel plan Pro (`price_...`)                                                  |
| `STRIPE_ENTERPRISE_MONTHLY_PRICE_ID`           | Oui         | Price ID mensuel plan Enterprise (`price_...`)                                          |
| `STRIPE_ENTERPRISE_ANNUAL_PRICE_ID`            | Oui         | Price ID annuel plan Enterprise (`price_...`)                                           |
| `STRIPE_MODULE_CHARTER_MONTHLY_PRICE_ID`       | Modules     | Price ID mensuel module Location (`price_...`)                                          |
| `STRIPE_MODULE_CHARTER_ANNUAL_PRICE_ID`        | Modules     | Price ID annuel module Location (`price_...`)                                           |
| `STRIPE_MODULE_CRM_INVOICING_MONTHLY_PRICE_ID` | Modules     | Price ID mensuel module CRM & Facturation (`price_...`)                                 |
| `STRIPE_MODULE_CRM_INVOICING_ANNUAL_PRICE_ID`  | Modules     | Price ID annuel module CRM & Facturation (`price_...`)                                  |
| `STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID`    | Add-on      | Price ID mensuel add-on bateaux supplémentaires — **licensed, à l'unité** (`price_...`) |
| `STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID`     | Add-on      | Price ID annuel add-on bateaux supplémentaires — **licensed, à l'unité** (`price_...`)  |
| `STRIPE_CUSTOMER_PORTAL_ID`                    | Non         | ID config Customer Portal (`bpc_...`)                                                   |

> **Obligatoire** = pour souscrire un plan. **Modules** = requis seulement si tu vends les modules add-ons (`charter`, `crm_invoicing`). **Add-on** = requis seulement pour l'add-on quantitatif « bateaux supplémentaires ». Absents, ces flux flashent « paiement non configuré » sans crash.

⚠️ Les Price IDs commencent par `price_` — ne pas confondre avec les Product IDs (`prod_`).  
Si `STRIPE_SECRET_KEY` est absent, l'app flash un message d'erreur et ne crashe pas.

---

## Dev local

### 1. Clés de test

Dans le [dashboard Stripe](https://dashboard.stripe.com/test/apikeys) (mode **Test**), récupérer :

- `sk_test_...` → `STRIPE_SECRET_KEY`
- `pk_test_...` → `STRIPE_PUBLIC_KEY`

### 2. Price IDs de test

Dans le dashboard → **Products** → créer ou ouvrir un produit → onglet **Pricing** → copier les IDs qui commencent par `price_` pour chaque plan/intervalle.

### 3. Recevoir les webhooks en local

Installer le [Stripe CLI](https://stripe.com/docs/stripe-cli) puis :

```bash
# Première utilisation ou si clé expirée
stripe login

# Forwarder les webhooks vers l'app locale
stripe listen --forward-to localhost:5555/webhooks/stripe
```

Le CLI affiche un secret temporaire :

```
Your webhook signing secret is whsec_xxx...
```

Copier ce `whsec_...` dans `.env` :

```
STRIPE_WEBHOOK_SECRET=whsec_xxx...
```

Redémarrer le serveur. Le CLI affiche `[200]` à chaque webhook traité avec succès.

### 4. Exemple de `.env` complet en dev

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLIC_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...          # fourni par stripe listen
STRIPE_PRO_MONTHLY_PRICE_ID=price_...
STRIPE_PRO_ANNUAL_PRICE_ID=price_...
STRIPE_ENTERPRISE_MONTHLY_PRICE_ID=price_...
STRIPE_ENTERPRISE_ANNUAL_PRICE_ID=price_...
# Add-on quantitatif « bateaux supplémentaires » (optionnel, cf. section dédiée)
STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID=price_...
STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID=price_...
```

### 5. Cartes de test

| Numéro                | Résultat                           |
| --------------------- | ---------------------------------- |
| `4242 4242 4242 4242` | Paiement réussi                    |
| `4000 0000 0000 0002` | Carte refusée                      |
| `4000 0025 0000 3155` | Authentification 3D Secure requise |
| `4000 0000 0000 9995` | Fonds insuffisants                 |

Date d'expiration : n'importe quelle date future. CVC : n'importe quels 3 chiffres.

### 6. Réinitialiser un customer Stripe en dev

Si le `stripeCustomerId` stocké en base appartient au mode live (ou à un ancien test), le vider pour qu'il soit recréé :

```bash
node ace repl
```

```js
const { default: Organization } = await import('#models/organization')
const org = await Organization.findBy('stripe_customer_id', 'cus_xxx...')
org.stripeCustomerId = null
await org.save()
```

---

## Production

### 1. Clés live

Dans le [dashboard Stripe](https://dashboard.stripe.com/apikeys) (mode **Live**) :

- `sk_live_...` → `STRIPE_SECRET_KEY`
- `pk_live_...` → `STRIPE_PUBLIC_KEY`

### 2. Price IDs live

Mêmes étapes qu'en dev mais en mode **Live**. Les `price_...` de test et de prod sont différents.

### 3. Configurer le webhook

Dans le dashboard → **Developers** → **Webhooks** → **Add endpoint** :

- **URL** : `https://ton-domaine.com/webhooks/stripe`
- **Events** :
  - `checkout.session.completed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
  - `customer.updated` — carte ajoutée par le portail client pendant une période offerte (#1144)

Après création, cliquer sur l'endpoint → **Signing secret** → **Reveal** → copier le `whsec_...` → variable d'env `STRIPE_WEBHOOK_SECRET`.

⚠️ Le `whsec_` du CLI (`stripe listen`) est différent de celui du dashboard — ne pas les mélanger.

### 3 bis. Recouvrement des revenus (requis, #1144)

Dans le dashboard → **Settings** → **Billing** → **Revenue recovery** (« Facturation → Recouvrement des revenus ») → **Manage failed payments** : « If all retries for a payment fail » → **Cancel the subscription** (« annuler l'abonnement »).

C'est ce réglage qui fait redescendre au plan gratuit une organisation dont la période offerte se termine sans carte : la facture échoue, Stripe relance, puis annule, et `customer.subscription.deleted` rétrograde l'organisation. L'app n'a aucun code d'annulation propre (voir `docs/billing-and-quotas.md` §3.4).

### 4. Customer Portal (optionnel)

Dans le dashboard → **Settings** → **Billing** → **Customer portal** : configurer les options (annulation, switch plan, gestion CB), puis copier l'ID de configuration (`bpc_...`) → `STRIPE_CUSTOMER_PORTAL_ID`.

Sans cet ID, le portal s'ouvre avec la configuration par défaut de Stripe.

### 5. Exemple de variables d'env en prod

```env
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PUBLIC_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...          # depuis le dashboard, pas le CLI
STRIPE_PRO_MONTHLY_PRICE_ID=price_...
STRIPE_PRO_ANNUAL_PRICE_ID=price_...
STRIPE_ENTERPRISE_MONTHLY_PRICE_ID=price_...
STRIPE_ENTERPRISE_ANNUAL_PRICE_ID=price_...
STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID=price_...   # si add-on activé
STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID=price_...    # si add-on activé
STRIPE_CUSTOMER_PORTAL_ID=bpc_...        # optionnel
```

---

## Codes promo (#955)

> Guide d'exploitation (créer, tester, suivre, désactiver, dépanner) : [`promo-codes.md`](./promo-codes.md). Cette section n'en donne que le résumé technique.

Les codes promo sont **créés dans le Dashboard Stripe**, jamais dans l'app. Pour offrir un abonnement ou des mois à **une** organisation, passer plutôt par sa fiche du back-office (`docs/billing-and-quotas.md` §3.5) ; les coupons `fleetai-offer-*` du catalogue viennent de là. L'app se contente de vérifier le code saisi et de pré-appliquer la remise à la session Checkout.

1. **Coupon** — Dashboard → **Product catalog** → **Coupons** → **+ New** : pourcentage ou montant fixe (dans la devise des prix), durée `Once` / `Repeating` (N mois) / `Forever`, et, sous _Apply to specific products_, les produits des plans Pro / Entreprise. Plafond d'utilisations et date limite facultatifs.
2. **Code promo** — depuis le coupon, **Promotion codes** → **+ New** : le code que le client tape (ex. `ASSO50`, comparaison insensible à la casse), restrictions facultatives (première transaction uniquement, montant minimum, client donné).
3. Test et Live ont chacun leur catalogue : un code créé en mode test n'existe pas en production.

Ce que fait l'app (`PromoCodeService`, `BillingController.checkout`) :

- `promotionCodes.list({ code, active: true, expand: ['data.promotion.coupon'] })` puis contrôle local (coupon `valid`, `expires_at`, `max_redemptions`). Un code inconnu, inactif, expiré ou épuisé est refusé **sous le champ**, sans ouvrir de session.
- La session est créée avec `discounts: [{ promotion_code }]`. **Jamais `allow_promotion_codes`** : Stripe interdit de le combiner avec `discounts`, et le champ Stripe ferait doublon avec le nôtre.
- Les restrictions que seul Stripe évalue (première transaction, montant minimum, produits) sont refusées par `checkout.sessions.create` (`StripeInvalidRequestError`) et affichées « ne s'applique pas à cet abonnement ».
- La remise est ensuite relue par le webhook (`discounts` sur `customer.subscription.updated` / `checkout.session.completed`, relecture avec `expand` si les identifiants arrivent nus) et persistée dans `subscriptions.discount_*` pour l'affichage. Aucun nouvel événement webhook à abonner.

Un coupon posé à la main sur un client depuis le Dashboard (sans code promo) est synchronisé de la même façon, simplement sans `discount_promo_code`.

---

## Add-ons quantitatifs — « bateaux supplémentaires » (épic #333)

L'add-on `extra_boats` est facturé **à la quantité** : le code place `quantity` sur l'item d'abonnement (checkout / `addSubscriptionItem` / `updateSubscriptionItemQuantity`) et Stripe multiplie `unit_amount × quantity`. Le Price doit donc être **récurrent et `licensed`** (à l'unité) — surtout **pas `metered`**, qui imposerait des usage records et casserait la sync déclarative.

Montants (EUR, cf. `ADDON_PRICES.extra_boats` dans `shared/types/plan.ts`) :

- **Mensuel** : `interval = month`, `unit_amount = 400` (4,00 €/bateau/mois)
- **Annuel** : `interval = year`, `unit_amount = 3600` (36,00 €/bateau/an, soit 3 €/mois)

Création via Stripe CLI (mode Test puis Live) :

```bash
# 1. Produit
stripe products create --name="Bateaux supplémentaires"
# → note le prod_...

# 2. Prix mensuel à l'unité (licensed)
stripe prices create \
  --product=prod_XXX --currency=eur --unit-amount=400 \
  -d "recurring[interval]=month" -d "recurring[usage_type]=licensed"

# 3. Prix annuel à l'unité (licensed)
stripe prices create \
  --product=prod_XXX --currency=eur --unit-amount=3600 \
  -d "recurring[interval]=year" -d "recurring[usage_type]=licensed"
```

Copier les deux `price_...` retournés dans :

```env
STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID=price_...
STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID=price_...
```

Aucun nouvel event webhook à configurer : l'ajout / le changement de quantité / le retrait de l'item déclenchent `customer.subscription.updated`, déjà écouté.

Les prix des **modules** (`charter`, `crm_invoicing`) suivent le même schéma `licensed` (quantité 1), variables `STRIPE_MODULE_*`.

---

## Stripe Connect — paiement en ligne des factures (#876)

Les organisations encaissent leurs clients **sur leur propre compte Stripe**
(Connect Standard, charges directes) ; le compte FleetAi ne voit passer aucun
fonds. Architecture et règles métier : [`docs/domain/invoicing.md`](../domain/invoicing.md) §7 bis.

1. **Activer Connect** sur le compte plateforme (dashboard → Connect → Get
   started), type de compte **Standard**.
2. **Endpoint webhook des comptes connectés** : dashboard → Developers →
   Webhooks → Add endpoint → « Events on **Connected accounts** », URL
   `https://<domaine>/webhooks/stripe/connect`, événements
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `account.updated`. Copier son `whsec_...` dans
   `STRIPE_CONNECT_WEBHOOK_SECRET` — il est **distinct** de
   `STRIPE_WEBHOOK_SECRET`.
3. En local :

```bash
stripe listen --forward-connect-to localhost:5555/webhooks/stripe/connect
```

Sans `STRIPE_SECRET_KEY`, la carte « Paiement en ligne » de `/settings/billing`
affiche « indisponible » ; sans `STRIPE_CONNECT_WEBHOOK_SECRET`, l'endpoint
répond 400 à tout événement.

## Tester le webhook (#698)

`tests/functional/billing/stripe_webhook.spec.ts` exerce la **vraie** vérification de signature —
la doubler reviendrait à ne pas tester ce qui protège une route publique. Aucun appel réseau n'a
lieu : le HMAC est local, et le seul appel distant du chemin (`retrieveSubscription`, sur
`checkout.session.completed`) passe par `swapStripeService()` de `tests/support/fakes.ts`.

`.env.test` porte `STRIPE_WEBHOOK_SECRET=whsec_test_secret` — une valeur factice, pas un secret :
elle ne sert qu'à signer les fixtures. `STRIPE_SECRET_KEY` reste **vide**, pour que les chemins
d'achat continuent de lever `StripeNotConfiguredError` comme les tests existants l'attendent.

Les fabriques vivent dans `tests/support/stripe.ts` :

```ts
const event = stripeEvent(
  'customer.subscription.updated',
  stripeSubscription({
    customer: 'cus_x',
    priceId: PRICE_IDS.proMonth,
  })
)

const response = await postStripeWebhook(client, event) // signature valide
await postStripeWebhook(client, event, { signature: null }) // en-tête absent
await postStripeWebhook(client, event, { payload: tampered }) // corps altéré après signature
```

**Le piège à connaître** : la signature porte sur les **octets exacts** du corps. Côté client Japa,
`client.send(x)` n'est _pas_ un setter de corps — c'est la méthode qui exécute la requête, et son
argument est ignoré. Le handler reçoit alors un `request.raw()` vide et répond 400 sans rien dire.
Il faut `client.json(payloadString)`, qui transmet la chaîne telle quelle. `postStripeWebhook`
referme ce piège.

---

## Diagnostic

| Symptôme                                           | Cause probable                                             | Solution                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Flash "Le paiement n'est pas encore configuré"     | `STRIPE_SECRET_KEY` absent ou `STRIPE_*_PRICE_ID` manquant | Vérifier les env vars                                                         |
| Erreur Stripe "No such customer … test mode key"   | Customer créé en live, clé test utilisée                   | Vider `stripeCustomerId` en base (voir §dev 6)                                |
| Webhook `[400] Invalid signature`                  | `STRIPE_WEBHOOK_SECRET` absent ou mauvais                  | Copier le bon `whsec_` (CLI en dev, dashboard en prod)                        |
| Webhook `[302]`                                    | Route exclue du CSRF ? Redémarrage manquant ?              | Vérifier `config/shield.ts → exceptRoutes: ['/webhooks/stripe']` + redémarrer |
| Abonnement non mis à jour après paiement           | Webhook non reçu                                           | Vérifier `stripe listen` en dev ou la config webhook dashboard en prod        |
| CLI Stripe `Authorization failed, api_key_expired` | Clé CLI expirée                                            | Relancer `stripe login`                                                       |
