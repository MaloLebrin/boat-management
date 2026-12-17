# 2026-12-18 — Back-office plateforme : consommation IA (#1126)

Cinquième lot de l'espace d'administration plateforme (série ouverte par #1121). Le tableau de bord n'affichait que le total de tokens IA du mois. On voit maintenant quelles organisations consomment, ce que coûtent les chats publics, et l'évolution sur six mois.

- **Route** (groupe `/admin`, derrière `middleware.platformAdmin()` : **404** pour tout autre visiteur, anonyme et admin d'organisation compris) : `GET /admin/ai-usage` (`admin.aiUsage.index`), en lecture seule.
  - `?month=yyyy-MM` : le mois courant par défaut. Le sélecteur propose le mois courant et les 12 précédents. Un mois mal formé, futur ou plus ancien redirige vers `/admin/ai-usage` avec le flash `flash.admin.invalidAiUsageMonth` (`AdminAiUsageInvalidMonthError`, `DomainError` de type `validation`).
  - `?page=` : pagination du classement (25 par page). Une page au-delà de la dernière rend la dernière.
- **Organisations** : classées par tokens consommés sur le mois (`ai_token_usages`), avec le plan, le quota mensuel du plan (ou « Illimité »), la part du quota consommée (pastille d'alerte dès 80 %, de danger dès 100 %) et le fournisseur : « Copilote sur sa clé : … » si l'organisation a un fournisseur BYOK **actif** (`organizations.ai_provider`, celui que lit la passerelle — une clé enregistrée sans être activée laisse l'organisation sur la clé de l'app ; jamais la clé chiffrée), sinon « Clé de la plateforme ». La part du quota garde sa couleur en BYOK : les tokens du copilote sur sa clé restent émargés dans `ai_token_usages` et comptent dans le quota qui borne les autres fonctions IA. Elle est arrondie vers le bas (« 100 % » seulement une fois le quota atteint). Une ligne à zéro (réservation relâchée) n'apparaît pas. Le plan affiché est le plan **actuel** : la base ne garde pas le plan d'un mois passé.
- **Chats publics** (diagnostic de panne, recherche de pièce) : totaux du mois par surface, puis conversations et tokens par jour.
- **Évolution** : les 6 mois qui finissent au mois choisi, tokens des organisations et des chats publics. Un mois déjà purgé n'est pas affiché (il serait pris pour un mois à zéro).
- **La démo publique est exclue**, comme sur le tableau de bord.
- **Navigation** : onglet « IA » dans `AdminShell`. La tuile « Tokens IA » du tableau de bord ouvre l'écran sur le mois courant, celui de son chiffre.

## Rétention : l'historique est maintenant conservé

Les données ne permettaient ni de remonter un mois ni de suivre une évolution. Décision : conserver un an d'historique.

- **`ai_token_usages`** : le job mensuel `ResetAiTokenUsage` (le 1er à 01:00) supprimait le mois précédent. Il garde maintenant le mois courant et les 12 précédents (`AI_TOKEN_USAGE_RETENTION_MONTHS`, `shared/constants/ai_token_usage.ts`), et ne supprime que les plus anciens (`AiTokenQuotaService.purgeBefore`, qui remplace `resetMonth`). Le quota ne change pas : il se lit sur la ligne du mois courant, qui naît vide le 1er. La table ne porte aucune donnée personnelle.
- **`public_ai_usages`** : une ligne agrégée par jour et par surface (client `global`) s'ajoute à la ligne du visiteur et à la ligne `all` du budget. `reserveConversation()` y compte les conversations accordées, dans la même instruction que la ligne du visiteur (CTE, atomique), `recordTokens()` les tokens. Ces lignes agrégées sont gardées 12 mois (`PUBLIC_AI_AGGREGATE_RETENTION_MONTHS`). Les lignes par visiteur (HMAC d'IP) restent à 7 jours, et l'écran ne les lit jamais.
- **L'historique se remplit à partir du déploiement** : les mois déjà supprimés sont perdus, et le détail public par surface commence au déploiement.

## Code et tests

- **Code** : `AdminAiUsageController` → `AdminAiUsageService`. Types dans `shared/types/admin.ts` (`AdminAiUsageIndexProps`…), constantes dans `shared/constants/admin.ts` (`ADMIN_AI_USAGE_PATH`, `ADMIN_AI_USAGE_PER_PAGE`, `ADMIN_AI_USAGE_HISTORY_MONTHS`). Composants dans `inertia/components/admin/ai_usage/`.
- **i18n** : `admin.nav.aiUsage`, `admin.aiUsage.*` et `flash.admin.invalidAiUsageMonth`, en EN et en FR.
- **Docs** : `docs/domain/ai-token-quota.md` (purge et historique), `docs/domain/public-ai-surface.md` (lignes agrégées par surface, rétention), `docs/quotas.md`, `docs/frontend/ui-map.md`.
- **Pas d'entrée dans la base de connaissance du copilote** : c'est un outil interne, invisible des clients.
- **Tests** :
  - `tests/functional/admin/ai_usage.spec.ts` : 404 pour un anonyme et pour un admin d'organisation, mois par défaut et mois du sélecteur, mois refusés (mal formé, futur, trop ancien), classement avec part du quota et fournisseur BYOK actif (clé enregistrée mais pas activée : clé de la plateforme), sans la clé chiffrée, mois passé, exclusion de la démo, pagination et page au-delà de la dernière, usage public par surface et par jour sans les lignes par visiteur, évolution sur six mois et sans les mois purgés.
  - `tests/inertia/admin_ai_usage.spec.ts` : total, classement lié aux fiches, quota illimité, pastilles 80 % et 100 %, part arrondie vers le bas, fournisseur BYOK actif, état vide, sélecteur de mois en page 1, pagination qui garde le mois, usage public, barres de l'évolution.
  - `admin_back_office.spec.ts` couvre le nouvel onglet et la tuile Tokens IA cliquable.
  - `tests/integration/jobs/reset_ai_token_usage.spec.ts` et `tests/functional/quota/ai_token_quota.spec.ts` couvrent la purge au-delà de 12 mois, avec le mois courant toujours conservé.
  - `tests/functional/marketing/public_ai_budget.spec.ts` couvre les trois lignes comptées, la conversation refusée au plafond qui ne compte pas, et la purge qui garde un an d'agrégats.
