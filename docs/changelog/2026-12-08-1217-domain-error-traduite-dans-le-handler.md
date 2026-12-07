# 2026-12-08 — Erreurs métier : `DomainError`, traduite une seule fois dans le handler (#1061)

Audit d'architecture du 2026-11-28, constat A-04 : les controllers rattrapent
eux-mêmes les erreurs métier pour flasher et rediriger. `InvoicesController`
recopiait douze fois le même `try/catch`, et un oubli dans une nouvelle action
donnait une 500 au lieu d'un message. Cette entrée pose le mécanisme commun et
migre un premier domaine, les factures. Aucun comportement visible ne change.

- **Classe de base.** `app/exceptions/domain_error.ts` : `DomainError` porte un
  `kind` (`not_found`, `conflict`, `validation`, `forbidden`, `quota`), une
  `flashKey` (`flash.*`) et un `redirectTo` facultatif. Le type `DomainErrorKind`
  et le corps JSON `DomainErrorBody` vivent dans `shared/types/domain_error.ts`.
- **Handler.** `app/exceptions/handler.ts` traduit toute `DomainError` :
  - écran Inertia : flash `error` puis redirection vers `redirectTo`, ou en
    arrière quand l'erreur n'en déclare pas ;
  - `/api/**` : JSON `{ error: kind, message }` au statut 404 (`not_found`),
    409 (`conflict`), 422 (`validation`), 403 (`forbidden`) ou 402 (`quota`) ;
  - `report()` ne journalise plus ces erreurs comme des erreurs serveur.
- **Factures.** Les sept erreurs que lève `InvoicesController` étendent
  `DomainError` : `InvoiceNotFoundError` (retour à `/invoices`),
  `InvoiceLockedError`, `CannotEditPaymentError` et `CreditNoteDeleteError`
  (retour à la fiche, d'où l'identifiant passé au constructeur),
  `NotAQuoteError`, `QuoteAlreadyConvertedError` et `CannotMarkPaidError`
  (retour en arrière). Le controller perd ses douze `catch` et 134 lignes.
- **Hors périmètre.** Les erreurs des avoirs et des relances
  (`CreditNotesController`, `InvoiceRemindersController`) étendent encore
  `Error` et restent rattrapées par leur controller, qui rattrape aussi
  `InvoiceNotFoundError` avant le handler. Chaque domaine suivant aura sa PR.
- **Cliquet.** `tests/unit/hygiene/controller_catch_ratchet.spec.ts` compte les
  `catch` de `app/controllers` (283 → 271) et refuse toute hausse ; un
  controller migré n'en reprend aucun.
- **Tests.** `tests/unit/exceptions/domain_error.spec.ts` (handler côté Inertia
  et côté `/api`, les cinq statuts, absence de journalisation, clés de flash
  dans les deux locales) et
  `tests/functional/invoices/invoice_domain_errors.spec.ts` (chaque action du
  controller avec la facture d'une autre organisation). Les tests fonctionnels
  existants des factures passent sans modification.
- **Convention.** Section « Erreurs métier » ajoutée à `CLAUDE.md`.
