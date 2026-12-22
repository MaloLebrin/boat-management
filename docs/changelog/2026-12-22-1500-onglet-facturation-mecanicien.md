# 2026-12-22 — Réglages : l'onglet Facturation s'affiche au mécanicien (#1220)

Le rôle `mechanic` ouvrait `/settings/billing` côté serveur (`accessOrganizationSettings`, #1188), en lecture avec les CTA masqués (#843), mais `SettingsShell` ne lui montrait pas l'onglet « Facturation » : la page n'était joignable qu'en tapant l'URL.

- **Cause.** L'onglet est conditionné à `subscription.view`, que `MECHANIC_CAPABILITIES` ne contenait pas (maintenance seule). Front et back ne suivaient pas la même règle.
- **Correctif.** `subscription.view` est ajouté à `MECHANIC_CAPABILITIES` (`shared/types/permissions.ts`). L'onglet s'affiche donc au mécanicien, comme la page côté serveur. Le copilote lui ouvre aussi l'outil en lecture `get_organization_status` (plan, quotas, consommation — les mêmes données que la page).
- **Pas d'écriture.** `subscription.manage` reste à l'admin : checkout, portail Stripe, modules, add-on, paiement en ligne, relances et réglages comptables restent refusés (`manageBilling`) et leurs boutons masqués.
- **Tests.** `tests/functional/settings/mechanic_billing_access.spec.ts` (page rendue, `subscription.view` sans `subscription.manage`, formulaires en lecture seule), `tests/functional/assistant/assistant_tools.spec.ts` et `assistant_chat.spec.ts`, `tests/unit/permissions_taxonomy.spec.ts`, `tests/unit/policies/subscription_policy.spec.ts`, `tests/inertia/settings_shell.spec.ts` (onglet présent pour le mechanic, absent pour le boat_owner).
