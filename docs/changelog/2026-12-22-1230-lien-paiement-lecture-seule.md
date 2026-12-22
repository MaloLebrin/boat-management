# 2026-12-22 — En lecture seule, la fiche facture ne propose plus « Créer le lien de paiement »

Après résiliation du module CRM & Facturation, la fiche facture (`/invoices/:id`) passe en lecture seule (`readOnly`). #1184 y avait masqué les actions d'écriture de l'en-tête. La carte « Paiement en ligne » (`InvoiceOnlinePaymentCard.vue`, #876) ne recevait pas `readOnly` et proposait encore « Créer le lien de paiement ». Ce bouton appelle `POST /invoices/:id/payment-link`, route gardée par le module : le clic renvoyait vers `/settings/billing` sans explication.

- **Correctif.** `InvoiceOnlinePaymentCard` prend une prop `readOnly` (facultative, fausse par défaut), passée par `inertia/pages/invoices/show.vue`. En lecture seule, le bouton n'est plus rendu. Un lien déjà créé reste affiché et copiable, puisque c'est de la lecture. Sans lien, la carte est masquée.
- **Aucun changement côté serveur.** La route reste protégée par `requireModulePlan`.
- **Tests.** `tests/inertia/invoice_online_payment.spec.ts` : deux cas en lecture seule. Le premier échoue sans le correctif.
