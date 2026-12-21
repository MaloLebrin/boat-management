# 2026-12-21 — Le formulaire d'une facture ne l'envoie plus et ne l'encaisse plus (#1182)

Le sélecteur de statut du formulaire de facture et de devis proposait les cinq statuts, et les validateurs les acceptaient tous. Ce sélecteur permettait donc d'émettre ou d'encaisser une facture sans passer par « Envoyer par email » ou « Marquer comme payée ». Une facture créée en « Payée » n'avait pas de date de paiement, ce qui cassait l'invariant `paid_at is not null ⇔ status = 'paid'` (revenus du mois, relances, rapports). Un brouillon passé en « Envoyée » ou « Payée » à l'édition ne déclenchait ni e-mail, ni notification, ni ligne d'audit.

- **Correctif.** Le formulaire ne pose plus que `draft` ou `cancelled`. La liste `INVOICE_FORM_STATUSES` (`shared/helpers/invoice_lifecycle.ts`, type `InvoiceFormStatus` dans `shared/types/invoice.ts`) sert à la fois au sélecteur, à `createInvoiceValidator` et à `updateInvoiceValidator`. `POST /invoices` et `PUT /invoices/:id` refusent `sent`, `paid` et `overdue` avec une erreur de champ sur `status`, sans rien écrire. Seul le passage de brouillon à envoyée ou payée change de chemin : `POST /invoices/:id/send` (`markSent`) ou `POST /invoices/:id/pay` (`markAsPaid`). Ces routes posent `paidAt`, dispatchent `InvoiceSent` / `InvoicePaid` et journalisent. `overdue` reste réservé au job quotidien.
- **Service.** Le payload de `InvoiceService.create()` / `update()` est typé `InvoiceFormStatus` : aucun appelant interne ne peut plus créer une pièce `paid` sans `paidAt`. Sans `status`, `update()` garde le statut courant.
- **Devis déjà envoyé.** Un devis reste éditable quel que soit son statut. S'il est déjà `sent`, son statut s'affiche dans le sélecteur mais n'est pas soumis tant qu'on ne le change pas : le devis reste envoyé, et l'édition ne déclenche aucun nouvel envoi.
- **Audit.** Nouvelle action `invoice.update` (catégorie `invoice`, libellé « Facture ou devis modifié » / « Invoice or quote updated »). Elle est écrite à chaque édition, au nom de l'auteur, avec `{ previousStatus, status }` dans `metadata` quand le statut change. Le contrôleur passe aussi l'auteur à `create()`, et `invoice.create` n'est plus anonyme.
- **UI.** Sous le sélecteur, une aide (`invoices.form.statusHint`, en/fr) renvoie vers les boutons de la fiche.
- **Hors périmètre.** L'idempotence de `markAsPaid` relève de #1183.
- **Tests.**
  - Nouveau `tests/functional/invoices/invoice_form_status.spec.ts` couvre :
    - la création refusée en `sent`/`paid`/`overdue`, sans écriture, sans événement et sans audit ;
    - la création en brouillon sans `paidAt`, avec un `invoice.create` au nom de l'auteur ;
    - l'édition refusée vers `sent`/`paid`/`overdue` ;
    - `invoice.update` journalisé, avec la transition quand on annule ;
    - un devis envoyé qui reste envoyé, sans `InvoiceSent` ;
    - « Marquer comme payée », qui dispatche `InvoicePaid` et journalise.
  - Dans `invoice_edit_guard.spec.ts`, le cas « brouillon passé en payée par le formulaire » attend désormais un refus.
