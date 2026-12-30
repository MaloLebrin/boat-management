import { ENGINE_STROKE_SHORT_LABELS, resolveEngineStrokeType } from '#shared/helpers/engine_stroke'
import {
  describeDueDate,
  describeDueHours,
  describePastDate,
  parenthesized,
  selectTasksForPrompt,
} from '#ai/prompts/deadlines'
import type { AiSuggestionLocale, EngineSuggestionsInput } from '#shared/types/ai'

/**
 * Prompt des suggestions IA d'un moteur (`kind: 'engine_suggestions'`).
 *
 * Même contrat de sortie que les suggestions bateau (objet `{suggestions:[{text}]}`,
 * cf. `buildSystemPrompt` de `suggestions_prompt.ts`, réutilisé tel quel) : seul
 * le message utilisateur change — identité et heures du moteur, pièces (usure,
 * stock, achat), tâches et derniers événements du moteur, intervalles du
 * catalogue d'opérations standard de sa famille (#581).
 *
 * Retards et marges des tâches (jours, heures moteur) sont calculés ici à
 * partir de la date du jour passée en paramètre (#1345) — jamais dans l'input,
 * dont l'empreinte doit rester stable d'un jour à l'autre.
 *
 * Builder pur (aucune dépendance Adonis) — les labels du catalogue arrivent
 * déjà localisés dans l'input (`AiSuggestionContextService`).
 */

interface EnginePromptLabels {
  noneMasculine: string
  noneFeminine: string
  unknownFuel: string
  hours: (hours: number, sinceInstall: number | null) => string
  unknownHours: string
  wear: string
  stock: (stock: number, min: number) => string
  purchasedOn: string
  dueDate: string
  dueHours: (hours: number) => string
  today: string
  moreOpenTasks: (count: number) => string
  every: (months: number | null, engineHours: number | null) => string
  colon: string
}

const LABELS: Record<AiSuggestionLocale, EnginePromptLabels> = {
  fr: {
    noneMasculine: 'Aucun',
    noneFeminine: 'Aucune',
    unknownFuel: 'carburant inconnu',
    hours: (hours, sinceInstall) =>
      sinceInstall === null ? `${hours}h` : `${hours}h (${sinceInstall}h depuis l'installation)`,
    unknownHours: 'heures inconnues',
    wear: 'usure',
    stock: (stock, min) => `stock ${stock} (seuil ${min})`,
    purchasedOn: 'achetée le',
    dueDate: 'échéance',
    dueHours: (hours) => `à ${hours}h`,
    today: 'Date du jour',
    moreOpenTasks: (count) => `… et ${count} autre(s) tâche(s) ouverte(s)`,
    every: (months, engineHours) => {
      const intervals: string[] = []
      if (months !== null) intervals.push(`tous les ${months} mois`)
      if (engineHours !== null) intervals.push(`toutes les ${engineHours}h`)
      return intervals.join(' / ')
    },
    colon: ' : ',
  },
  en: {
    noneMasculine: 'None',
    noneFeminine: 'None',
    unknownFuel: 'unknown fuel',
    hours: (hours, sinceInstall) =>
      sinceInstall === null ? `${hours}h` : `${hours}h (${sinceInstall}h since installation)`,
    unknownHours: 'unknown hours',
    wear: 'wear',
    stock: (stock, min) => `stock ${stock} (threshold ${min})`,
    purchasedOn: 'purchased on',
    dueDate: 'due',
    dueHours: (hours) => `at ${hours}h`,
    today: "Today's date",
    moreOpenTasks: (count) => `… and ${count} more open task(s)`,
    every: (months, engineHours) => {
      const intervals: string[] = []
      if (months !== null) intervals.push(`every ${months} months`)
      if (engineHours !== null) intervals.push(`every ${engineHours}h`)
      return intervals.join(' / ')
    },
    colon: ': ',
  },
}

export function buildEngineSuggestionsUserMessage(
  input: EngineSuggestionsInput,
  locale: AiSuggestionLocale,
  today: string
): string {
  const { engine, parts, maintenanceTasks, maintenanceEvents, catalogOperations } = input
  const l = LABELS[locale]

  const strokeType = resolveEngineStrokeType(engine)
  const strokeSuffix = strokeType ? ` ${ENGINE_STROKE_SHORT_LABELS[strokeType]}` : ''

  const hoursInfo =
    engine.hours === null
      ? l.unknownHours
      : l.hours(
          engine.hours,
          engine.installHours === null ? null : engine.hours - engine.installHours
        )

  const partsList =
    parts.length > 0
      ? parts
          .map((part) => {
            const details: string[] = []
            if (part.wearState) details.push(`${l.wear}${l.colon}${part.wearState}`)
            if (part.stock !== null && part.minStockAlert !== null) {
              details.push(l.stock(part.stock, part.minStockAlert))
            }
            if (part.purchasedAt) details.push(`${l.purchasedOn} ${part.purchasedAt}`)
            const reference = part.reference ? ` (${part.reference})` : ''
            return `- ${part.designation}${reference}${details.length > 0 ? ` — ${details.join(', ')}` : ''}`
          })
          .join('\n')
      : l.noneFeminine

  const openTasks = maintenanceTasks.filter((task) => task.status === 'open')
  const { listed, omitted } = selectTasksForPrompt(openTasks, today, () => engine.hours)
  const tasksLines = listed.map((task) => {
    const due: string[] = []
    if (task.dueAt) {
      due.push(
        `${l.dueDate} ${task.dueAt}${parenthesized(describeDueDate(task.dueAt, today, locale))}`
      )
    }
    if (task.dueEngineHours !== null) {
      due.push(
        `${l.dueHours(task.dueEngineHours)}${parenthesized(describeDueHours(task.dueEngineHours, engine.hours, locale))}`
      )
    }
    return `- ${task.title}${due.length > 0 ? ` — ${due.join(', ')}` : ''}`
  })
  if (omitted > 0) tasksLines.push(l.moreOpenTasks(omitted))
  const tasksList = tasksLines.length > 0 ? tasksLines.join('\n') : l.noneFeminine

  const eventsList =
    maintenanceEvents.length > 0
      ? maintenanceEvents
          .map(
            (event) =>
              `- ${event.performedAt}${parenthesized(describePastDate(event.performedAt, today, locale))}${l.colon}${event.title}`
          )
          .join('\n')
      : l.noneMasculine

  const catalogList =
    catalogOperations.length > 0
      ? catalogOperations
          .map(
            (operation) =>
              `- ${operation.label}${l.colon}${l.every(operation.intervalMonths, operation.intervalEngineHours)}`
          )
          .join('\n')
      : l.noneFeminine

  if (locale === 'en') {
    return `Analyze this boat engine and report the maintenance actions its data justifies:

${l.today}: ${today}

Engine: ${engine.kind} ${engine.brand ?? ''} ${engine.model ?? ''}${strokeSuffix} (${engine.fuel ?? l.unknownFuel}${engine.powerHp !== null ? `, ${engine.powerHp}hp` : ''}${engine.manufacturedAt ? `, installed on ${engine.manufacturedAt}` : ''})
Status: ${engine.status}, Hours: ${hoursInfo}

Parts:
${partsList}

Open maintenance tasks (already planned):
${tasksList}

Latest maintenance operations (5 max):
${eventsList}

Standard maintenance intervals for this engine family:
${catalogList}`
  }

  return `Analyse ce moteur de bateau et signale les actions de maintenance que ses données justifient :

${l.today} : ${today}

Moteur : ${engine.kind} ${engine.brand ?? ''} ${engine.model ?? ''}${strokeSuffix} (${engine.fuel ?? l.unknownFuel}${engine.powerHp !== null ? `, ${engine.powerHp}ch` : ''}${engine.manufacturedAt ? `, installé le ${engine.manufacturedAt}` : ''})
Statut : ${engine.status}, Heures : ${hoursInfo}

Pièces :
${partsList}

Tâches de maintenance ouvertes (déjà planifiées) :
${tasksList}

Dernières maintenances (5 max) :
${eventsList}

Intervalles d'entretien standard pour cette famille de moteur :
${catalogList}`
}
