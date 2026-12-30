import {
  daysUntil,
  IMMINENT_DAYS,
  IMMINENT_HOURS,
  selectTasksForPrompt,
} from '#ai/prompts/deadlines'
import { FLEET_LOW_STOCK_PROMPT_LIMIT } from '#ai/prompts/suggestions_prompt'
import { resolveEngineStrokeType } from '#shared/helpers/engine_stroke'
import {
  modelBelongsToProvider,
  type BoatSuggestionsInput,
  type EngineSuggestionsInput,
  type FleetAnalysisInput,
} from '#shared/types/ai'
import { computeContextHash } from '#utils/context_hash'

/**
 * Empreintes des contextes d'analyse (#1346).
 *
 * L'empreinte ne porte plus sur l'input brut mais sur ce qui peut changer la
 * réponse du modèle :
 *
 * - seulement les champs que le prompt écrit (`suggestions_prompt.ts`,
 *   `engine_suggestions_prompt.ts`) — **tout champ ajouté à un prompt s'ajoute
 *   ici**, sinon sa modification ne déclenche aucune nouvelle analyse ;
 * - les heures moteur par tranche de {@link ENGINE_HOURS_STEP} ;
 * - chaque échéance avec son **palier** : l'empreinte change quand une échéance
 *   se rapproche ou se dépasse, pas chaque jour ;
 * - les instructions système (celles de l'app et celles de l'organisation) et
 *   le modèle demandé : des consignes modifiées valent une nouvelle analyse.
 *
 * Fonctions pures. Le job planifié et le refresh manuel passent par elles :
 * c'est la condition pour que les deux reconnaissent un contexte inchangé.
 */

/** Tranche des compteurs d'heures moteur : 480 h et 499 h ont la même empreinte. */
export const ENGINE_HOURS_STEP = 25

/** Bornes des paliers d'une échéance datée, en jours restants. */
const DAY_TIERS = { imminent: IMMINENT_DAYS, soon: 30 } as const
/** Bornes des paliers d'une échéance en heures moteur, en heures restantes. */
const HOUR_TIERS = { imminent: IMMINENT_HOURS, soon: 50 } as const

export type DeadlineTier = 'overdue' | 'imminent' | 'soon' | 'later'

export interface FingerprintContext {
  /** Date du jour `YYYY-MM-DD` : ne sert qu'à calculer les paliers. */
  today: string
  /** Message système complet, instructions de l'organisation comprises. */
  systemContent: string
  /** `aiModelOverride` de l'organisation. */
  model?: string | null
}

/** Palier d'une échéance datée, `null` sans date lisible. Le jour même est `imminent`. */
export function dueDateTier(dateIso: string | null, todayIso: string): DeadlineTier | null {
  const days = dateIso === null ? null : daysUntil(dateIso, todayIso)
  if (days === null) return null
  if (days < 0) return 'overdue'
  return tierOf(days, DAY_TIERS)
}

/** Palier d'une échéance en heures moteur, `null` sans échéance ou sans compteur. */
export function dueHoursTier(
  dueEngineHours: number | null,
  currentEngineHours: number | null
): DeadlineTier | null {
  if (dueEngineHours === null || currentEngineHours === null) return null
  const remaining = dueEngineHours - currentEngineHours
  if (remaining <= 0) return 'overdue'
  return tierOf(remaining, HOUR_TIERS)
}

function tierOf(remaining: number, bounds: { imminent: number; soon: number }): DeadlineTier {
  if (remaining <= bounds.imminent) return 'imminent'
  return remaining <= bounds.soon ? 'soon' : 'later'
}

function hoursStep(hours: number | null): number | null {
  return hours === null ? null : Math.floor(hours / ENGINE_HOURS_STEP)
}

function hash(prompt: unknown, context: FingerprintContext): string {
  const { systemContent, model } = context
  return computeContextHash({
    systemContent,
    // Les analyses partent toujours sur Mistral : la passerelle ignore un
    // modèle d'un autre fournisseur, qui ne regarde que le copilote en BYOK.
    model: model && modelBelongsToProvider(model, 'mistral') ? model : null,
    prompt,
  })
}

interface FingerprintTask {
  title: string
  status: string
  dueAt: string | null
  dueEngineHours: number | null
}

/**
 * Tâches ouvertes que le prompt détaille, et nombre de celles qu'il décompte.
 * L'ordre reste celui de l'input : celui du prompt dépend des heures restantes,
 * il bougerait dans une même tranche.
 */
function openTasksPart<T extends FingerprintTask>(
  tasks: T[],
  today: string,
  currentHoursOf: (task: T) => number | null
) {
  const open = tasks.filter((task) => task.status === 'open')
  const { listed, omitted } = selectTasksForPrompt(open, today, currentHoursOf)
  const detailed = new Set(listed)
  return {
    omitted,
    listed: open
      .filter((task) => detailed.has(task))
      .map((task) => [
        task.title,
        task.dueAt,
        dueDateTier(task.dueAt, today),
        task.dueEngineHours,
        dueHoursTier(task.dueEngineHours, currentHoursOf(task)),
      ]),
  }
}

/** Empreinte des suggestions d'un bateau. */
export function boatContextHash(input: BoatSuggestionsInput, context: FingerprintContext): string {
  const { boat, maintenanceTasks, maintenanceEvents } = input
  const { today } = context

  return hash(
    {
      boat: [
        boat.name,
        boat.type,
        boat.propulsionType,
        boat.yearBuilt,
        boat.manufacturer,
        boat.model,
        boat.homePort,
        boat.navigationCategory,
      ],
      engines: boat.engines.map((engine) => [
        engine.kind,
        engine.brand,
        engine.model,
        resolveEngineStrokeType(engine),
        engine.fuel,
        hoursStep(engine.hours),
        engine.partsToReplace,
        engine.lowStockParts,
      ]),
      sails: boat.sails.map((sail) => [sail.sailType, sail.status]),
      rig: boat.rig ? [boat.rig.rigType, boat.rig.status] : null,
      safetyEquipment: boat.safetyEquipment.map((equipment) => {
        const expiry = equipment.effectiveExpiryDate ?? equipment.expiryDate
        return [equipment.equipmentType, equipment.status, expiry, dueDateTier(expiry, today)]
      }),
      genericEquipment: boat.genericEquipment.map((equipment) => [
        equipment.category,
        equipment.name,
        equipment.brand,
        equipment.status,
        equipment.purchasedAt,
      ]),
      openTasks: openTasksPart(maintenanceTasks, today, (task) => task.engineHours),
      events: maintenanceEvents.map((event) => [event.performedAt, event.title]),
    },
    context
  )
}

/** Empreinte des suggestions d'un moteur. */
export function engineContextHash(
  input: EngineSuggestionsInput,
  context: FingerprintContext
): string {
  const { engine, parts, maintenanceTasks, maintenanceEvents, catalogOperations } = input
  const { today } = context

  return hash(
    {
      engine: [
        engine.kind,
        engine.brand,
        engine.model,
        resolveEngineStrokeType(engine),
        engine.fuel,
        engine.powerHp,
        engine.manufacturedAt,
        engine.status,
        hoursStep(engine.hours),
        engine.installHours,
      ],
      parts: parts.map((part) => [
        part.designation,
        part.reference,
        part.wearState,
        // Le prompt n'écrit le stock que si le seuil d'alerte est connu aussi.
        part.stock !== null && part.minStockAlert !== null
          ? [part.stock, part.minStockAlert]
          : null,
        part.purchasedAt,
      ]),
      openTasks: openTasksPart(maintenanceTasks, today, () => engine.hours),
      events: maintenanceEvents.map((event) => [event.performedAt, event.title]),
      catalog: catalogOperations.map((operation) => [
        operation.label,
        operation.intervalMonths,
        operation.intervalEngineHours,
      ]),
    },
    context
  )
}

/** Empreinte de l'analyse de flotte. */
export function fleetContextHash(input: FleetAnalysisInput, context: FingerprintContext): string {
  const { boats, urgentMaintenance, stats, safetyCompliance } = input
  const { today } = context

  return hash(
    {
      boats: boats.map((boat) => [
        boat.name,
        boat.propulsionType,
        boat.enginesCount,
        boat.sailsCount,
        boat.hasRig,
        boat.openTasks,
        boat.overdueTasks,
        boat.lowStockParts.length,
        boat.lowStockParts.slice(0, FLEET_LOW_STOCK_PROMPT_LIMIT),
        boat.safety
          ? [
              boat.safety.blockingCount,
              boat.safety.warningCount,
              boat.safety.nextDueDate,
              dueDateTier(boat.safety.nextDueDate, today),
            ]
          : null,
      ]),
      urgentMaintenance: urgentMaintenance.map((row) => [
        row.boatName,
        row.title,
        row.kind,
        row.dueAt,
        dueDateTier(row.dueAt, today),
        row.dueEngineHours,
        dueHoursTier(row.dueEngineHours, row.currentEngineHours),
      ]),
      stats: [stats.boats, stats.engines, stats.sails, stats.rigs, stats.urgentMaintenance],
      safetyCompliance: [
        safetyCompliance.checked,
        safetyCompliance.compliant,
        safetyCompliance.withIssues,
        safetyCompliance.withoutZone,
      ],
    },
    context
  )
}
