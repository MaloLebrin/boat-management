# 2026-12-22 — Libellés de champs et de rapports dans la devise de l'organisation (#1239)

Suite de #1191 et #1227 : les montants suivaient déjà la devise de l'organisation, mais les libellés autour annonçaient encore l'euro. Une organisation en francs suisses saisissait un prix sous « Montant (EUR) ».

- **Correctif.** Les libellés concernés portent un paramètre `{currency}`, dans les deux langues. Il reçoit le code de la devise de travail (`useNumberFormat().organizationCurrency`) : « Montant (CHF) », « CHF / h moteur ». Une organisation en euros lit donc « EUR » là où certains libellés affichaient « € ».
- **Écrans.** Avitaillement (fiche bateau et sortie en cours), coûts prévu et réel d'une tâche de maintenance (`aria-label` compris), budget (séjours au port, dépenses libres), prix d'achat des équipements, voiles, équipements de sécurité et pièces moteur, tarifs des places de port, escales et contrats de la capitainerie, tableau des rapports.
- **Devise vérifiée.** Aucun de ces montants n'a de devise propre. Les factures nées d'une escale ou d'un contrat sont créées dans la devise de l'organisation.
- **Tests.** `tests/inertia/organization_currency_labels.spec.ts` monte les 18 composants avec les vraies traductions, en français et en anglais, pour une organisation en CHF. Il refuse aussi tout nouvel euro en dur dans ces six fichiers de langue.
