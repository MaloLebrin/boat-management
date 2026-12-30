import type { AiFeature, AiPayerKind } from '#shared/types/ai'

/**
 * Bornes de durée des appels aux fournisseurs IA (#853).
 *
 * Sans elles, les SDK attendent longtemps : 10 minutes avec 2 relances pour
 * `openai` et `@anthropic-ai/sdk`, aucune limite pour `@mistralai/mistralai`.
 * Un fournisseur lent occupait alors une requête Node pendant tout ce temps.
 * Or `web` tourne en instance unique, et les chats publics n'exigent pas de
 * compte.
 *
 * Le délai couvre **l'appel entier**, relances comprises, et pas chaque
 * tentative.
 */

/**
 * Un tour de chat répondu dans la requête HTTP : assistant, diagnostic public,
 * recherche de pièces. Caddy coupe une connexion inactive vers 30 s, donc un
 * tour plus long finirait de toute façon en 502 côté navigateur.
 */
export const AI_CHAT_TIMEOUT_MS = 30_000

/**
 * Génération d'une analyse ou de suggestions (JSON long), et chat en queue
 * `ai`. La sortie est plus longue qu'un tour de chat : il lui faut plus de marge.
 */
export const AI_ANALYSIS_TIMEOUT_MS = 120_000

/**
 * Relances automatiques côté SDK (`openai`, `@anthropic-ai/sdk`). Une seule :
 * elle absorbe un 5xx isolé, et le délai global borne l'ensemble.
 */
export const AI_SDK_MAX_RETRIES = 1

/**
 * Température des suggestions flotte/bateau/moteur (#1344). Basse : on attend
 * un constat sur des données, reproductible d'une génération à l'autre, pas
 * une rédaction créative.
 */
export const AI_SUGGESTIONS_TEMPERATURE = 0.2

/**
 * Délai de chaque feature IA (#1064). Les chats tournent dans une requête
 * HTTP : marge courte. Les analyses et la queue `ai` rédigent un JSON long,
 * hors du chemin interactif : marge large.
 */
export const AI_FEATURE_TIMEOUT_MS: Record<AiFeature, number> = {
  fleet_analysis: AI_ANALYSIS_TIMEOUT_MS,
  boat_suggestions: AI_ANALYSIS_TIMEOUT_MS,
  engine_suggestions: AI_ANALYSIS_TIMEOUT_MS,
  engine_diagnosis: AI_ANALYSIS_TIMEOUT_MS,
  queue_chat: AI_ANALYSIS_TIMEOUT_MS,
  assistant: AI_CHAT_TIMEOUT_MS,
  spare_part_chat: AI_CHAT_TIMEOUT_MS,
  public_diagnosis: AI_CHAT_TIMEOUT_MS,
  public_part_search: AI_CHAT_TIMEOUT_MS,
}

/**
 * Features qui partent sur la clé de l'organisation quand elle a un
 * fournisseur actif (BYOK) — aujourd'hui le seul copilote (#1064).
 *
 * La passerelle sait le faire pour toutes : la limite est un choix produit,
 * pas une contrainte technique. Trois raisons de ne pas l'étendre d'office :
 *
 * - **facturation** : les réglages IA promettent à l'admin que sa clé sert au
 *   copilote. L'étendre ferait porter d'autres consommations sur son compte
 *   fournisseur sans qu'il l'ait décidé ;
 * - **qualité** : les prompts d'analyse, de diagnostic et de recherche de
 *   pièces sont calibrés sur Mistral, et leurs sorties JSON sont analysées
 *   sans relance corrective (seul le copilote en a une) ;
 * - **outils publics** : un visiteur anonyme ou un compte `starter` n'a pas
 *   de clé d'organisation.
 *
 * Ouvrir une feature = l'ajouter ici, puis mettre à jour les textes des
 * réglages IA (`settings.ai.apiKeys`, `settings.ai.activeProvider`) et la
 * base de connaissance du copilote (`settings-ai-byok`).
 */
export const AI_FEATURES_WITH_BYOK: readonly AiFeature[] = ['assistant']

const ORGANIZATION_ONLY: readonly AiPayerKind[] = ['organization']
const PUBLIC_TOOL: readonly AiPayerKind[] = ['organization', 'public', 'unmetered']

/**
 * Payeurs admis par feature (#1064). Les payeurs `public` et `unmetered`
 * n'émargent pas au quota de l'organisation : ils n'ont de sens que sur les
 * outils publics. Sans cette table, un site d'appel pourrait sortir une
 * feature du quota en changeant simplement de payeur — la passerelle refuse
 * (`AiPayerNotAllowedError`).
 */
export const AI_FEATURE_PAYERS: Record<AiFeature, readonly AiPayerKind[]> = {
  fleet_analysis: ORGANIZATION_ONLY,
  boat_suggestions: ORGANIZATION_ONLY,
  engine_suggestions: ORGANIZATION_ONLY,
  engine_diagnosis: ORGANIZATION_ONLY,
  queue_chat: ORGANIZATION_ONLY,
  assistant: ORGANIZATION_ONLY,
  spare_part_chat: ORGANIZATION_ONLY,
  public_diagnosis: PUBLIC_TOOL,
  public_part_search: PUBLIC_TOOL,
}
