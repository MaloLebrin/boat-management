import type { FeatureFlagKey } from '#shared/types/feature_flag'
import type { Capability } from '#shared/types/permissions'
import type { PlanQuotas } from '#shared/types/plan'
import type { TaggableEntity } from '#shared/types/tag'

/**
 * Outils de lecture du copilote FleetAi (#642).
 *
 * Le modèle récupère les données de l'organisation en appelant des outils
 * bornés (function calling) plutôt qu'en recevant tout le contexte dans le
 * prompt. Chaque outil enveloppe un service existant déjà scopé à
 * l'organisation — l'utilisateur et l'org viennent toujours du contexte
 * authentifié, jamais des arguments du modèle. Aucun outil d'écriture.
 */

/** Troncature d'un résultat d'outil sérialisé — sans elle, `list_boats` sur une grosse flotte fait exploser le tour. */
export const ASSISTANT_TOOL_RESULT_MAX_CHARS = 4000

/** Nombre max d'allers-retours outillés par question. */
export const ASSISTANT_MAX_TOOL_ROUNDS = 3

/** Nombre max d'appels d'outils exécutés par question, tous tours confondus. */
export const ASSISTANT_MAX_TOOL_CALLS_PER_TURN = 6

/** Flags booléens de `PlanQuotas` utilisables comme garde de plan d'un outil. */
export type AssistantToolPlanFlag = {
  [K in keyof PlanQuotas]: PlanQuotas[K] extends boolean ? K : never
}[keyof PlanQuotas]

/**
 * Métadonnées d'un outil du copilote. `capability` et `planFlags` filtrent la
 * liste servie au modèle : un outil n'est proposé que si le rôle possède la
 * capability ET qu'au moins un des flags de plan (résolus sur les quotas
 * effectifs — tier + modules + add-ons) est actif. Un outil dont le
 * `featureFlag` est coupé n'existe pas : ni annoncé, ni exécutable (#1330).
 */
export interface AssistantToolSpec {
  name: string
  description: string
  /** JSON Schema d'objet, envoyé tel quel aux quatre fournisseurs. */
  parameters: Record<string, unknown>
  capability?: Capability
  planFlags?: AssistantToolPlanFlag[]
  featureFlag?: FeatureFlagKey
}

/* --- Objets par tag (#1330) ------------------------------------------------ */

export const ASSISTANT_TAGGED_OBJECTS_TOOL = 'list_tagged_objects'

/** Objets listés au plus, tous types confondus ; les totaux comptent tout. */
export const ASSISTANT_TAGGED_OBJECTS_MAX = 40

/** Noms de tag proposés quand le tag demandé n'existe pas. */
export const ASSISTANT_TAG_SUGGESTIONS_MAX = 20

/** Arguments de l'outil, déjà coercés. */
export interface AssistantTaggedObjectsQuery {
  tag: string
  type: TaggableEntity | null
  boatId: number | null
}

export interface AssistantTaggedObject {
  type: TaggableEntity
  id: number
  label: string
  /** `null` : l'objet n'est pas rattaché à un bateau (article d'inventaire). */
  boatId: number | null
  boatName: string | null
  tags: string[]
}

export interface AssistantTaggedObjects {
  tag: string
  total: number
  totalsByType: Partial<Record<TaggableEntity, number>>
  /** Vrai quand `objects` ne contient pas les `total` objets. */
  truncated: boolean
  objects: AssistantTaggedObject[]
}

/** Refus rendu au modèle comme résultat d'outil, pour qu'il se corrige. */
export interface AssistantTaggedObjectsError {
  error: string
  availableTags?: string[]
  totalTags?: number
}
