# Système de quotas par plan

## Plans et limites

Source de vérité : `shared/types/plan.ts` — `PLAN_LIMITS`.

| Feature          | Starter | Pro       | Enterprise |
| ---------------- | ------- | --------- | ---------- |
| Bateaux max      | 2       | 8         | ∞          |
| Membres max      | 1       | 5         | ∞          |
| Stockage         | 1 Go    | 20 Go     | ∞          |
| IA / Copilote    | ✗       | ✓         | ✓          |
| Tokens IA / mois | ✗       | 1 000 000 | ∞          |
| Export           | ✗       | ✓         | ✓          |
| Ports (marina)   | ✗       | ✓         | ✓          |

`null` = illimité. Le plan vit sur la table `organizations` (colonne `plan` enum `starter|pro|enterprise`, défaut `starter`). Il n'est **pas** saisi à la main : il est écrit par la synchronisation Stripe (`SubscriptionService.syncFromCheckoutSession` / `syncFromSubscriptionEvent`, déclenchées par `POST /webhooks/stripe`), et retombe sur `starter` à l'annulation. Voir [`docs/billing-and-quotas.md`](billing-and-quotas.md).

### Add-ons quantitatifs (épic #333)

En plus du plan, une organisation **Pro** peut souscrire des **add-ons quantitatifs** qui relèvent un quota numérique. Aujourd'hui : `extra_boats` (bateaux supplémentaires, **4 €/bateau/mois**), qui ajoute `quantity` au `maxBoats` du plan. Contrairement aux modules booléens (`charter`, `crm_invoicing`), un add-on porte une **quantité** et agit sur les nombres.

- Source de vérité : `PLAN_ADDONS`, `ADDON_PRICES`, `ADDON_QUOTA_INCREMENTS` (`shared/types/plan.ts`).
- Stockage : table `organization_modules` (colonne `quantity`, ligne `module = 'extra_boats'`).
- Quotas effectifs : `resolveEffectiveQuotas(tier, modules, addons)` additionne `perUnit × quantity` (jamais sur un quota illimité `null`). `QuotaService.canAddBoat` / `assertCanAddBoat` lisent ces quotas effectifs, pas `PLAN_LIMITS` brut.
- Gestion : `POST /settings/billing/addon` (`quantity` 0–100 ; `0` retire l'add-on).

## Tarifs

Source de vérité : `PLAN_PRICES`, `MODULE_PRICES` et `ADDON_PRICES` (`shared/types/plan.ts`) — jamais un montant recopié dans une chaîne de traduction ou dans un composant.

| Plan       | Mensuel     | Annuel (−20 %)         |
| ---------- | ----------- | ---------------------- |
| Starter    | Gratuit     | Gratuit                |
| Pro        | 20 € / mois | 16 € / mois (192 €/an) |
| Enterprise | 99 € / mois | 79 € / mois (950 €/an) |

`annualTotal` est le montant **réellement facturé** par Stripe pour douze mois ; `annualMonthly` en est le mensuel-équivalent affiché, arrondi à l'euro. Entreprise est le seul palier où l'arrondi se voit (950 / 12 = 79,17 € affichés « 79 € »).

**`node ace pricing:check`** confronte ces trois barèmes au catalogue Stripe (montant, devise, intervalle, prix archivé) et sort en code 1 au premier écart. C'est le seul point où le prix affiché et le prix facturé se regardent : à lancer avant tout changement de tarif. Les prix restent en dur côté code — la page tarifs est publique et rendue en SSR sans clé Stripe (toutes les variables `STRIPE_*` sont optionnelles), et les composants Vue importent le barème de façon synchrone.

- Facturation par organisation, pas par utilisateur ni par bateau.
- Réduction annuelle d'au moins 20 % appliquée automatiquement (badge `billing_annual_badge: "−20 %"`). L'écart joue toujours en faveur du client : Entreprise remise de 20,2 %, `extra_boats` de 25 %. L'invariant est figé par `tests/unit/plan_prices.spec.ts`.
- Aucun frais caché.
- Le plan Starter est un plan solo (1 membre = l'owner uniquement). Les plans Pro et Enterprise permettent d'inviter plusieurs membres.
- L'**import CSV / Excel** (`/settings/import`) est réservé aux **admins** (capability `import.run`) et suit **un palier par type** (`CSV_IMPORT_PLAN_FLAGS`, `shared/types/csv.ts`) : l'historique d'entretien (`maintenance`) demande le plan Entreprise (#715, `PLAN_LIMITS[...].canImport`) ; les dépenses du budget (`expenses`) s'importent dès le plan **Pro** (`PLAN_LIMITS[...].canImportExpenses`) — charger un relevé de dépenses relève du suivi courant, pas d'une migration. Capacités de tier pur, jamais les quotas effectifs : aucun module ni add-on ne les accorde. `QuotaService.importableTypes(org)` liste les types ouverts, `canImport(org, type?)` / `assertCanImport(org, type?)` répondent pour un type ou pour « au moins un ». Les trois routes qui agissent (`preview`, `confirm`, `cancel`) vérifient d'abord qu'au moins un type est ouvert, avant la capability ; `preview` et `confirm` re-vérifient ensuite le palier du type demandé (celui du fichier, ou celui de l'import en attente — une prévisualisation préparée avant une rétrogradation ne passe pas). Refus : flash `flash.quota.importExceeded` (aucun import, ou historique refusé) ou `flash.quota.importExpensesExceeded` (dépenses en Starter), avec l'upsell vers `/settings/billing`. L'écran lui-même reste ouvert à qui n'a que les **exports** — `canExport`, ouvert dès Pro et à tous les rôles, sur la même page — et reçoit `canImport` (au moins un type, avec le rôle) et `importTypes` (les types ouverts) qui décident de sa section d'import et du sélecteur de type ; il ne redirige que si ni import ni export n'est accordé.
- Le **reporting financier de flotte** (`/reports`, #887) est ouvert dès le plan **Pro** (`PLAN_LIMITS[...].canViewReports`, capacité de tier pure, `QuotaService.canViewReports`) et réservé aux admins (`reports.view`). En Starter, la page s'affiche figée, sans aucune donnée envoyée, avec l'invitation à passer Pro (`UpgradePlanModal`, `feature: 'reports'`). Les revenus de location, l'occupation et la marge n'y apparaissent qu'avec le module Location ; la colonne « Encaissé » qu'avec le module Facturation ; l'export CSV suit `canExport`. Ligne du tableau comparatif de la page tarifs : `table_g5_r7`.
- Les **instruments de bord via Signal K** (#988) sont ouverts dès le plan **Pro** (`PLAN_LIMITS[...].canConnectInstruments`, capacité de tier pure, `QuotaService.canConnectInstruments`). Le groupe de routes `instruments` passe par `requireModulePlan({ feature: 'instruments' })` : redirection vers `/settings/billing` avec `flash.quota.instrumentsExceeded`. Ligne du tableau comparatif : `table_g2_r9`. Détail : [`docs/domain/instruments.md`](domain/instruments.md).
- L'**API publique v1** (#873) est réservée au plan **Entreprise** (`PLAN_LIMITS[...].canUseApi`, capacité de tier pure, `QuotaService.canUseApi`). `/settings/api` redirige un plan inférieur vers `/settings/billing` ; une création ou révocation lève `QuotaExceededError('api')` (`flash.quota.apiExceeded`) ; sous `/api/v1`, le middleware `apiToken` répond `403 plan_not_allowed`. Détail : [`docs/domain/public-api.md`](domain/public-api.md).
- La **cartographie de port** (ports, pontons, mouillages, places) est réservée au plan Entreprise — fermée à Starter (#604) et à Pro — et, quel que soit le plan, aux organisations dont le profil déclaré à l'inscription est « particulier » (`organizations.type === 'private'`) — un profil non renseigné (`null`) ne restreint rien. Cette seconde garde est une restriction de **profil** et non de tier : aucun changement d'abonnement ne l'ouvre, `RequirePortsPlanMiddleware` renvoie donc vers `/dashboard` avec `flash.ports.unavailableForPrivateProfile` au lieu de l'upsell vers la facturation, et les données déjà saisies restent en base (elles réapparaissent si le profil change). La règle vit dans `applyOrganizationProfileOverrides` / `canManagePortsFor` (`shared/helpers/plan.ts`), appliquée en dernier par `resolveEffectiveQuotas`. Pour le reste : un ou deux bateaux personnels n'ont pas de marina à modéliser. Aucun module ni add-on ne l'accorde — c'est une capacité de tier pure (`PLAN_LIMITS[...].canManagePorts`, jamais les quotas effectifs). Le groupe de routes `/ports/*` est gardé par `RequirePortsPlanMiddleware` (redirection vers `/settings/billing` + flash `flash.quota.portsExceeded`), et `PortService.listForUser` / `listWithSpotsForOrg` / `listNamesForOrg` renvoient vide, ce qui escamote le sélecteur de place du formulaire bateau, les ports du carnet de bord et du budget, et la carte ports du dashboard.

---

## Architecture

```
shared/types/plan.ts                    — PlanTier, PlanQuotas, QuotaUsage, PLAN_LIMITS, getUpgradeTier()
shared/helpers/plan.ts                  — resolveEffectiveQuotas, applyOrganizationProfileOverrides, canManagePortsFor
app/exceptions/quota_errors.ts          — QuotaExceededError
app/exceptions/port_errors.ts           — PortsUnavailableForPrivateProfileError
app/services/quota_service.ts           — méthodes can*/assert*/storage
app/middleware/require_ports_plan_middleware.ts — garde de plan et de profil du groupe /ports/* (#604)
app/services/media_service.ts           — upload/deleteById avec tracking quota
app/services/ai_token_quota_service.ts  — getUsage/reserveTokens/recordUsage/purgeBefore
app/jobs/reset_ai_token_usage.ts        — purge mensuelle au-delà de 12 mois (cron 1er du mois 01h00)
```

Voir [`docs/domain/ai-token-quota.md`](domain/ai-token-quota.md) pour la doc détaillée du quota tokens IA.

### `QuotaExceededError`

```ts
new QuotaExceededError(feature: QuotaFeature, limit: number | null, current: number, upgradeTo: PlanTier | null)
// QuotaFeature = 'boats' | 'members' | 'ai' | 'export' | 'storage'
```

### `QuotaService`

| Méthode                         | Signature          | Comportement                                                                                                                                                                                                                                                                     |
| ------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `canAddBoat(org)`               | `Promise<boolean>` | Retourne `false` si quota atteint, sans throw. Pour l'UI.                                                                                                                                                                                                                        |
| `canAddMember(org)`             | `Promise<boolean>` | Retourne `false` si quota atteint, sans throw. Pour l'UI.                                                                                                                                                                                                                        |
| `assertCanAddBoat(org)`         | `Promise<void>`    | Throw `QuotaExceededError` si `COUNT(boats) >= maxBoats` **effectif** (quota du plan + add-on `extra_boats`).                                                                                                                                                                    |
| `assertCanAddMember(org)`       | `Promise<void>`    | Throw si `COUNT(organization_memberships) >= maxMembers`.                                                                                                                                                                                                                        |
| `assertCanUseAI(org)`           | `void` (synchrone) | Throw si `!canUseAI`.                                                                                                                                                                                                                                                            |
| `assertCanExport(org)`          | `void` (synchrone) | Throw si `!canExport`.                                                                                                                                                                                                                                                           |
| `storageLimitBytes(org)`        | `number \| null`   | Retourne la limite en octets selon le plan, `null` si illimité.                                                                                                                                                                                                                  |
| `assertCanUpload(org, bytes)`   | `void` (synchrone) | Throw `QuotaExceededError` si `storageUsedBytes + bytes > limit`.                                                                                                                                                                                                                |
| `updateStorageUsed(org, delta)` | `Promise<void>`    | Incrémente ou décrémente `storage_used_bytes` atomiquement en BDD. Déclenche une notification email si le seuil 80 % ou 100 % est franchi (déduplication : 1 email par seuil par mois via `correlationSuffix`). Le décrément est plafonné à 0 pour éviter les valeurs négatives. |

---

## Composant `UpgradePlanModal`

**`inertia/components/base/UpgradePlanModal.vue`**

Modale réutilisable affichée quand un quota est atteint côté frontend, avant tout appel réseau. Elle :

- lit `currentPlan` via `useSharedProps()` (typé `PlanTier`, #1062)
- déduit le plan cible via `getUpgradeTier()` (`shared/types/plan.ts`)
- affiche le prix mensuel/annuel avec toggle (−20 %)
- déclenche un checkout Stripe via `useForm().transform(...).post('/settings/billing/checkout')`
- si `currentPlan === 'enterprise'` → message "Contactez-nous", pas de bouton checkout

```vue
<UpgradePlanModal v-model:open="showUpgradeModal" feature="boats | members | ai | export" />
```

---

## Guards par feature

### Ajout de bateau — 3 niveaux (defense in depth)

```
[1] UpgradePlanModal au clic            →  handleNewBoat() dans inertia/pages/boats/index.vue
[2] Redirect dans GET /boats/new        →  BoatsController.create()
[3] assertCanAddBoat() dans POST /boats →  BoatsController.store()
```

**[1] — Frontend `inertia/pages/boats/index.vue`**

Le controller `index()` passe `canAddBoat: boolean` (via `quotaService.canAddBoat()`). Le bouton "Nouveau bateau" reste toujours visible et cliquable.

- Clic → `handleNewBoat()` : si `canAddBoat === false`, ouvre `UpgradePlanModal` (feature `boats`) ; sinon navigue vers `/boats/new`.

**[2] — `BoatsController.create()` (GET /boats/new)**

```ts
if (!(await this.quotaService.canAddBoat(user.organization))) {
  session.flash('error', i18n.t('flash.quota.boatsExceeded'))
  return response.redirect('/boats')
}
```

Bloque l'accès direct par URL au formulaire de création.

**[3] — `BoatsController.store()` (POST /boats)**

```ts
try {
  await this.quotaService.assertCanAddBoat(user.organization)
} catch (error) {
  if (error instanceof QuotaExceededError) {
    session.flash('error', i18n.t(`flash.quota.${error.feature}Exceeded`))
    return response.redirect().back()
  }
  throw error
}
```

Guard final avant écriture en base.

---

### Ajout de membre — 2 niveaux

```
[1] UpgradePlanModal au clic                          →  handleInvite() dans SettingsMembersTab.vue
[2] assertCanAddMember() dans POST /organization/invitations →  OrganizationInvitationsController.store()
```

**[1] — Frontend `inertia/components/settings/tabs/SettingsMembersTab.vue`**

Le controller `members()` passe `canAddMember: boolean` (via `quotaService.canAddMember()`). Le bouton "Inviter" reste toujours visible.

- Clic → `handleInvite()` : si `canAddMember === false`, ouvre `UpgradePlanModal` (feature `members`) ; sinon affiche le formulaire d'invitation.

**[2] — `OrganizationInvitationsController.store()` (POST /organization/invitations)**

```ts
await this.quotaService.assertCanAddMember(user.organization)
```

Appelé après `bouncer.authorize('manageMembers')` et validation VineJS, avant `invitationService.create()`.
Flash : `flash.quota.membersExceeded`.

---

### Accès IA — 2 niveaux

```
[1] UpgradePlanModal au clic              →  dashboard.vue + BoatShowTabOverview.vue
[2] assertCanUseAI() dans POST /ai/*      →  AiController (tous les endpoints)
```

**[1] — Frontend**

`canUseAI` est calculé localement depuis `currentPlan` (shared prop, pas de prop controller dédiée) :

```ts
const canUseAI = computed(() => PLAN_LIMITS[page.props.currentPlan ?? 'starter'].canUseAI)
```

- `inertia/pages/dashboard.vue` → `analyzeFleet()` : si `!canUseAI`, ouvre `UpgradePlanModal` (feature `ai`).
- `inertia/components/boats/show/tabs/BoatShowTabOverview.vue` → `refreshSuggestions()` : idem.

Les boutons restent toujours visibles et cliquables.

**[2] — `AiController.chat()`, `fleetAnalysis()`, `boatSuggestions()` (POST /ai/chat, /ai/fleet-analysis, /ai/boats/:id/suggestions)**

```ts
this.quotaService.assertCanUseAI(user.organization) // synchrone
```

En entrée de chaque méthode, avant toute opération IA. `fleetAnalysis()`, `boatSuggestions()` et `engineSuggestions()` vérifient d'abord `BoatPolicy.view`, et `engineDiagnosis()` `MaintenancePolicy.view` : un rôle refusé reçoit « accès refusé », pas « quota » (#1195).
Flash : `flash.quota.aiExceeded`.

---

### Export — 0 niveau (feature non implémentée)

`assertCanExport()` est disponible dans `QuotaService`. Tout futur controller d'export doit l'appeler en entrée.

---

## Shared prop `currentPlan`

Exposé à toutes les pages via `InertiaMiddleware.share()` :

```ts
// app/middleware/inertia_middleware.ts
currentPlan: ctx.inertia.always(currentPlan) // PlanTier | null
```

Absent (`undefined`) si l'utilisateur n'appartient à aucune organisation. Utilisable dans n'importe quel composant via `useSharedProps().value.currentPlan`, typé `PlanTier | undefined` — sans cast (#1062).

---

## Comportement au changement de plan

### Upgrade

Aucun impact. Les limites augmentent, tous les guards passent.

### Downgrade (ex: Pro → Starter)

Les données existantes ne sont **pas** touchées. Le changement de plan (via webhook Stripe dans `SubscriptionService.updateOrgPlan`) :

1. Met à jour `org.plan` en BDD
2. Émet l'event `OrganizationPlanDowngraded`
3. Le listener `OnOrganizationPlanDowngraded` envoie un **email de notification** aux admins (bilingue FR/EN, déduplication 1 email par mois)

**Guards post-downgrade** :

| Feature                              | Comportement immédiat                                                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Stockage (`usedBytes > newLimit`)    | `assertCanUpload` throw `QuotaExceededError(alreadyOverLimit: true)` → flash `quota.storageOverflow` → banner rouge sur la page billing |
| Stockage (nouvel upload dépasserait) | Flash `quota.storageExceeded`                                                                                                           |
| Bateaux (COUNT > newLimit)           | `assertCanAddBoat` bloque tout ajout. Bateaux existants conservés.                                                                      |
| Membres (COUNT > newLimit)           | `assertCanAddMember` bloque toute invitation. Membres existants conservés.                                                              |

**Aucune purge automatique** des données. Aucune période de grâce : le guard s'applique à l'action suivante.

**Catch global** : `app/exceptions/handler.ts` attrape `QuotaExceededError` non géré (cas des routes upload `boat_media_controller`) et applique le bon message flash.

---

## Stockage — Guard et tracking

### Guard upload

`MediaService.upload(user, file, payload, org?)` appelle `quotaService.assertCanUpload(org, file.size)` avant tout envoi Cloudinary. `org` est optionnel — si absent, le quota n'est pas vérifié (cas avatar utilisateur). Passer `org` explicitement pour tout document rattaché à une organisation.

### Tracking après upload / suppression

`MediaService` appelle `quotaService.updateStorageUsed(org, +bytes)` après un upload réussi et `updateStorageUsed(org, -bytes)` après une suppression. Le delta est le `bytes` retourné par Cloudinary.

### Compteur en base

Colonne `storage_used_bytes` (bigint, défaut 0) sur `organizations`. Mis à jour via `increment` / `decrement` atomique. Le décrément est plafonné à la valeur courante (jamais négatif).

### Notification seuil

Un email est envoyé aux admins de l'organisation quand l'upload fait franchir 80 % ou 100 % du quota. Déduplication : une seule notification par seuil par mois (`correlationSuffix: "<orgId>:<percent>:<yyyy-MM>"`).

---

## Page billing (`GET /settings/billing`)

Rendue par `SettingsController.billing()`. Props passées :

```ts
{
  plan: PlanTier,
  quotaUsage: QuotaUsage
  // {
  //   boats:    { used, limit },
  //   members:  { used, limit },
  //   storage:  { usedBytes, limitBytes },
  //   aiTokens: { used, limit },   ← null = illimité (Enterprise)
  //   canUseAI, canExport
  // }
}
```

Les `used` / `usedBytes` sont calculés en temps réel (2 COUNT SQL + lecture de `storageUsedBytes` + `AiTokenQuotaService.getUsage()`).  
`limit: null` / `limitBytes: null` = illimité → afficher "∞" côté frontend.

Le composant `SettingsBillingUsageGauge` affiche les octets avec les unités localisées (`KB/MB/GB` en anglais, `Ko/Mo/Go` en français) via les clés i18n `settings.billing.usage.kb/mb/gb`.

---

## Ajouter un nouveau quota

1. Ajouter la feature dans `QuotaFeature` (`app/exceptions/quota_errors.ts`)
2. Ajouter le champ dans `PlanQuotas` et `PLAN_LIMITS` (`shared/types/plan.ts`)
3. Ajouter `assert*()` dans `QuotaService`
4. Appeler dans le controller concerné (pattern : avant toute écriture, dans try/catch `QuotaExceededError`)
5. Ajouter les clés i18n : `flash.quota.<feature>Exceeded` en EN et FR
6. Mettre à jour `SettingsController.billing()` si usage visible sur la page billing
7. Mettre à jour ce fichier (`docs/quotas.md`) et créer une entrée `docs/changelog/YYYY-MM-DD-HHMM-slug.md`
