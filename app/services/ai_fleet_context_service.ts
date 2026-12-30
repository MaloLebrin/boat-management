import { inject } from '@adonisjs/core'
import BoatEngine from '#models/boat_engine'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import type User from '#models/user'
import DashboardService from '#services/dashboard_service'
import { parisDay } from '#utils/paris_day'
import { isPartLow } from '#shared/helpers/inventory'
import { isDueDateOverdue } from '#shared/helpers/maintenance'
import type { FleetAnalysisInput } from '#shared/types/ai'

type FleetBoatSafety = FleetAnalysisInput['boats'][number]['safety']

/**
 * Contexte de l'analyse de flotte (`kind: 'fleet_analysis'`, #1345).
 *
 * Le tableau de bord ne donnait au modèle que des noms, des compteurs
 * d'équipements et les maintenances urgentes. S'y ajoutent, par bateau : les
 * tâches ouvertes et en retard, les pièces en stock bas et les écarts de
 * conformité Division 240 — de quoi désigner le bateau à traiter d'abord.
 *
 * L'analyse de flotte n'est jamais planifiée. Son empreinte (#1346) sert au
 * refresh manuel : les compteurs qui dépendent du jour (retards) la font bouger
 * quand une échéance se dépasse, pas chaque jour.
 */
@inject()
export default class AiFleetContextService {
  constructor(private dashboardService: DashboardService) {}

  /**
   * @param today date de référence ISO (tests), défaut = aujourd'hui
   */
  async buildFleetInput(user: User, today: string = parisDay()): Promise<FleetAnalysisInput> {
    const data = await this.dashboardService.getForUser(user)
    const { boatIds } = data

    const [compliance, engines, openTasks] = await Promise.all([
      // Pas de plafond d'affichage ici : chaque bateau en écart doit porter le sien.
      this.dashboardService.getSafetyCompliance(boatIds, { today, limit: boatIds.length }),
      boatIds.length === 0
        ? []
        : BoatEngine.query()
            .whereIn('boatId', boatIds)
            .select(['id', 'boatId', 'hours'])
            .preload('parts', (query) =>
              query
                .select([
                  'id',
                  'boatEngineId',
                  'designation',
                  'stock',
                  'minStockAlert',
                  'inventoryItemId',
                ])
                .preload('inventoryItem', (item) => item.select(['id', 'quantity', 'minQuantity']))
                .orderBy('id', 'asc')
            )
            .orderBy('id', 'asc'),
      boatIds.length === 0
        ? []
        : BoatMaintenanceTask.query()
            .whereIn('boatId', boatIds)
            .where('status', 'open')
            .select(['id', 'boatId', 'boatEngineId', 'dueAt', 'dueEngineHours']),
    ])

    const engineHours = new Map(engines.map((engine) => [engine.id, engine.hours]))

    const lowStockByBoat = new Map<number, string[]>()
    for (const engine of engines) {
      const low = engine.parts
        .filter((part) => isPartLow(part, part.inventoryItem))
        .map((part) => part.designation)
      if (low.length === 0) continue
      lowStockByBoat.set(engine.boatId, [...(lowStockByBoat.get(engine.boatId) ?? []), ...low])
    }

    const tasksByBoat = new Map<number, { open: number; overdue: number }>()
    for (const task of openTasks) {
      const counts = tasksByBoat.get(task.boatId) ?? { open: 0, overdue: 0 }
      counts.open++
      if (isOverdue(task, engineHours, today)) counts.overdue++
      tasksByBoat.set(task.boatId, counts)
    }

    const safetyByBoat = new Map<number, FleetBoatSafety>(
      compliance.items.map((item) => [
        item.boatId,
        {
          blockingCount: item.blockingCount,
          warningCount: item.warningCount,
          nextDueDate: item.nextDueDate,
        },
      ])
    )

    return {
      boats: data.boats.map((boat) => ({
        name: boat.name,
        propulsionType: boat.propulsionType,
        enginesCount: boat.enginesCount,
        sailsCount: boat.sailsCount,
        hasRig: boat.hasRig,
        openTasks: tasksByBoat.get(boat.id)?.open ?? 0,
        overdueTasks: tasksByBoat.get(boat.id)?.overdue ?? 0,
        lowStockParts: lowStockByBoat.get(boat.id) ?? [],
        safety: safetyByBoat.get(boat.id) ?? null,
      })),
      urgentMaintenance: data.urgentMaintenance.map((row) => ({
        boatName: row.boatName,
        title: row.title,
        kind: row.kind,
        dueAt: row.dueAt,
        dueEngineHours: row.dueEngineHours,
        currentEngineHours: row.currentEngineHours,
      })),
      stats: {
        boats: data.stats.boats,
        engines: data.stats.engines,
        sails: data.stats.sails,
        rigs: data.stats.rigs,
        urgentMaintenance: data.stats.urgentMaintenance,
      },
      safetyCompliance: {
        checked: compliance.checked,
        compliant: compliance.compliant,
        withIssues: compliance.withIssues,
        withoutZone: compliance.withoutZone,
      },
    }
  }
}

/** En retard : date dépassée, ou compteur du moteur visé arrivé à l'échéance. */
function isOverdue(
  task: BoatMaintenanceTask,
  engineHours: Map<number, number | null>,
  today: string
): boolean {
  if (task.dueAt && isDueDateOverdue(task.dueAt.toISODate()!, today)) return true
  if (task.dueEngineHours === null || task.boatEngineId === null) return false
  const current = engineHours.get(task.boatEngineId) ?? null
  return current !== null && current >= task.dueEngineHours
}
