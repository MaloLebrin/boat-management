import BoatEngine from '#models/boat_engine'
import type User from '#models/user'
import BoatListService from '#services/boat_list_service'
import CrewService from '#services/crew_service'
import CrewPlanningService from '#services/crew_planning_service'
import ObjectTagService from '#services/object_tag_service'
import PlanningService from '#services/planning_service'
import { engineLabelWithStroke } from '#shared/helpers/engine_stroke'
import {
  ASSISTANT_DIGEST_MAX_TASKS,
  ASSISTANT_ROSTER_MAX_BOATS,
  ASSISTANT_TAG_CATALOGUE_MAX_CHARS,
  ASSISTANT_TAG_CATALOGUE_MAX_TAGS,
  type AssistantFleetRoster,
} from '#shared/types/assistant'
import type { AiSuggestionLocale } from '#shared/types/ai'
import type { PlanningTask } from '#shared/types/planning'
import { inject } from '@adonisjs/core'

/** Longueur max d'une ligne injectée dans le prompt (budget de tokens). */
const MAX_LINE_LENGTH = 120

/** Horizon de l'équipage injecté (#883), en jours. */
const UPCOMING_CREW_DAYS = 14
/** Lignes d'équipage injectées : un week-end chargé dépasse vite cinq lignes. */
const UPCOMING_CREW_MAX_LINES = 12

/**
 * Contexte flotte injecté dans le prompt système du copilote FleetAi.
 *
 * Reconstruit à chaque tour (jamais stocké) : les réponses restent fraîches.
 * Trois blocs, tous bornés pour tenir le budget de tokens :
 * - le roster (bateaux + moteurs avec leurs ids) — il sert aussi de référentiel
 *   de validation des ids rendus par le modèle (anti-hallucination) ;
 * - le digest planning (tâches en retard / bientôt dues) et les certifications
 *   d'équipage à renouveler (#882), et l'équipage des réservations des
 *   deux prochaines semaines (#883) ;
 * - les noms du catalogue de tags (#1330).
 */
@inject()
export default class AssistantContextService {
  constructor(
    private boatListService: BoatListService,
    private planningService: PlanningService,
    private crewService: CrewService,
    private crewPlanningService: CrewPlanningService,
    private objectTagService: ObjectTagService
  ) {}

  /**
   * Noms du catalogue de tags (#1330), par ordre alphabétique, bornés en nombre
   * et en longueur. `null` sans tag ou flag `tags` coupé : pas de section.
   */
  async buildTagLine(user: User, locale: AiSuggestionLocale): Promise<string | null> {
    if (user.organizationId === null) return null
    const tags = await this.objectTagService.options(user.organizationId)
    if (tags.length === 0) return null

    const names: string[] = []
    let length = 0
    for (const tag of tags.slice(0, ASSISTANT_TAG_CATALOGUE_MAX_TAGS)) {
      const name = JSON.stringify(tag.name)
      length += name.length + 2
      if (length > ASSISTANT_TAG_CATALOGUE_MAX_CHARS) break
      names.push(name)
    }

    const line = names.join(', ')
    const hidden = tags.length - names.length
    if (hidden === 0) return line
    // eslint-disable-next-line no-restricted-syntax -- fragment de prompt destiné au modèle, jamais affiché
    return locale === 'fr'
      ? `${line} (liste tronquée : ${hidden} autres tags existent)`
      : `${line} (truncated list: ${hidden} more tags exist)`
  }

  /** Roster complet de l'org — la troncature ne s'applique qu'à l'affichage prompt. */
  async buildFleetRoster(user: User): Promise<AssistantFleetRoster> {
    const boats = await this.boatListService.listNamesForOrg(user)
    const boatIds = boats.map((b) => b.id)

    const engines = boatIds.length
      ? await BoatEngine.query()
          .whereIn('boatId', boatIds)
          .select(['id', 'boatId', 'brand', 'model', 'strokeType', 'family', 'fuel', 'kind'])
          .orderBy('id', 'asc')
      : []

    const enginesByBoat = new Map<number, { id: number; label: string }[]>()
    for (const engine of engines) {
      const baseLabel = [engine.brand, engine.model].filter(Boolean).join(' ') || `#${engine.id}`
      const label = engineLabelWithStroke(baseLabel, engine)
      const list = enginesByBoat.get(engine.boatId) ?? []
      list.push({ id: engine.id, label })
      enginesByBoat.set(engine.boatId, list)
    }

    return {
      boats: boats.map((boat) => ({
        id: boat.id,
        name: boat.name,
        engines: enginesByBoat.get(boat.id) ?? [],
      })),
      truncated: boats.length > ASSISTANT_ROSTER_MAX_BOATS,
    }
  }

  /** Lignes du roster pour le prompt — bornées à `ASSISTANT_ROSTER_MAX_BOATS`. */
  rosterLines(roster: AssistantFleetRoster): string {
    return roster.boats
      .slice(0, ASSISTANT_ROSTER_MAX_BOATS)
      .map((boat) => {
        const engines = boat.engines.map((e) => `#${e.id} ${e.label}`).join(', ')
        const line = engines
          ? `- #${boat.id} ${boat.name} | moteurs: ${engines}`
          : `- #${boat.id} ${boat.name}`
        return line.slice(0, MAX_LINE_LENGTH)
      })
      .join('\n')
  }

  /** Digest planning : compteurs + top N en retard + top N bientôt dues. */
  async buildFleetDigestLines(user: User, locale: AiSuggestionLocale): Promise<string> {
    const planning = await this.planningService.getPlanningForOrg(user)
    // eslint-disable-next-line no-restricted-syntax -- fragment de prompt destiné au modèle, jamais affiché
    const fr = locale === 'fr'

    const lines: string[] = [
      fr
        ? `Tâches ouvertes : ${planning.tasks.length} (en retard : ${planning.overdueTasks.length}, bientôt dues : ${planning.soonTasks.length})`
        : `Open tasks: ${planning.tasks.length} (overdue: ${planning.overdueTasks.length}, due soon: ${planning.soonTasks.length})`,
    ]

    const pushTasks = (header: string, tasks: PlanningTask[]) => {
      if (tasks.length === 0) return
      lines.push(header)
      for (const task of tasks.slice(0, ASSISTANT_DIGEST_MAX_TASKS)) {
        const due =
          task.kind === 'hours'
            ? `${task.dueEngineHours ?? '?'} h`
            : (task.dueAt ?? (fr ? 'sans date' : 'no date'))
        // Responsable (#868) : l'assistant peut répondre « qui s'en occupe ».
        const assignee = task.assignee ? ` → ${task.assignee.fullName}` : ''
        lines.push(
          `- ${task.boatName} : ${task.title} (${due})${assignee}`.slice(0, MAX_LINE_LENGTH)
        )
      }
    }

    pushTasks(fr ? 'En retard :' : 'Overdue:', planning.overdueTasks)
    pushTasks(fr ? 'Bientôt dues :' : 'Due soon:', planning.soonTasks)
    // « Qu'est-ce que je dois faire cette semaine ? » (#868) : les tâches
    // confiées à l'utilisateur qui pose la question, les plus proches d'abord.
    pushTasks(
      fr ? "Confiées à l'utilisateur :" : 'Assigned to the user:',
      planning.tasks.filter((task) => task.assignee?.id === user.id)
    )

    // « Qui peut skipper samedi ? » (#882) : les certifications échues ou qui
    // expirent dans les 60 jours, pour qui a accès à la liste d'équipage.
    if (user.organizationId && (await user.hasPermission(user.organizationId, 'crew.create'))) {
      const alerts = await this.crewService.listCertificationAlerts(user.organizationId)
      if (alerts.length > 0) {
        lines.push(
          fr
            ? "Certifications d'équipage expirées ou à renouveler sous 60 jours :"
            : 'Crew certifications expired or expiring within 60 days:'
        )
        for (const alert of alerts.slice(0, ASSISTANT_DIGEST_MAX_TASKS)) {
          const state =
            alert.status === 'expired'
              ? fr
                ? `expirée depuis le ${alert.expiresAt}`
                : `expired since ${alert.expiresAt}`
              : fr
                ? `expire le ${alert.expiresAt}`
                : `expires on ${alert.expiresAt}`
          lines.push(
            `- ${alert.crewMemberName} : ${alert.type} (${state})`.slice(0, MAX_LINE_LENGTH)
          )
        }
      }

      // « Qui skippe le catamaran samedi ? » (#883) : l'équipage affecté aux
      // réservations des deux prochaines semaines.
      const upcoming = await this.crewPlanningService.listUpcoming(
        user.organizationId,
        UPCOMING_CREW_DAYS
      )
      if (upcoming.length > 0) {
        lines.push(
          fr
            ? 'Équipage des réservations des 14 prochains jours (début → fin) :'
            : 'Crew on reservations in the next 14 days (start → end):'
        )
        for (const a of upcoming.slice(0, UPCOMING_CREW_MAX_LINES)) {
          lines.push(
            `- ${a.startsAt.slice(0, 16)} → ${a.endsAt.slice(0, 16)} ${a.boatName} (${a.clientName}) : ${a.crewMemberName} [${a.role}]`.slice(
              0,
              MAX_LINE_LENGTH
            )
          )
        }
      }
    }

    return lines.join('\n')
  }
}
