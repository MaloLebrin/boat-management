import type { AppLocale } from '#shared/helpers/locale_path'
import type { PublicAiSurface } from '#shared/constants/public_ai_budget'
import type { DiagnosticSheetSlug } from '#shared/types/diagnostic'

/**
 * Fournisseurs IA supportés en BYOK (#clé API par organisation). `mistral`
 * reste le fournisseur de l'app : sans clé d'org, les appels partent sur la
 * clé Mistral de l'app et le quota mensuel s'applique.
 */
export const AI_PROVIDERS = ['mistral', 'anthropic', 'openai', 'google'] as const
export type AiProvider = (typeof AI_PROVIDERS)[number]

/** Noms commerciaux — des marques, jamais traduites (pas de clé i18n). */
export const AI_PROVIDER_LABELS: Record<AiProvider, string> = {
  mistral: 'Mistral',
  anthropic: 'Claude',
  openai: 'ChatGPT',
  google: 'Gemini',
}

export const AI_MODELS_BY_PROVIDER = {
  mistral: ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'],
  anthropic: ['claude-haiku-4-5', 'claude-sonnet-5', 'claude-opus-5'],
  openai: ['gpt-5.1', 'gpt-5', 'gpt-5-mini'],
  google: ['gemini-2.5-flash', 'gemini-2.5-pro'],
} as const satisfies Record<AiProvider, readonly string[]>

/** Union de tous les modèles sélectionnables (validation de `aiModelOverride`). */
export const ALL_AI_MODELS = Object.values(AI_MODELS_BY_PROVIDER).flat()

/** Défaut par fournisseur — même philosophie « petit modèle » que mistral-small. */
export const DEFAULT_AI_MODEL_BY_PROVIDER: Record<AiProvider, string> = {
  mistral: 'mistral-small-latest',
  anthropic: 'claude-sonnet-5',
  openai: 'gpt-5-mini',
  google: 'gemini-2.5-flash',
}

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === 'string' && (AI_PROVIDERS as readonly string[]).includes(value)
}

export function modelBelongsToProvider(model: string, provider: AiProvider): boolean {
  return (AI_MODELS_BY_PROVIDER[provider] as readonly string[]).includes(model)
}

/**
 * Clé i18n sûre pour un identifiant de modèle : `gpt-5.1` → `gpt-5-1` — un
 * point dans la clé casserait la résolution par chemin des JSON de langue.
 */
export function aiModelI18nKey(model: string): string {
  return model.replaceAll('.', '-')
}

/**
 * Outil que le modèle peut appeler pendant un tour (#642). Format neutre,
 * traduit par chaque adaptateur de fournisseur vers son shape natif.
 */
export interface AiToolDefinition {
  name: string
  description: string
  /** JSON Schema d'objet, envoyé tel quel aux quatre fournisseurs. */
  parameters: Record<string, unknown>
}

/** Appel d'outil rendu par le modèle — `id` à renvoyer avec le résultat. */
export interface AiToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
}

/**
 * Message du fil envoyé au modèle, au format neutre de la passerelle. À ne
 * pas confondre avec `AiChatMessage`, le message **stocké** d'une
 * conversation (rôles `user` | `assistant` seulement).
 */
export interface AiModelMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  /** Appels d'outils portés par un message `assistant` (#642). */
  toolCalls?: AiToolCall[]
  /** Identifiant de l'appel dont un message `tool` est le résultat (#642). */
  toolCallId?: string
}

/** Réponse d'un fournisseur, identique pour les quatre adaptateurs. */
export interface AiModelReply {
  content: string
  /** Toujours présent — vide quand le modèle répond sans appeler d'outil. */
  toolCalls: AiToolCall[]
  tokensUsed: number
}

/**
 * Appel tel que la passerelle le remet à un adaptateur (#1064) : tout y est
 * déjà résolu — modèle, clé (BYOK ou `null` pour la clé de l'app), délai.
 */
export interface AiProviderRequest {
  messages: AiModelMessage[]
  model: string
  /** `null` = clé de l'app, qui n'existe que chez Mistral. */
  apiKey: string | null
  tools: AiToolDefinition[]
  /** Délai de l'appel entier, relances comprises (#853). */
  timeoutMs: number
  /** Annulé par la passerelle à l'échéance : à transmettre au SDK. */
  signal: AbortSignal
  /** Cf. `AiGatewayCallOptions.temperature`. */
  temperature?: number
  /** Cf. `AiGatewayCallOptions.jsonOutput`. */
  jsonOutput?: boolean
}

/**
 * Contrat d'un fournisseur de modèles (#1064) — l'« `AiProvider` » de
 * l'audit A-07. Le nom `AiProvider` désigne déjà l'identifiant du
 * fournisseur (`'mistral' | 'anthropic' | …`), partagé avec le frontend ;
 * l'interface porte donc le suffixe `Adapter`.
 *
 * Un adaptateur traduit le fil neutre vers son SDK et rend un `AiModelReply`.
 * Il ne connaît ni l'organisation, ni le quota, ni l'usage : c'est le rôle
 * de `AiGateway`, seul appelant autorisé.
 */
export interface AiProviderAdapter {
  readonly name: AiProvider
  chat(request: AiProviderRequest): Promise<AiModelReply>
}

/**
 * Features qui appellent un modèle (#1064). Toute nouvelle feature IA
 * s'ajoute ici : la passerelle en déduit le délai, et le test de quota
 * (`tests/integration/services/ai_gateway.spec.ts`) la couvre d'office.
 */
export const AI_FEATURES = [
  'fleet_analysis',
  'boat_suggestions',
  'engine_suggestions',
  'engine_diagnosis',
  'assistant',
  'spare_part_chat',
  'public_diagnosis',
  'public_part_search',
  'queue_chat',
] as const
export type AiFeature = (typeof AI_FEATURES)[number]

/**
 * Qui paie un appel IA — c'est ce qui décide du contrôle avant l'appel et de
 * l'émargement après (#1064) :
 *
 * - `organization` : clé BYOK de l'org si elle en a une active et que la
 *   feature y est ouverte (`AI_FEATURES_WITH_BYOK`) — pas de quota d'app,
 *   usage émargé pour les statistiques ; sinon clé de l'app avec réservation
 *   sur le quota mensuel de tokens ;
 * - `public` : visiteur anonyme d'un outil public — budget quotidien global
 *   (#762), tokens émargés par surface et par IP ;
 * - `unmetered` : compte `starter` sur un outil public — identifié, plafonné
 *   en nombre de conversations par le service appelant, sans compteur de
 *   tokens.
 *
 * Générique sur l'organisation : `shared/` ne peut pas importer un modèle
 * Lucid.
 */
export type AiPayer<TOrganization> =
  | { kind: 'organization'; organization: TOrganization }
  | { kind: 'public'; surface: PublicAiSurface; ip: string }
  | { kind: 'unmetered' }

export type AiPayerKind = AiPayer<unknown>['kind']

/** Options d'un appel à travers la passerelle. */
export interface AiGatewayCallOptions {
  /**
   * Modèle demandé (`aiModelOverride` de l'org). Un modèle étranger au
   * fournisseur de l'appel est ignoré, le défaut du fournisseur s'applique.
   */
  model?: string | null
  tools?: AiToolDefinition[]
  /**
   * Température d'échantillonnage (#1344). Absente : défaut du fournisseur.
   * Seul l'adaptateur Mistral la transmet — les features qui la fixent
   * partent toutes sur la clé de l'app.
   */
  temperature?: number
  /**
   * Demande au fournisseur une sortie JSON garantie parsable (#1344) : le
   * « JSON mode » de Mistral, qui rend un **objet**. Le prompt doit lui-même
   * demander du JSON. Ignoré par les autres adaptateurs.
   */
  jsonOutput?: boolean
}

/**
 * Session ouverte par `AiGateway.session` : plusieurs appels sous un seul
 * contrôle de quota, émargés en une fois à la fin de la session — qu'elle
 * aboutisse ou non. Close à sa sortie : `chat` lève ensuite.
 */
export interface AiGatewaySession {
  /** L'appel part sur la clé de l'organisation (BYOK), hors quota de l'app. */
  readonly byok: boolean
  /** Fournisseur de la session — `mistral` sans BYOK. */
  readonly provider: AiProvider
  /** Cumul des tokens consommés par la session jusqu'ici. */
  readonly tokensUsed: number
  chat(messages: AiModelMessage[], options?: AiGatewayCallOptions): Promise<AiModelReply>
}

export type AiAnalysisStatus = 'pending' | 'running' | 'done' | 'failed'

export interface AiChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AiAnalysisResult {
  id: number
  kind: string
  responseText: string
  createdAt: string
  status: AiAnalysisStatus
}

/**
 * Langue dans laquelle les suggestions IA sont rédigées (#460). C'est la locale
 * de l'utilisateur au moment de la génération : elle est passée au prompt et
 * stockée sur l'analyse pour ne pas ressortir un texte français dans une UI
 * anglaise (et inversement).
 */
export type AiSuggestionLocale = AppLocale

export interface AiSuggestion {
  text: string
}

/** Résultat d'un refresh manuel de suggestions (#1346). */
export interface AiSuggestionsRefresh {
  suggestions: AiSuggestion[]
  /**
   * Date ISO de l'analyse réutilisée parce que le contexte n'a pas changé —
   * aucun appel au modèle, aucun token. `null` : analyse générée à l'instant.
   */
  reusedFrom: string | null
}

/**
 * Diagnostic de panne moteur assisté par IA (#516) — hors-bord 2 temps.
 *
 * Deux modes : `symptoms` (orientation initiale depuis une description en
 * texte libre) et `progress` (relecture de la progression dans les checklists
 * de #515 : étapes cochées + notes/résultats saisis).
 */
export const ENGINE_DIAGNOSIS_MODES = ['symptoms', 'progress'] as const
export type EngineDiagnosisMode = (typeof ENGINE_DIAGNOSIS_MODES)[number]

/** Réponse structurée attendue du modèle pour un diagnostic moteur. */
export interface EngineDiagnosisResult {
  /** Famille de panne probable / lecture de la progression. */
  summary: string
  /** Fiche recommandée — toujours une fiche existante de #515. */
  recommendedSheet: DiagnosticSheetSlug
  /** 2–3 causes probables, ordonnées de la moins chère à la plus chère. */
  causes: string[]
  /** Prochaine étape concrète à réaliser. */
  nextStep: string
}

/** Diagnostic persisté renvoyé à la page checklist (résultat + horodatage). */
export interface EngineDiagnosisPanelData {
  result: EngineDiagnosisResult
  createdAt: string
}

export interface EngineDiagnosisInput {
  engine: {
    brand: string | null
    model: string | null
    hours: number | null
    strokeType: string | null
    /**
     * Famille de motorisation résolue (#576) — c'est elle qui cadre le prompt
     * et la liste des fiches recommandables. `null` reste accepté : le prompt
     * retombe alors sur le corpus hors-bord 2 temps de #516.
     */
    family: string | null
  }
  parts: Array<{
    designation: string
    wearState: string | null
  }>
  maintenanceEvents: Array<{
    title: string
    subject: string
    performedAt: string
  }>
  checklist: {
    /** Clés stables cochées (`<scope>.<slug>`) — cf. diagnostic_content.ts. */
    checkedStepKeys: string[]
    totalGlobalSteps: number
  }
  mode: EngineDiagnosisMode
  /**
   * Texte saisi par l'utilisateur : symptômes décrits (mode `symptoms`) ou
   * notes/résultats relevés (mode `progress`, optionnel).
   */
  userText: string
}

/**
 * Contexte de l'analyse de flotte (`kind: 'fleet_analysis'`), construit par
 * `AiFleetContextService`. Depuis #1345 chaque bateau porte ses propres
 * signaux (tâches ouvertes et en retard, stock bas, écarts de sécurité) : le
 * modèle n'avait que des noms et des compteurs d'équipements.
 */
export interface FleetAnalysisInput {
  boats: Array<{
    name: string
    propulsionType: string | null
    enginesCount: number
    sailsCount: number
    hasRig: boolean
    /** Tâches de maintenance ouvertes du bateau. */
    openTasks: number
    /** Dont en retard : date dépassée, ou heures moteur atteintes. */
    overdueTasks: number
    /** Désignations des pièces moteur sous leur seuil d'alerte de stock. */
    lowStockParts: string[]
    /**
     * Écarts Division 240 du bateau. `null` : aucun écart, ou zone d'armement
     * non renseignée (aucun contrôle possible) — le total de flotte tranche.
     */
    safety: {
      /** Manquant, quantité insuffisante, périmé, révision en retard. */
      blockingCount: number
      /** Bientôt périmé, révision à prévoir. */
      warningCount: number
      /** Plus proche échéance (`YYYY-MM-DD`) parmi les écarts datés. */
      nextDueDate: string | null
    } | null
  }>
  urgentMaintenance: Array<{
    boatName: string
    title: string
    kind: 'date' | 'hours'
    dueAt: string | null
    dueEngineHours: number | null
    currentEngineHours: number | null
  }>
  stats: {
    boats: number
    engines: number
    sails: number
    rigs: number
    urgentMaintenance: number
  }
  /** Conformité sécurité Division 240 de la flotte, en nombre de bateaux. */
  safetyCompliance: {
    /** Zone d'armement renseignée : les seuls bateaux contrôlés. */
    checked: number
    compliant: number
    withIssues: number
    withoutZone: number
  }
}

/**
 * Prop différée `aiSuggestions` des pages bateau et moteur. `analyzed` sépare
 * « aucune analyse » de « rien à signaler » (#1345) ; un objet, parce qu'une
 * prop différée ne peut pas valoir `null` (#478).
 */
export interface AiSuggestionsPanelData {
  analyzed: boolean
  suggestions: AiSuggestion[]
}

export interface BoatSuggestionsInput {
  boat: {
    id: number
    name: string
    type: string | null
    propulsionType: string | null
    yearBuilt: number | null
    manufacturer: string | null
    model: string | null
    homePort: string | null
    navigationCategory: string | null
    engines: Array<{
      kind: string
      fuel: string | null
      /** Cycle moteur saisi (2T / 4T), `null` si non renseigné. */
      strokeType: string | null
      family: string | null
      hours: number | null
      installHours: number | null
      brand: string | null
      model: string | null
      /** Désignations des pièces usées (`worn`/`to_replace`/`damaged`). */
      partsToReplace: string[]
      /** Désignations des pièces sous leur seuil d'alerte de stock. */
      lowStockParts: string[]
    }>
    sails: Array<{
      sailType: string
      manufacturedAt: string | null
      status: string
    }>
    rig: { rigType: string; status: string } | null
    safetyEquipment: Array<{
      equipmentType: string
      expiryDate: string | null
      /**
       * Expiration effective : `expiryDate` ou, à défaut, date dérivée de la
       * durée de vie Division 240 (`resolveEffectiveExpiry`).
       */
      effectiveExpiryDate: string | null
      status: string
    }>
    genericEquipment: Array<{
      category: string
      /** Seul descripteur utile d'un équipement `other` (#893) : « Annexe », « Outillage »… */
      name: string
      brand: string | null
      status: string
      purchasedAt: string | null
    }>
  }
  maintenanceTasks: Array<{
    title: string
    subject: string
    dueAt: string | null
    status: string
    /** Échéance en heures moteur (#1345), `null` pour une tâche datée ou libre. */
    dueEngineHours: number | null
    /** Compteur courant du moteur visé par la tâche, `null` sans moteur ou sans compteur. */
    engineHours: number | null
  }>
  maintenanceEvents: Array<{
    title: string
    subject: string
    performedAt: string
  }>
}

/**
 * Contexte des suggestions IA d'un moteur (`kind: 'engine_suggestions'`).
 * Même contrat de sortie que les suggestions bateau (`AiSuggestion[]`), mais
 * centré sur un moteur : pièces (usure, stock), tâches/événements du moteur et
 * intervalles du catalogue d'opérations standard de sa famille (#581).
 */
export interface EngineSuggestionsInput {
  engine: {
    kind: string
    fuel: string | null
    /** Cycle moteur saisi (2T / 4T), `null` si non renseigné. */
    strokeType: string | null
    family: string | null
    brand: string | null
    model: string | null
    powerHp: number | null
    hours: number | null
    installHours: number | null
    manufacturedAt: string | null
    status: string
  }
  parts: Array<{
    designation: string
    reference: string | null
    wearState: string | null
    stock: number | null
    minStockAlert: number | null
    purchasedAt: string | null
  }>
  maintenanceTasks: Array<{
    title: string
    subject: string
    status: string
    dueAt: string | null
    dueEngineHours: number | null
  }>
  /** 5 derniers événements de maintenance liés au moteur. */
  maintenanceEvents: Array<{
    title: string
    subject: string
    performedAt: string
  }>
  /** Opérations du catalogue standard pour la famille du moteur, label déjà localisé. */
  catalogOperations: Array<{
    label: string
    intervalMonths: number | null
    intervalEngineHours: number | null
  }>
}

/**
 * Validateur d'une sortie de modèle (#1064) — ce que `validateLlmOutput`
 * (`app/ai/llm_output.ts`) attend : un schéma VineJS compilé, ou tout objet
 * qui en a la forme.
 */
export interface LlmValidator<T> {
  validate(data: unknown): Promise<T>
}

/**
 * Champs optionnels ramenés à `null`. VineJS omet de sa sortie un champ
 * `optional()` absent ; les types de réponse du domaine, eux, distinguent
 * « pas renseigné » par `null`.
 */
export type WithNulls<T> = {
  [K in keyof T]-?: undefined extends T[K] ? Exclude<T[K], undefined> | null : T[K]
}
