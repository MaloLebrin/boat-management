# 2026-12-08 — E-mails découpés par domaine, contenu marketing en données (#1067)

Audit d'architecture du 2026-11-28, constat **A-10** : `email_queue_service.ts`
(1 163 lignes, 32 méthodes `sendX`, une trentaine de types `params` en ligne) et
`marketing_content_service.ts` (1 939 lignes de contenu statique écrit en TypeScript).
Refactor sans changement de comportement : mêmes sujets, textes, HTML, clés de
déduplication et props de page.

- **Gabarits e-mail par domaine.** Le rendu (sujet, texte, HTML Edge, `correlationId`)
  vit dans `app/services/email/` : `account_email_templates.ts` (bienvenue, mot de
  passe, vérification, double authentification, nouvelle connexion, suppression,
  invitation), `reminder_email_templates.ts` (rappels, documents, certifications
  d'équipage), `billing_email_templates.ts` (quotas, changement de plan, module
  retiré), `public_email_templates.ts` (contact, réservation publique) et
  `notification_email_templates.ts` (notification, résumé quotidien). Chaque gabarit
  est une fonction pure qui rend un `RenderedEmail`.
- **Façade commune.** `EmailQueueService` garde toutes ses méthodes publiques et leurs
  signatures : chaque `sendX` appelle son gabarit puis met en file (`SendEmail`, file
  `emails`, déduplication inchangée). Les envois portés par leur propre job (facture,
  relance, contrat, état des lieux, rapport mensuel) passent par un seul `#enqueueJob`.
- **Types.** Tous les `params` sont dans `shared/types/email.ts`
  (`WelcomeEmailParams`, `ReminderTasksEmailParams`, `QuotaWarningEmailParams`…), avec
  `RenderedEmail`, `DedicatedEmailJob` et `TaskReminderCopy` ; les types du résolveur
  marketing (`MarketingContentNode`, `MarketingRenderScope`…) dans
  `shared/types/marketing.ts`.
- **Contenu marketing en données.** Les dix pages statiques (home, tarifs, à propos,
  guide, aide, contact, confidentialité, CGU, CGV, mentions légales) sont décrites
  dans `resources/content/marketing/<page>.json` : une chaîne est une clé i18n
  relative au `prefix` du document, le reste passe par des directives (`$t`/`$key`
  avec jeux de paramètres `pricing`, `diagnosis`, `year` ; `$lit` ; `$ref` vers les
  chemins localisés et routes fixes ; `$price` vers le barème ; `$list` ; `$quota`, `$flagRow`, `$audit` pour le
  comparatif ; `$legal`, `$tel`, `$mailto`, `$contactSubjects`). Format documenté
  sur `MarketingContentNode` (`shared/types/marketing.ts`) et dans
  `resources/content/marketing/README.md`.
- **Service lecteur.** `MarketingContentService` (≈ 300 lignes) ne fait plus que lire
  ces documents et résoudre les directives ; montants et quotas viennent toujours de
  `PLAN_PRICES` / `PLAN_LIMITS` via `MarketingPricingTableService`. Une directive ou
  une référence inconnue lève une erreur au rendu au lieu de produire une prop vide
  (contrôles en propriétés propres, `Object.hasOwn`). Les paramètres du barème sont
  calculés une fois par rendu, comme avant. Toutes les pages reçoivent l'i18n complet
  (locale comprise), si bien qu'un chemin localisé suit toujours la langue de la page.
- **Contrat de props typé.** Le type rendu par chaque page est déduit de son JSON
  (`ResolvedMarketingContent`) : `helpPage` est vérifié contre `HelpPageProps` et
  `aboutPage` contre `AboutPageProps['t']`, sans cast.
- **Tailles.** Plus aucun fichier du périmètre au-delà de 322 lignes (service
  marketing).
- **Tests.** Les fixtures `tests/integration/services/__fixtures__/email_queue/*` et
  `tests/functional/marketing/__fixtures__/*` (FR et EN) sont inchangées et passent.
