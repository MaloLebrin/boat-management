# 2026-12-22 — Devise de l'onglet carburant et des factures du portail propriétaire (#1227)

- **Onglet carburant d'un bateau** : le coût total et le prix au litre s'affichent dans la devise de travail de l'organisation, au format de la langue de l'app. Ils étaient suivis d'un « € » écrit en dur. Le prix au litre garde quatre décimales (nouvelle clé `fuel_logs.perLiter`).
- **Onglet factures du portail propriétaire** : chaque total s'affiche dans la devise de sa facture.
