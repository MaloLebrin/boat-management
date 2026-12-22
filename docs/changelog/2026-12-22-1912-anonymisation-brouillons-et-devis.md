# 2026-12-22 — Client anonymisé : nom retiré des brouillons et des devis (#1235)

L'anonymisation RGPD remplaçait le nom sur la fiche et les réservations, mais les pièces de facturation gardaient toutes le vrai nom.

- **Cause.** `ClientService.anonymize` ne touchait pas à `invoices.client_name`, recopié à la création de chaque pièce.
- **Correctif.** Dans la même transaction, le nom de remplacement est écrit sur les factures en brouillon et les devis jamais convertis en facture, quel que soit leur statut.
- **Ce qui garde le nom.** Factures émises et avoirs (pièces comptables figées, #717) et devis convertis (preuve de l'acceptation).
- **Limites.** Les notes et les lignes, en texte libre, ne sont pas modifiées. Les clients anonymisés avant ce correctif ne sont pas repris : leurs brouillons et devis gardent le nom.
- **Tests.** `tests/functional/clients/client_anonymize_invoices.spec.ts` : chaque nature et statut de pièce, et les pièces d'un autre client.
