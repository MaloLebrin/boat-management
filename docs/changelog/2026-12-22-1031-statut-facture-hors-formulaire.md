# 2026-12-22 — Le formulaire d'une facture ne l'envoie plus et ne l'encaisse plus (#1182)

Le sélecteur de statut du formulaire de facture et de devis proposait les cinq statuts, et les validateurs les acceptaient tous. Ce sélecteur permettait donc d'émettre ou d'encaisser une facture sans passer par « Envoyer par email » ou « Marquer comme payée ». Une facture créée en « Payée » n'avait pas de date de paiement, ce qui cassait l'invariant `paid_at is not null ⇔ status = 'paid'` (revenus du mois, relances, rapports). Un brouillon passé en « Envoyée » ou « Payée » à l'édition ne déclenchait ni e-mail, ni notification, ni ligne d'audit.

- **Correctif.** Le formulaire ne pose plus que `draft` ou `cancelled`. La liste `INVOICE_FORM_STATUSES` (`shared/helpers/invoice_lifecycle.ts`, type `InvoiceFormStatus` dans `shared/types/invoice.ts`) sert à la fois au sélecteur, à `createInvoiceValidator` et à `updateInvoiceValidator`. `POST /invoices` et `PUT /invoices/:id` refusent `sent`, `paid` et `overdue` avec une erreur de champ sur `status`, sans rien écrire. Seul le passage de brouillon à envoyée ou payée change de chemin : chaque transition a sa route, qui pose `paidAt`, dispatche son événement et journalise. `overdue` reste réservé au job quotidien.
- **Nouvelle route `POST /invoices/:id/mark-sent`** (`invoices.markSent`, bouton « Marquer comme envoyée » sur la fiche d'un brouillon). Avant ce correctif, le sélecteur était le seul moyen d'émettre une pièce sans l'envoyer par e-mail : facture remise en main propre, client sans adresse e-mail. `InvoiceService.markSentManually()` refuse tout ce qui n'est pas un brouillon, ainsi que les avoirs (`CannotMarkSentError`, flash `flash.invoices.cannotMarkSent`). Il appelle ensuite `markSent()` : `InvoiceSent` pour une facture, audit `invoice.send` avec `metadata.manual = true`. Le contrôleur pose le lien de paiement en ligne comme à l'envoi par e-mail. Aucun e-mail n'est envoyé, donc la route ne demande pas d'adresse vérifiée.
- **Service.** Le payload de `InvoiceService.create()` / `update()` est typé `InvoiceFormStatus` : aucun appelant interne ne peut plus créer une pièce `paid` sans `paidAt`. Sans `status`, `update()` garde le statut courant.
- **Devis déjà envoyé.** Un devis reste éditable quel que soit son statut. S'il est déjà `sent`, son statut s'affiche dans le sélecteur mais n'est pas soumis tant qu'on ne le change pas : le devis reste envoyé, et l'édition ne déclenche aucun nouvel envoi.
- **Audit.** Nouvelle action `invoice.update` (catégorie `invoice`, libellé « Facture ou devis modifié » / « Invoice or quote updated »). Elle est écrite au nom de l'auteur, seulement si l'édition change réellement le document : une empreinte (client, réservation, statut, dates, TVA, devise, notes, lignes) est comparée avant et après. `metadata` porte `{ previousStatus, status }` quand le statut change. Le contrôleur passe aussi l'auteur à `create()`, et `invoice.create` n'est plus anonyme.
- **UI.** Sous le sélecteur, une aide (`invoices.form.statusHint`, en/fr) renvoie vers les boutons de la fiche. Ces boutons passent désormais tous par un seul `postAction()` dans `invoices/show.vue`.
- **Copilote.** Nouvelle entrée `invoice-status-form` dans `product_knowledge.ts`.
- **Hors périmètre.** L'idempotence de `markAsPaid` relève de #1183.
- **Tests.**
  - `tests/functional/invoices/invoice_form_status.spec.ts` (18 tests) couvre :
    - la création et l'édition refusées en `sent`/`paid`/`overdue`, sans écriture, sans événement et sans audit ;
    - la création en brouillon sans `paidAt` ;
    - `invoice.create` et `invoice.update` au nom de l'auteur, avec la transition quand on annule ;
    - un enregistrement sans changement, qui n'écrit aucun audit ;
    - un devis envoyé qui reste envoyé ;
    - « Marquer comme envoyée » : `InvoiceSent`, audit manuel, aucun e-mail ; devis sans `InvoiceSent` ; refus sur une pièce envoyée ou payée et sur la pièce d'une autre organisation.
  - Vitest :
    - `tests/inertia/invoice_form_status.spec.ts` : options du sélecteur ; statut hors liste affiché mais non soumis ; retour en brouillon soumis.
    - `tests/inertia/invoice_show_actions.spec.ts` : bouton « Marquer comme envoyée » visible sur un brouillon et masqué ailleurs.
  - Dans `invoice_edit_guard.spec.ts`, le cas « brouillon passé en payée par le formulaire » attend désormais un refus.
