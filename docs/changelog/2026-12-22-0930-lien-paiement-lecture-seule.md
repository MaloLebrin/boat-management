# 2026-12-22 — Facture en lecture seule : plus de « Créer le lien de paiement » (#1210)

Quand le module CRM & Facturation est résilié, la fiche facture (`inertia/pages/invoices/show.vue`) est servie en lecture seule (`readOnly: true`). Elle ne transmettait pas ce drapeau à `InvoiceOnlinePaymentCard` : sur une facture réglable en ligne sans lien, le bouton « Créer le lien de paiement » restait affiché. Son clic (`POST /invoices/:id/payment-link`) tombait sur `requireModulePlan({ feature: 'invoices' })` et renvoyait vers `/settings/billing` sans explication.

- **Correctif — `inertia/components/invoices/InvoiceOnlinePaymentCard.vue`.** Nouvelle prop facultative `readOnly`. En lecture seule, on ne propose plus de créer un lien. Un lien déjà créé reste affiché et copiable : c'est une lecture, et le client peut toujours payer par `/pay/:token`. Sans lien, la carte disparaît, puisque son seul texte invitait à le créer. Sans la prop, le comportement est inchangé.
- **Correctif — fiche.** `show.vue` passe `:read-only="readOnly ?? false"` à la carte, comme aux blocs « Avoirs » et « Relances ».
- **Tests.** `tests/inertia/invoice_online_payment_read_only.spec.ts` (23 tests) :
  - en lecture seule, pour une facture envoyée ou en retard, avec ou sans encaissement en ligne : un lien existant reste visible et se copie, sans bouton de création ni appel au serveur ; sans lien, la carte disparaît ;
  - une facture non réglable en ligne (brouillon, payée, annulée, avoirée, devis, avoir) n'affiche rien, même avec un lien ;
  - passer en lecture seule pendant l'affichage retire le bouton ;
  - chaque cas a son pendant avec le module actif (`readOnly` à `false` ou absent) : le bouton est proposé et poste vers `/invoices/42/payment-link` ;
  - la fiche transmet bien `readOnly` à la carte (carte rendue pour de vrai dans la page).
  - Sans la garde de la carte, 4 tests échouent ; sans la transmission par la fiche, 1 test échoue.
