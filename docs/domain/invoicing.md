# Domaine — Facturation (devis & factures)

> Documentation consolidée du module **facturation** : devis et factures
> org-scopés, réservés au plan **Enterprise**. Couvre l'intégralité de l'epic
> #282 (lots #285 socle, #286 PDF + email, #287 conversion & statuts, #288 devis
> depuis réservation).
>
> Modules liés : [`reservations-and-pricing.md`](./reservations-and-pricing.md)
> (source du pré-remplissage) et [`crew.md`](./crew.md) / CRM clients (client lié).

---

## 1. Objectif fonctionnel

Permettre à une entreprise de location/charter de gérer le **cycle documentaire**
d'une prestation :

1. **Créer des devis et des factures** multi-lignes, avec calcul de TVA, pour un
   client (optionnellement rattaché à une fiche client) et une réservation.
2. **Numéroter** les documents de façon **séquentielle et sans trou**, par
   organisation et par type (`DEV-000001` pour les devis, `FAC-000001` pour les
   factures).
3. **Générer un PDF** brandé et l'**envoyer par email** au client en pièce jointe.
4. **Gérer le cycle de vie** : convertir un devis accepté en facture, marquer une
   facture payée, basculer automatiquement en « en retard » (`overdue`).
5. **Partir d'une réservation** : générer un devis pré-rempli en un clic, avec un
   lien bidirectionnel réservation ↔ document.

La facturation est une **fonctionnalité du plan Enterprise** (gating
`canManageInvoices`). Toutes les données sont **org-scopées** (isolation stricte
entre organisations, protection IDOR).

| Lot             | Issue | Objet                                   | PR   |
| --------------- | ----- | --------------------------------------- | ---- |
| Facturation 1/4 | #285  | Socle : CRUD, numérotation, lignes, TVA | #303 |
| Facturation 2/4 | #286  | Génération PDF + envoi email            | #304 |
| Facturation 3/4 | #287  | Conversion devis→facture + statuts      | #305 |
| Facturation 4/4 | #288  | Devis pré-rempli depuis réservation     | #306 |

---

## 2. Vue d'ensemble / architecture

```
   Formulaire (Vue)                     InvoicesController                Services / DB
  ┌────────────────┐   router.post    ┌───────────────────┐   create   ┌──────────────────┐
  │ form.vue       │ ───────────────▶ │ store / update    │ ─────────▶ │ InvoiceService   │
  │ (aperçu live   │                  │ convert / markPaid│            │  - numérotation  │
  │  via helper)   │                  │ send / downloadPdf│            │  - totaux (pur)  │
  └────────────────┘                  │ createFromReserv. │            │  - lignes cascade│
          │                           └───────────────────┘            └──────────────────┘
          │ computeInvoiceTotals()            │                                 │
          ▼  (shared/helpers, PUR)            │ PDF/email                       ▼
  ┌────────────────┐                          ▼                         invoices / invoice_lines
  │ mêmes totaux   │                 InvoicePdfService (pdfkit)          invoice_counters
  │ back = front   │                 SendInvoiceEmail (queue)
  └────────────────┘
```

Deux principes structurants :

- **Cœur de calcul pur et partagé** : `computeInvoiceTotals()` vit dans
  `#shared/helpers/invoice_totals` et est appelé **à l'identique** par le backend
  (persistance autoritaire de `subtotal` / `tax_amount` / `total` / `amount` par
  ligne) et par le frontend (aperçu live dans le formulaire). L'`amount` envoyé
  par le client est **toujours ignoré et recalculé** côté serveur.
- **Contrôleurs fins, logique dans les services** : toute la logique métier
  (numérotation, cascade des lignes, conversion, statuts) est dans
  `InvoiceService` ; le PDF dans `InvoicePdfService` ; l'email dans un job de
  queue dédié.

---

## 3. Modèle de données

### `invoices`

Devis **et** factures partagent la même table, discriminés par `kind`.

| Colonne                      | Type                                                   | Notes                                                                                                           |
| ---------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `organization_id`            | FK organisations, `CASCADE`                            | Scope obligatoire                                                                                               |
| `client_id`                  | FK clients, **`SET NULL`**, nullable                   | Le document survit à la suppression du client                                                                   |
| `reservation_id`             | FK boat_reservations, **`SET NULL`**, nullable         | Lien vers la réservation d'origine (#288)                                                                       |
| `source_quote_id`            | FK **auto-référente** invoices, `SET NULL`, indexée    | Facture ← devis converti (#287)                                                                                 |
| `credited_invoice_id`        | FK **auto-référente** invoices, `RESTRICT`, indexée    | Avoir → facture qu'il corrige (#877)                                                                            |
| `kind`                       | `quote` / `invoice` / `credit_note` (#877)             | **Figé après création**                                                                                         |
| `number`                     | string                                                 | `DEV-000001` / `FAC-000001` / `AV-000001` (voir §4)                                                             |
| `client_name`                | string, nullable                                       | **Snapshot** dénormalisé (lisible même sans FK)                                                                 |
| `status`                     | `draft`/`sent`/`paid`/`overdue`/`cancelled`/`credited` | Défaut `draft` (voir §6) ; `credited` = entièrement avoirée (#877)                                              |
| `issued_at`                  | date                                                   | Date d'émission                                                                                                 |
| `due_at`                     | date, nullable                                         | Échéance (base du calcul `overdue`)                                                                             |
| `paid_at`                    | date, nullable                                         | Date de paiement (#287) — **⇔ `status = 'paid'`** (#717), sauf facture `credited` qui garde le sien (#877)      |
| `payment_method`             | string(20), nullable                                   | Moyen de règlement : `cash`/`card`/`transfer`/`check`/`other` (#717), `online` posé par Stripe seulement (#876) |
| `payment_token`              | string(64), nullable, unique                           | Jeton opaque de `/pay/:token` (#876), jamais sérialisé                                                          |
| `stripe_checkout_session_id` | string, nullable                                       | Dernière session Checkout ouverte (#876)                                                                        |
| `stripe_payment_intent_id`   | string, nullable                                       | Paiement Stripe qui a réglé la facture (#876)                                                                   |
| `subtotal`                   | decimal(10,2)                                          | Recalculé serveur                                                                                               |
| `tax_rate`                   | decimal(5,2)                                           | Pourcentage TVA (0–100)                                                                                         |
| `tax_amount`                 | decimal(10,2)                                          | Recalculé serveur                                                                                               |
| `total`                      | decimal(10,2)                                          | Recalculé serveur                                                                                               |
| `currency`                   | string(3), défaut `EUR`                                | Liste `SUPPORTED_CURRENCIES` ; défaut = devise de l’organisation (#627)                                         |
| `notes`                      | text, nullable                                         |                                                                                                                 |
| `reminder_count`             | smallint, défaut 0                                     | Relances envoyées au client (#878), badge « Relancée ×N »                                                       |
| `last_reminder_tier`         | smallint, défaut 0                                     | Dernier palier de relance traité, envoyé ou non (#878) — un palier ne se rejoue pas                             |
| `last_reminder_at`           | timestamptz, nullable                                  | Date de la dernière relance envoyée (#878)                                                                      |
| `reminders_disabled`         | bool, défaut `false`                                   | « Ne plus relancer » : client en litige (#878)                                                                  |

Contraintes : `UNIQUE(organization_id, kind, number)` + index
`(organization_id, kind, status)` et `(organization_id, issued_at)`.

> **Note decimals** : les montants sont stockés en `decimal` et manipulés côté
> modèle en `string` (précision), convertis en `number` uniquement dans les
> transformers via `Number.parseFloat`.

### `invoice_lines`

| Colonne      | Type                       | Notes                                        |
| ------------ | -------------------------- | -------------------------------------------- |
| `invoice_id` | FK invoices, **`CASCADE`** | Supprimées avec le document                  |
| `label`      | string                     | Description de la ligne                      |
| `quantity`   | decimal(10,2)              |                                              |
| `unit_price` | decimal(10,2)              |                                              |
| `amount`     | decimal(10,2)              | = `round2(quantity × unit_price)`, recalculé |
| `position`   | int                        | Ordre d'affichage (0..n)                     |

### `invoice_counters`

Compteur de numérotation, une ligne par `(organisation, kind)`.

| Colonne           | Type          | Notes                               |
| ----------------- | ------------- | ----------------------------------- |
| `organization_id` | FK, `CASCADE` |                                     |
| `kind`            | string        | `quote` / `invoice` / `credit_note` |
| `last_number`     | int, défaut 0 | Dernier numéro alloué               |

Contrainte : `UNIQUE(organization_id, kind)`.

---

## 4. Numérotation séquentielle sans trou

Objectif : des numéros **contigus** (aucun trou), **indépendants par type**, sans
remise à zéro annuelle. Réalisé dans **la même transaction** que l'insert du
document (`InvoiceService.allocateNumber`, public depuis #877 : le service des
avoirs l'appelle dans sa propre transaction) :

1. **Garantir la ligne compteur** : `INSERT ... ON CONFLICT (organization_id,
kind) DO NOTHING` (absorbe la course à la toute première création).
2. **Verrouiller et incrémenter** : `SELECT ... FOR UPDATE` sur la ligne
   compteur → sérialise les allocations concurrentes (pas de lecture obsolète
   comme un `MAX(number)+1`).
3. `number = PREFIX[kind] + String(last_number + 1).padStart(6, '0')` avec
   `PREFIX = { quote: 'DEV-', invoice: 'FAC-', credit_note: 'AV-' }`.

Comme le compteur et le document sont dans la **même transaction**, un rollback
annule aussi l'incrément : **aucun numéro n'est « brûlé »**. Les séquences devis,
factures et avoirs sont totalement indépendantes.

---

## 5. Calcul des totaux (`computeInvoiceTotals`)

Fonction **pure** partagée (`#shared/helpers/invoice_totals`), politique d'arrondi
documentée volontairement :

- `amount` par ligne = `round2(quantity × unitPrice)` — **arrondi avant de sommer**
- `subtotal` = `round2(Σ amount)` — somme des lignes déjà arrondies
- `taxAmount` = `round2(subtotal × taxRate / 100)` — **une seule base taxable**,
  pas de TVA par ligne
- `total` = `round2(subtotal + taxAmount)`

`create()` et `update()` appellent systématiquement ce helper et persistent
`String(...)` des résultats ; **l'`amount` du payload client est ignoré**. Le
frontend appelle la même fonction en `computed` pour l'aperçu live → l'estimation
affichée correspond exactement à ce qui est stocké.

---

## 6. Cycle de vie & statuts

Statuts : `draft` → `sent` → `paid`, avec `overdue` (retard) et `cancelled`
(annulation) comme états transverses.

```
   draft ──(send)──▶ sent ──(markPaid)──▶ paid
                       │
                       └──(échéance dépassée, non payé, job quotidien)──▶ overdue

   quote (kind=quote) ──(convert)──▶ nouvelle invoice (kind=invoice, source_quote_id)
```

| Transition                    | Déclencheur                                                        | Règles / gardes                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Envoi** (#286)              | `POST /invoices/:id/send`                                          | `draft → sent` uniquement (payée/annulée non rétrogradée) ; refuse si le client n'a pas d'email                                                                                                                                                      |
| **Conversion** (#287)         | `POST /invoices/:id/convert`                                       | Uniquement un `quote` (`NotAQuoteError`), une seule fois (`QuoteAlreadyConvertedError`). Crée une **nouvelle** facture `FAC-`, recopie client/réservation/lignes/TVA/notes, `status=draft`, `source_quote_id` = devis                                |
| **Émission manuelle** (#1182) | `POST /invoices/:id/mark-sent`                                     | Brouillon hors avoir (`CannotMarkSentError` sinon) → `sent` **sans e-mail** (pièce remise hors de l'application). `InvoiceSent` pour une facture, audit `invoice.send` avec `metadata.manual = true`, lien de paiement en ligne posé comme à l'envoi |
| **Paiement** (#287)           | `POST /invoices/:id/pay`                                           | Uniquement une `invoice` non annulée (`CannotMarkPaidError`), pas déjà payée (`InvoiceAlreadyPaidError`, #1183 : gardes sur la ligne verrouillée `FOR UPDATE`) → `status=paid`, `paid_at` horodaté                                                   |
| **Retard auto** (#287)        | Job planifié `MarkOverdueInvoices`                                 | Bascule en `overdue` toute facture `sent`, non payée, `due_at` dépassée. Idempotent. Notifie les administrateurs (`invoice.overdue`, #878)                                                                                                           |
| **Relance** (#878)            | Job `SendInvoiceReminders` (06:30), `POST /invoices/:id/reminders` | Facture `overdue` sans « ne plus relancer ». Ne change pas le statut — voir §7 quater                                                                                                                                                                |
| **Paiement corrigé** (#717)   | `PATCH /invoices/:id/payment`                                      | Facture émise ni annulée ni avoirée (`CannotEditPaymentError`). Écrit **uniquement** `paid_at` + `payment_method` ; une date posée règle la facture, une date effacée la remet à `sent`. Sur un avoir : le remboursement                             |
| **Avoir** (#877)              | `POST /invoices/:id/credit-notes`                                  | Facture `sent`/`overdue`/`paid`. Crée un avoir `AV-` (`sent`) ; la facture passe à `credited` quand la somme des avoirs atteint son total — voir §7 ter                                                                                              |

### Verrouillage d'une facture émise (#717)

Une **facture émise** — `kind = 'invoice'` sortie du brouillon, donc `sent`,
`paid`, `overdue` ou `cancelled` — est une **pièce comptable figée** : ni ses
montants, ni ses lignes, ni son numéro, ni sa nature, ni sa date d'émission, ni
son statut ne se réécrivent.

| Document                                  | Édition complète | Paiement corrigeable      |
| ----------------------------------------- | ---------------- | ------------------------- |
| Devis (`quote`), quel que soit son statut | ✅               | ❌                        |
| Facture `draft`                           | ✅               | ❌ (le formulaire suffit) |
| Facture `sent` / `paid` / `overdue`       | ❌               | ✅                        |
| Facture `cancelled`                       | ❌               | ❌ (rien à encaisser)     |
| Facture `credited` (#877)                 | ❌               | ❌ (soldée par avoir)     |
| Avoir (`credit_note`, #877)               | ❌               | ✅ (le remboursement)     |

- `GET /invoices/:id/edit` sur une facture émise **redirige** vers sa fiche avec
  un flash (`flash.invoices.locked`) ; le bouton « Modifier » disparaît de la
  fiche et de la liste (`canEditInvoice`, helper partagé).
- `PUT /invoices/:id` sur une facture émise est **refusé** au service
  (`InvoiceLockedError`), même avec un payload valide : la garde ne dépend pas de
  l'UI.
- Seul `PATCH /invoices/:id/payment` reste ouvert, avec son **validateur dédié**
  (`updateInvoicePaymentValidator` : `paidAt`, `paymentMethod` — rien d'autre
  n'est lu). Une correction de montant passe par un **avoir**, pas par une
  réécriture.
- L'**anonymisation du client** respecte ce verrou (#1235) : elle remplace
  `client_name` sur les factures en brouillon et les devis non convertis
  seulement. Un devis converti garde le nom : la conversion est la seule trace
  de son acceptation.

**Invariant `paid_at is not null ⇔ status = 'paid'`.** Avant #717, `update` ne
touchait jamais `paid_at` : une facture repassée en brouillon gardait sa date de
paiement. Désormais `update` (donc brouillons et devis) aligne les deux — statut
`paid` ⇒ date horodatée si absente, tout autre statut ⇒ `paid_at` et
`payment_method` effacés — et `updatePayment` fait dériver le statut de la date.
La migration
`1851000000000_alter_invoices_add_payment_method_and_clear_stale_paid_at`
rattrape les lignes déjà incohérentes.

### Le formulaire ne fait ni envoyer ni encaisser (#1182)

Le sélecteur de statut du formulaire et `createInvoiceValidator` /
`updateInvoiceValidator` ne connaissent que `INVOICE_FORM_STATUSES`, c'est-à-dire
`draft` et `cancelled` (`shared/helpers/invoice_lifecycle.ts`, type
`InvoiceFormStatus`). `sent`, `paid` et `overdue` y sont refusés par une erreur
de champ sur `status` :

- l'**envoi** passe par `POST /invoices/:id/send` (`markSent`) : e-mail au
  client, `InvoiceSent` (portail propriétaire), audit `invoice.send` ;
- l'**émission sans e-mail** (pièce remise en main propre, client sans
  adresse) passe par `POST /invoices/:id/mark-sent` (`markSentManually`) :
  mêmes événement et audit, marqué `manual` ;
- le **paiement** passe par `POST /invoices/:id/pay` (`markAsPaid`) :
  `paid_at` horodaté, `InvoicePaid` (notification de l'équipe), audit
  `invoice.mark_paid` ;
- le **retard** est posé par le job quotidien.

Avant #1182, `create` acceptait `paid` sans poser `paid_at`, et `update`
faisait passer un brouillon à `sent`/`paid` sans événement ni audit.
`create()` et `update()` typent désormais le statut en `InvoiceFormStatus`.
Sans `status`, `update()` garde le statut courant : un devis déjà `sent` reste
envoyé, et le formulaire ne soumet pas un statut absent de la liste.

Chaque édition qui change réellement le document est journalisée en
`invoice.update`, au nom de son auteur (un enregistrement sans effet n'écrit
rien : `#editFingerprint` compare client, réservation, statut, dates, TVA,
devise, notes et lignes avant et après). La ligne porte `{ previousStatus,
status }` dans `metadata` quand le statut change.

Les règles vivent dans `shared/helpers/invoice_lifecycle.ts`
(`isIssuedInvoice` / `canEditInvoice` / `canEditInvoicePayment`), partagées
backend ↔ frontend : le backend les fait respecter, le frontend s'en sert pour
masquer le bouton d'édition et afficher le bloc « Paiement ».

Le passage en `overdue` est câblé via un **job de queue planifié**
(`app/jobs/mark_overdue_invoices.ts`, cron quotidien `0 6 * * *` Europe/Paris dans
`start/scheduler.ts`) qui appelle `InvoiceService.markOverdueInvoices()`.

---

## 7. Génération PDF & envoi email (#286)

### PDF — `InvoicePdfService`

- pdfkit, format A4, retourne `{ buffer, filename }`.
- **En-tête brandé** : logo + couleurs de l'organisation **si** plan Enterprise
  **et** white-label activé (`PLAN_LIMITS[plan].canWhiteLabel`), sinon branding
  FleetView par défaut (`#1e3a5f`).
- Métadonnées (dates, statut, client), tableau des lignes zébré avec pagination,
  totaux, notes et mentions légales. Tous les libellés via i18n (`invoices.pdf.*`).
- Téléchargement : `GET /invoices/:id/pdf` (inline via `?inline=1`, sinon
  attachment), **org-scopé** et **gaté Enterprise**.

### Email — `SendInvoiceEmail` (job de queue)

> **Point technique clé** : la queue sérialise le payload en **JSON** → **pas de
> Buffer en queue**. Le job **régénère le PDF dans le worker** à partir d'un
> payload minimal `{ invoiceId, organizationId, to, locale, dedupKey }`, résout
> `InvoicePdfService` via le container, construit l'i18n avec
> `i18nManager.locale(locale)`, et attache le PDF via
> `message.attachData(buffer, { filename, contentType: 'application/pdf' })`.

`EmailQueueService.sendInvoice(...)` enfile avec une **clé de dédup unique par
envoi** (composant timestamp) → les renvois sont autorisés. Le contrôleur
transitionne `draft → sent` **avant** l'enfilement, puis pose le lien de
paiement en ligne (§7 bis) : la facture doit être payable quand le job le lit.

Quand l'organisation encaisse en ligne, l'e-mail porte un bouton « Payer en
ligne » (texte et HTML) et le PDF une ligne « Payer en ligne » cliquable.

## 7 bis. Paiement en ligne par le client final (#876)

Le client du loueur règle sa facture par carte (ou tout moyen que Checkout
propose selon le compte : SEPA…) sans compte FleetAi.

- **Stripe Connect Standard** : un admin (`subscription.manage`) connecte le
  compte Stripe **de l'organisation** depuis `/settings/billing`
  (`OnlinePaymentsController`). Le compte appartient au loueur : l'argent y
  arrive directement (charge directe, `stripeAccount`), FleetAi ne prélève
  aucune commission. État : `none` → `pending` (onboarding non terminé) →
  `active` (`charges_enabled`, relu au retour d'onboarding et poussé par
  `account.updated`). Déconnecter oublie le compte côté FleetAi, sans le
  supprimer chez Stripe.
- **Payable en ligne** (`isInvoicePayableOnline`) : facture (`kind = 'invoice'`)
  `sent` ou `overdue`, non réglée, total > 0 — et organisation `active` avec le
  module Facturation actif (`canAcceptOnlinePayments`).
- **Lien** : `payment_token` (32 octets aléatoires, base64url) posé à l'envoi
  par e-mail, ou depuis la fiche (`POST /invoices/:id/payment-link`) pour une
  facture envoyée avant la connexion. Idempotent : un lien envoyé reste valable.
- **Page publique `/pay/:token`** (sans login, throttle `invoice_payment`) :
  émetteur, numéro, client, dates et montant — rien de plus que la facture.
  États `payable` / `paid` / `unavailable` ; jeton inconnu → même page en
  « lien invalide », statut 404. `POST /pay/:token/checkout` ouvre une session
  Checkout (`mode: payment`, montant = total, métadonnées `invoice_id` +
  `organization_id` sur la session **et** le PaymentIntent) et redirige.
- **Webhook** `POST /webhooks/stripe/connect` (secret
  `STRIPE_CONNECT_WEBHOOK_SECRET`, même traitement idempotent que les
  abonnements via `processed_stripe_events`) : un événement porteur de
  `account` est aiguillé vers `OnlinePaymentService`.
  `checkout.session.completed` (session payée) et
  `checkout.session.async_payment_succeeded` règlent la facture :
  `status = 'paid'`, `paid_at`, `payment_method = 'online'`,
  `stripe_payment_intent_id`. La facture est cherchée **dans l'organisation
  propriétaire du compte émetteur** : des métadonnées pointant la facture d'une
  autre organisation ne trouvent rien. Une facture déjà réglée ou annulée n'est
  pas réécrite (warning loggé).
- Après validation de la transaction : journal `invoice.paid_online` (sans
  auteur) et notification `invoice.paid_online` (poussable) aux admins.
- Le bloc Paiement de la fiche garde la date corrigeable ; le moyen `online`
  n'est jamais saisi à la main (absent de `INVOICE_PAYMENT_METHODS`).

---

## 7 ter. Avoirs (#877)

Une facture émise est figée (#717) : on ne la corrige pas, on émet un **avoir**
(note de crédit) qui l'annule en tout ou partie. Logique dans
`CreditNoteService` (`app/services/credit_note_service.ts`), écran
`invoices/credit_note` (`GET /invoices/:id/credit-note`), émission
`POST /invoices/:id/credit-notes` (`CreditNotesController`, capacité
`invoices.create`, module CRM & Facturation requis).

- **Même table** : un avoir est une ligne `invoices` `kind = 'credit_note'`,
  liée à sa facture par `credited_invoice_id` (`RESTRICT`), numérotée dans sa
  propre séquence `AV-000001`. Il hérite du client, de la réservation, de la
  devise et du **taux de TVA** de la facture ; le motif (obligatoire) est porté
  par `notes`.
- **Montants positifs** : c'est la nature de la pièce qui les retranche (PDF :
  « Total de l'avoir (à déduire) »). Pas de montant négatif dans
  `invoice_lines`.
- **Avoir total ou partiel** : sans `lines`, l'avoir reprend les lignes de la
  facture en miroir — refusé si un avoir existe déjà
  (`CreditNoteLinesRequiredError`). Avec `lines`, avoir partiel. Dans les deux
  cas `Σ avoirs ≤ total` de la facture, comparé au centime
  (`CreditNoteAmountError`) ; la facture est verrouillée `FOR UPDATE` pendant
  l'émission, deux avoirs simultanés ne dépassent pas le reste.
- **Statuts** : l'avoir naît `sent` (lu « Émis ») — jamais brouillon. Son
  « paiement » (`PATCH /invoices/:id/payment`) est le **remboursement** du
  client (`paid`, lu « Remboursé »). La facture passe à **`credited`** quand
  la somme des avoirs atteint son total : elle n'encaisse plus rien, et une
  facture payée puis avoirée **garde son `paid_at`** — seule exception à
  l'invariant `paid_at ⇔ paid`, le remboursement se suivant sur l'avoir.
- **Reste à régler** (`invoiceBalanceDue`, `shared/helpers/invoice_lifecycle.ts`)
  = `total − Σ avoirs` pour une facture `sent`/`overdue` non payée, `0`
  sinon. Exposé sur la fiche (`creditNotes`, `creditedTotal`, `balanceDue` de
  `InvoiceDetail`) et utilisé par le **paiement en ligne** (§7 bis) : la page
  `/pay/:token` et la session Checkout portent le reste, pas le total.
- **Indélébiles** : un avoir, et une facture qui en porte, ne se suppriment
  pas (`CreditNoteDeleteError`) ; un avoir ne s'édite pas (`isIssuedInvoice`).
- **Tableau de bord** : l'encours et les impayés sont **nets des avoirs** ;
  l'encaissé du mois retranche les avoirs remboursés depuis le 1er.
- **Journal** : `invoice.credit_note_issued` (entité = la facture, metadata :
  numéro de l'avoir, montant, avoir total ou non).

---

## 7 quater. Relances des factures en retard (#878)

- **Activation** : par organisation, désactivée par défaut
  (`organizations.invoice_reminders_enabled`), depuis `/settings/billing`
  (`manageBilling`), avec un message libre ajouté à chaque relance et une
  mention des pénalités de retard ajoutée à la dernière.
- **Job quotidien** `SendInvoiceReminders` (06:30, après `MarkOverdueInvoices`
  de 06:00) → `InvoiceReminderService.runDaily`. Facture `overdue`, sans
  « ne plus relancer », organisation qui a activé les relances et dont le module
  Facturation est actif. Paliers `INVOICE_REMINDER_TIERS = [3, 10, 30]` jours
  après `due_at` (jours de Paris) : le palier atteint part s'il dépasse
  `last_reminder_tier` — une facture découverte à J+40 reçoit la seule relance
  ferme.
- **Un palier ne part qu'une fois** : facture `FOR UPDATE`, palier avancé dans
  la transaction, e-mail dédupliqué `invoice_reminder:<id>:<palier>`.
- **Destinataire** : jamais un client absent, sans e-mail, anonymisé ou
  blacklisté. Le palier est alors inscrit `skipped` (motif) et les
  administrateurs reçoivent `invoice.reminder_skipped`. `reminder_count` ne
  compte que les relances envoyées.
- **E-mail** `SendInvoiceReminderEmail` (gabarit `emails/invoice_reminder.edge`,
  un gabarit paramétré par palier) : ton qui monte, reste à payer net des
  avoirs, lien « Payer en ligne », PDF joint, branding marque blanche. Une
  facture réglée entre la mise en file et l'envoi n'est pas relancée.
- **Manuel** : `POST /invoices/:id/reminders` envoie le palier suivant (plafonné
  au dernier) ; `PATCH /invoices/:id/reminders` bascule « ne plus relancer ».
- **Notifications** : `invoice.overdue` (push) le jour du passage en retard,
  `invoice.reminder_sent` / `invoice.reminder_skipped` (in-app) pour le job.
- **Journal** : `invoice.reminder_sent` (auteur `null` pour le job),
  `invoice.reminders_disabled`, `invoice.reminders_enabled`,
  `invoice_reminders.update`.

---

## 7 quinquies. Exports comptables : journal des ventes et FEC (#879)

Deux exports pour le comptable, depuis le bouton « Exporter » de `/invoices`
(`FleetExportsController`, `FleetExportService`, `FecService`). Ouverts dès que
l'organisation a le module **ou** des pièces existantes (lecture seule après
résiliation, #332), à qui a `invoices.view`, sur un plan `canExport`. Détails
communs (seuil de 5 000 lignes, arrière-plan, journal `export.run`) :
`docs/domain/csv-import-export.md`.

- **Journal des ventes** `GET /invoices/export.csv?from=&to=&kind=&status=&detail=` :
  une ligne par facture ou avoir **émis** (ni devis, ni brouillon), période sur
  `issued_at`. Colonnes : numéro, type, date, échéance, client, facture avoirée,
  HT, taux de TVA, TVA, TTC, devise, statut, date et moyen de paiement. Les
  **avoirs sont en négatif** : la somme d'une colonne est le chiffre d'affaires
  net. Le taux de TVA est unique par pièce (§5) — une colonne suffit.
  `detail=lines` : une ligne par ligne de facture.
- **FEC** `GET /invoices/export/fec?year=` : les 18 colonnes de l'article
  A47 A-1 du LPF, tabulations, dates `AAAAMMJJ`, virgule décimale,
  ISO-8859-15, fichier `<SIREN>FEC<AAAA>1231.txt`. Écritures reconstituées :
  - journal **VE** à l'émission — facture : débit 411 (TTC, compte auxiliaire
    `C<id client>` ou `DIVERS`), crédit 706 (HT), crédit 44571 (TVA, omis à 0) ; avoir : l'inverse ;
  - journal **BQ** au paiement — facture : débit 512 / crédit 411 pour le total
    **moins les avoirs non remboursés** ; avoir remboursé : débit 411 / crédit 512.
    Chaque écriture est équilibrée, numérotée par journal dans l'ordre
    chronologique (`VE000001`, `BQ000001`). Une facture `cancelled` (statut
    antérieur aux avoirs) n'est pas reprise. Devise autre que l'euro :
    `Montantdevise`/`Idevise` renseignés, montants non convertis (#627).
- **Comptes et SIREN** : `organizations.accounting_{sales,vat,customer,bank}_account`
  (défauts 706, 44571, 411, 512) et `accounting_siren`, carte « Export
  comptable » de `/settings/billing`, `PUT /settings/billing/accounting`
  (`manageBilling`, journal `accounting_settings.update`).
- **Une aide, pas un livre certifié** : pas de clôture, de validation ni de
  lettrage (`EcritureLet`, `DateLet` vides) ; `ValidDate` = date d'écriture.
  L'UI le dit à côté du bouton.

---

## 8. Devis depuis une réservation (#288)

Raccourci métier : générer un devis pré-rempli depuis une réservation.

- **Action** : bouton « Créer un devis » sur la liste flotte
  (`FleetReservationList`) **et** sur la liste par bateau
  (`ReservationList`, `/boats/:id/reservations`, #735) →
  `POST /invoices/from-reservation/:id`. Le contrôleur redirige vers la fiche du
  devis créé, donc le parcours se termine sur le document quel que soit l'écran
  de départ.
- **Pré-remplissage** (`InvoiceService.createQuoteFromReservation`) : devis
  brouillon `DEV-` lié à `reservation_id` ; **client résolu par l'email snapshot**
  de la réservation (à défaut, `client_name` texte libre conservé comme snapshot) ;
  **une ligne** tarifée depuis le `total_price` de la réservation (qui reflète
  déjà la tarification #284 quand disponible, sinon le montant saisi).
- **Lien bidirectionnel** :
  - _Réservation → documents_ : colonne « Documents » des deux listes de
    réservations (`ReservationsController.index` et
    `BoatReservationsController.index` → `InvoiceService.listLinksByReservationIds`,
    lookup groupé org-scopé), + flag `canCreateQuote`. Sur la liste par bateau la
    colonne est masquée quand elle n'a rien à montrer (ni document lié, ni droit
    d'en créer).
  - _Document → réservation_ : la fiche facture transforme la réservation liée en
    lien vers la page des réservations du bateau (`toInvoiceDetail` expose
    `reservationBoatId`).

`canCreateQuote` combine deux gardes, identiques sur les deux écrans :
`QuotaService.canManageInvoices` (module facturation actif) **et**
`InvoicePolicy.create` (capability `invoices.create`) — sans la seconde, le
bouton menait à un 403 (#735).

> **⚠️ Dette assumée (dépendance #275)** : l'issue #288 dépend de #275 (FK
> `client_id` sur `boat_reservations`), **non livré**. En attendant, la résolution
> du client se fait par **email snapshot** (dégradation propre). Quand #275 posera
> la FK, il suffira de basculer sur `reservation.clientId` **sans changer le
> contrat public ni les types**.

---

## 9. Sécurité, gating & isolation

- **Gating module** : `QuotaService.assertCanManageInvoices(org)` /
  `canManageInvoices(org)` (via les quotas effectifs — le tier Enterprise, ou le
  module add-on `crm_invoicing` souscrit sur le socle Pro, cf. #327). Un accès
  sans la capacité est redirigé vers **`/settings/billing`**
  (`BILLING_SETTINGS_PATH`, `shared/constants/billing.ts`) avec un flash
  `flash.quota.invoicesExceeded` qui nomme le module manquant et les deux façons
  de l'obtenir. Ne jamais rediriger vers `/` : cette route redirige sur `/en`
  (home marketing publique), dont le layout ne rend aucun toast — la redirection
  y est muette et se lit comme une déconnexion (#456).
- **ACL** : `InvoicePolicy` (Bouncer) — `create`/`update` pour tout membre de
  l'organisation, **`delete` réservé aux admins** (via le hook `before`).
- **Org-scoping / IDOR** : tout accès passe par
  `getForOrganizationOrFail(org, id)` (ou `findForOrganization` pour les
  réservations) → un id d'une autre organisation renvoie `NotFound` (redirect),
  jamais les données. `client_id` et `reservation_id` fournis au `store`/`update`
  sont **re-résolus contre l'organisation** et ignorés s'ils appartiennent à une
  autre org.

---

## 10. Routes

Toutes sous `middleware.auth()`, préfixe `/invoices` (voir `start/routes/invoices.ts`).

| Méthode & chemin                                 | Action                    | Rôle                                                                 |
| ------------------------------------------------ | ------------------------- | -------------------------------------------------------------------- |
| `GET /invoices`                                  | `index`                   | Liste filtrable/paginée                                              |
| `GET /invoices/new`                              | `create`                  | Formulaire de création                                               |
| `POST /invoices`                                 | `store`                   | Créer un devis/facture                                               |
| `POST /invoices/from-reservation/:reservationId` | `createFromReservation`   | Devis pré-rempli depuis réservation (#288)                           |
| `GET /invoices/:id`                              | `show`                    | Fiche détail                                                         |
| `GET /invoices/:id/edit`                         | `edit`                    | Formulaire d'édition                                                 |
| `GET /invoices/:id/pdf`                          | `downloadPdf`             | Télécharger le PDF (#286)                                            |
| `POST /invoices/:id/send`                        | `send`                    | Envoyer par email (#286)                                             |
| `POST /invoices/:id/convert`                     | `convert`                 | Convertir un devis en facture (#287)                                 |
| `POST /invoices/:id/pay`                         | `markPaid`                | Marquer payée (#287)                                                 |
| `PATCH /invoices/:id/payment`                    | `updatePayment`           | Corriger date + moyen de paiement (#717)                             |
| `PUT /invoices/:id`                              | `update`                  | Modifier (jamais `number`/`kind`, refusé sur une facture émise #717) |
| `DELETE /invoices/:id`                           | `destroy`                 | Supprimer (admin uniquement)                                         |
| `POST /invoices/:id/payment-link`                | `createPaymentLink`       | Poser le lien de paiement en ligne (#876)                            |
| `GET /invoices/:id/credit-note`                  | `CreditNotes.create`      | Écran d'émission d'un avoir (#877)                                   |
| `POST /invoices/:id/credit-notes`                | `CreditNotes.store`       | Émettre un avoir (#877)                                              |
| `POST /invoices/:id/reminders`                   | `InvoiceReminders.store`  | Relancer maintenant (#878, e-mail vérifié requis)                    |
| `PATCH /invoices/:id/reminders`                  | `InvoiceReminders.update` | « Ne plus relancer » `{ disabled }` (#878)                           |
| `GET /invoices/export.csv`                       | `FleetExports.invoices`   | Journal des ventes CSV, par pièce ou par ligne (#879)                |
| `GET /invoices/export/fec`                       | `FleetExports.fec`        | FEC d'un exercice `?year=` (#879)                                    |

Routes publiques du paiement en ligne (#876, sans login, throttle
`invoice_payment`) : `GET /pay/:token` et `POST /pay/:token/checkout`
(`InvoicePaymentLinksController`). Réglages : `POST|DELETE
/settings/billing/online-payments`, `GET …/refresh`, `GET …/return`. Webhook :
`POST /webhooks/stripe/connect`. Relances (#878) : `PATCH
/settings/billing/invoice-reminders` (`manageBilling`). Export comptable (#879) :
`PUT /settings/billing/accounting` (`manageBilling`).

Toutes les mutations répondent par **redirection Inertia** (pas de JSON) et le
frontend utilise `router.*` / `<Form>` (conventions Inertia du projet).

---

## 11. Internationalisation

- Namespace **`invoices`** (`resources/lang/{en,fr}/invoices.json`) : `pdf.*`,
  `status.*`, `kind.*`, `columns.*`, `filters.*`, `fields.*`, `lines.*`,
  `totals.*`, `show.*`, `actions.*`, `fromReservation.*`, `creditNote.*` (#877).
- Namespace **`flash`** (backend) : `flash.invoices.{created,updated,deleted,
notFound,sent,noClientEmail,converted,notAQuote,alreadyConverted,paid,
cannotMarkPaid,alreadyPaid,quoteFromReservation}` + avoirs (#877) `flash.invoices.{
cannotIssueCreditNote,creditNoteIssued,creditNoteAmount,creditNoteLinesRequired,
creditNoteDelete}` + `flash.quota.invoicesExceeded`.
- **Erreurs métier (#1061)** : `InvoiceNotFoundError`, `InvoiceLockedError`,
  `CannotEditPaymentError`, `CreditNoteDeleteError`, `NotAQuoteError`,
  `QuoteAlreadyConvertedError`, `CannotMarkPaidError` et `InvoiceAlreadyPaidError` étendent `DomainError`
  (`app/exceptions/domain_error.ts`). `InvoicesController` ne les rattrape
  plus : `app/exceptions/handler.ts` flashe leur `flashKey` et redirige vers
  leur `redirectTo` (la liste pour « introuvable », la fiche pour une pièce
  figée) ou en arrière. Les erreurs des avoirs et des relances restent
  rattrapées par leur controller.
- Côté réservations : `reservations.actions.createQuote`,
  `reservations.columns.documents`.
- Toutes les clés sont présentes dans **les deux locales** (`en` + `fr`).

---

## 12. Fichiers clés

| Rôle              | Fichier                                                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contrôleur        | `app/controllers/invoices_controller.ts`                                                                                                                                                                              |
| Service (métier)  | `app/services/invoice_service.ts`                                                                                                                                                                                     |
| Avoirs (#877)     | `app/services/credit_note_service.ts`, `app/controllers/credit_notes_controller.ts`                                                                                                                                   |
| Service PDF       | `app/services/invoice_pdf_service.ts`                                                                                                                                                                                 |
| Job email         | `app/jobs/send_invoice_email.ts`                                                                                                                                                                                      |
| Job retard        | `app/jobs/mark_overdue_invoices.ts`                                                                                                                                                                                   |
| Relances (#878)   | `app/services/invoice_reminder_service.ts`, `app/jobs/send_invoice_reminders.ts`, `app/jobs/send_invoice_reminder_email.ts`, `app/controllers/invoice_reminders_controller.ts`, `shared/helpers/invoice_reminders.ts` |
| Enfilement email  | `app/services/email_queue_service.ts` (`sendInvoice`)                                                                                                                                                                 |
| Cœur pur (totaux) | `shared/helpers/invoice_totals.ts`                                                                                                                                                                                    |
| Modèles           | `app/models/invoice.ts`, `invoice_line.ts`, `invoice_counter.ts`                                                                                                                                                      |
| Types partagés    | `shared/types/invoice.ts`                                                                                                                                                                                             |
| Validators        | `app/validators/invoice.ts`                                                                                                                                                                                           |
| Transformers      | `app/transformers/invoice_transformer.ts`                                                                                                                                                                             |
| Erreurs métier    | `app/exceptions/invoice_errors.ts`                                                                                                                                                                                    |
| Policy (ACL)      | `app/policies/invoice_policy.ts`                                                                                                                                                                                      |
| Routes            | `start/routes/invoices.ts`                                                                                                                                                                                            |
| Exports (#879)    | `app/controllers/fleet_exports_controller.ts`, `app/services/fleet_export_service.ts`, `app/services/fec_service.ts`, `app/services/accounting_settings_service.ts`                                                   |
| Frontend          | `inertia/pages/invoices/{index,form,show,credit_note}.vue` + `inertia/components/invoices/*`                                                                                                                          |

---

## 13. Tests

- **Unit** : `tests/unit/helpers/invoice_totals.spec.ts` (arrondis, TVA 0/20 %,
  quantités fractionnaires), `tests/unit/helpers/invoice_lifecycle.spec.ts`
  (verrouillage d'une facture émise, #717).
- **Fonctionnels** (`tests/functional/invoices/`) :
  - `invoices.spec.ts` — CRUD, numérotation contiguë par kind, org-scoping/IDOR,
    totaux persistés (`amount` falsifié ignoré), cascade des lignes, gating.
  - `invoice_pdf_email.spec.ts` — buffer `%PDF` valide, téléchargement, IDOR,
    gating, envoi → `sent` + flash, refus sans email.
  - `send_invoice_email_job.spec.ts` — exécution directe du job → email envoyé
    avec pièce jointe PDF (chemin non couvert en fonctionnel car la queue `sync`
    ne tourne pas pendant la requête HTTP).
  - `invoice_lifecycle.spec.ts` — conversion, gardes, paiement, `markOverdueInvoices`.
  - `invoice_edit_guard.spec.ts` — verrouillage d'une facture émise (#717) :
    édition refusée, totaux et statut intacts, devis et brouillons encore
    modifiables, `paid_at` aligné sur le statut.
  - `invoice_payment.spec.ts` — `PATCH /invoices/:id/payment` : correction de la
    date/du moyen, annulation du paiement, champs hors périmètre ignorés, refus
    sur devis/annulée, IDOR.
  - `invoice_from_reservation.spec.ts` — pré-remplissage, résolution client par
    email, lien bidirectionnel, gating.
  - `credit_notes.spec.ts` — avoirs (#877) : total/partiel, numérotation `AV-`,
    plafond, pièces refusées, rôles, module, PDF, remboursement, suppression
    refusée, tableau de bord net des avoirs.
- **Front (Vitest)** : `tests/inertia/invoice_show_actions.spec.ts` (boutons
  convertir/payer, bouton « Modifier » masqué sur une facture émise),
  `invoice_payment_card.spec.ts` (bloc paiement → `router.patch`),
  `fleet_reservation_list.spec.ts` (boutons convertir/payer/créer-devis + liens),
  `invoice_credit_notes.spec.ts` (bloc « Avoirs », écran d'émission, badge,
  fiche d'un avoir — #877), `invoice_reminders.spec.ts` (bloc « Relances »,
  réglages — #878).
- **Relances (#878)** : `tests/unit/helpers/invoice_reminders.spec.ts`
  (paliers), `tests/integration/jobs/send_invoice_reminders.spec.ts` (job
  quotidien : paliers, dédup, désactivation, module, clients non relançables),
  `tests/functional/invoices/invoice_reminders.spec.ts` (relance manuelle,
  interrupteur, réglages, rôles), `send_invoice_reminder_email_job.spec.ts`
  (contenu de l'e-mail, pénalités, facture réglée entre-temps).
- **Exports comptables (#879)** : `tests/unit/services/fec_service.spec.ts`
  (écritures, équilibre, numérotation, exercice, format du fichier),
  `tests/functional/exports/accounting_exports.spec.ts` (journal des ventes,
  filtres, variante par ligne, injection de formule, rôles, FEC, comptes).

---

## 14. Hors périmètre / évolutions possibles

- **#275** (FK `client_id` sur les réservations) : remplacerait la résolution du
  client par email (§8) par une FK directe. Complète le CRM (épic #108).
- Relances (#878) — non couverts : paliers configurables par organisation,
  texte différent par palier, aperçu de l'e-mail dans les réglages, copie de la
  relance à l'organisation (la notification in-app en tient lieu), calcul
  automatique des pénalités de retard (mention textuelle seulement).
- Paiement en ligne (#876) — non couverts : remboursement (`charge.refunded`) —
  il se fait dans le tableau de bord Stripe du loueur, puis se saisit comme
  remboursement de l'avoir (#877) ; commission FleetAi (`application_fee`, 0 %) ;
  paiement en ligne de l'acompte/solde d'une **réservation** et caution en
  pré-autorisation — facturer la réservation donne déjà un lien de paiement.
- Avoirs (#877) — non couverts : e-mail dédié (l'envoi réutilise le gabarit
  des factures, libellé « l'avoir ») ; proposition automatique d'un avoir à
  l'annulation d'une réservation facturée ; remboursement Stripe déclenché
  depuis FleetAi. L'export comptable (FEC, #879) inclut les avoirs.
- Exports comptables (#879) — non couverts : connecteurs comptables
  (Pennylane, QuickBooks — via l'API publique), comptes de vente par taux de
  TVA ou par prestation, lettrage automatique, conversion des devises.
- Statuts en machine à états stricte : `status` reste librement settable via
  `update` sur les devis et les brouillons, en dehors des transitions dédiées.
