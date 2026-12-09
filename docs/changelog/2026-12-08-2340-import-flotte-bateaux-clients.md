# 2026-12-08 — Import de la flotte : bateaux et clients depuis CSV / xlsx (#872)

L'import de `/settings/import` ne couvrait que l'historique d'entretien et les
dépenses — jamais la flotte elle-même. Premier lot de #872 : les **bateaux** et
les **clients**, sur l'infrastructure existante (aperçu, validation ligne à
ligne, doublons, plafond de 2 000 lignes, `pending_imports`, job au-delà de
500 lignes).

- **Nouveaux types `boats` et `clients`** (`CSV_IMPORT_TYPES`). Ils s'écrivent
  sur l'organisation, pas sur un bateau : le formulaire masque le sélecteur de
  bateau, `boatId` n'est requis que pour `maintenance` / `expenses`
  (`requiredWhen`), et `pending_imports.boat_id` devient nullable (migration
  `1900000000000_scope_pending_imports_to_organization`).
- **Bateaux** (`BoatImportService`) : nom requis ; marque, modèle, année,
  longueur, immatriculation, HIN, port d'attache. En-têtes FR/EN tolérantes
  (`BOAT_HEADER_ALIASES`). Marque rapprochée du catalogue
  (`BoatCatalogService.createBrandMatcher`, une lecture pour tout le fichier) ;
  hors catalogue, la saisie est gardée. Doublons : même nom ou même
  immatriculation dans l'organisation, corbeille comprise.
- **Plafond de bateaux avant confirmation** : `QuotaService.boatImportOverflow`
  refuse l'aperçu avec « N bateaux dans le fichier, votre plan n'en permet plus
  que M » (`flash.csv.boatQuotaExceeded`) ; `assertCanAddBoats` revérifie au
  `confirm` et dans le job.
- **Clients** (`ClientImportService`) : prénom et nom requis ; e-mail, téléphone,
  adresse, notes, **consentement RGPD explicite** (`gdpr_consent` : seul un
  « oui » horodate `gdpr_consent_at`, une valeur ambiguë est une erreur de
  ligne). Doublons par e-mail ou téléphone normalisé.
- **Journal d'audit** : chaque import de flotte confirmé écrit `import.run`
  (type, nombre de lignes, consentements pour les clients).
- **Plans** : nouveau flag `canImportFleet`, vrai **dès Starter** (onboarding).
  Les clients suivent `canManageClients` (Entreprise ou module
  `crm_invoicing`). `QuotaService.importableTypes` / `canImport` /
  `assertCanImport` lisent désormais les **quotas effectifs** et deviennent
  asynchrones. Un admin Starter voit la section Import des réglages (sans la
  carte d'export, que son plan n'ouvre pas).
- **Modèles téléchargeables** : `GET /settings/import/template/:type`
  (`settings.import.template`) rend un `.xlsx` par type — en-têtes et une ligne
  d'exemple, en FR ou EN (`CSV_IMPORT_TEMPLATES`). Bouton « Télécharger le
  modèle » sous le formulaire.
- **Garde-fous de confirmation** (revue de code) : `pending_imports.organization_id`
  fige l'organisation de l'aperçu — un demandeur qui en change entre-temps voit
  l'import refusé (`ImportOrganizationChangedError`), au `confirm` comme dans le
  job. `BoatImportService.importRows` verrouille l'organisation
  (`SELECT … FOR UPDATE`), y recompte le plafond et revérifie les identités,
  corbeille comprise. `QuotaService.assertCanAddBoats` rend le compte réel et
  `alreadyOverLimit`. Le rapprochement de marque passe par une table de jetons
  normalisés une seule fois. L'aide montre le modèle de la langue courante et
  une étape 1 sans bateau pour la flotte.
- Un non-admin Starter qui poste sur l'import reçoit désormais le refus de
  rôle (Bouncer), plus l'upsell vers la facturation : la garde de plan sans
  type ne peut plus échouer, tous les plans important leur flotte.
- Squelette commun des types aux en-têtes tolérantes extrait dans
  `app/services/aliased_table_service.ts`.

- Guide utilisateur `docs/user-guide/import-flotte.md` : préparer le fichier
  (modèle, colonnes et alias, consentement RGPD), lire l'aperçu, doublons,
  plafond du plan, erreurs fréquentes et bonnes pratiques.

Reste à livrer pour #872 : moteurs et équipements de sécurité, équipiers et
certifications, carburant et journal de bord, et l'entrée « Importez votre
flotte » sur le dashboard vide et dans le tunnel simulateur.
