import { ENGINE_STROKE_SHORT_LABELS, resolveEngineStrokeType } from '#shared/helpers/engine_stroke'
import { extractLlmJsonArray, extractLlmJsonObject } from '#ai/llm_output'
import {
  describeDueDate,
  describeDueHours,
  describePastDate,
  parenthesized,
  selectTasksForPrompt,
} from '#ai/prompts/deadlines'
import { AiInvalidResponseError } from '#exceptions/ai_errors'
import type {
  AiSuggestion,
  AiSuggestionLocale,
  BoatSuggestionsInput,
  FleetAnalysisInput,
} from '#shared/types/ai'
import { aiSuggestionValidator } from '#validators/ai_output'

/**
 * Prompts localisés des suggestions IA (#460).
 *
 * Le prompt système ET le message utilisateur sont construits dans la langue de
 * l'utilisateur : un prompt entièrement français produit des suggestions
 * françaises même quand la consigne finale demande de l'anglais. Les deux
 * doivent donc basculer ensemble.
 *
 * Builders purs (aucune dépendance Adonis) pour rester testables sans conteneur
 * ni base de données.
 *
 * La date du jour (#1345) est un paramètre des builders : elle sert à écrire
 * les retards et marges à côté des dates brutes, sans entrer dans l'input ni
 * donc dans son empreinte.
 */

/** Pièces en stock bas nommées par bateau dans le prompt de flotte. */
export const FLEET_LOW_STOCK_PROMPT_LIMIT = 5

const WHAT = 'Suggestions response'

const SYSTEM_PROMPTS: Record<AiSuggestionLocale, string> = {
  fr: `Tu es un expert en maintenance marine pour une application de gestion de flotte.
Réponds UNIQUEMENT avec un objet JSON valide, qui a une seule clé "suggestions" : un tableau d'objets. Chaque objet a une seule clé "text" contenant une suggestion courte et concrète rédigée en français (maximum 120 caractères).
Rédige toutes les suggestions en français, quelle que soit la langue des données fournies.
Retourne au plus 5 suggestions, de la plus urgente à la moins urgente. Chaque suggestion s'appuie sur une donnée fournie (échéance, heures moteur, usure, stock, péremption) : n'invente rien et ne donne aucun conseil générique.
Les retards et les marges sont déjà calculés à partir de la date du jour (« en retard de 12 j », « reste 40h ») : reprends-les tels quels, ne les recalcule pas.
Ne propose pas une action déjà couverte par une tâche ouverte ; tu peux seulement signaler une tâche ouverte en retard ou proche de son échéance.
Si rien ne mérite d'être signalé, réponds {"suggestions":[]} : une liste vide est une réponse valide.
N'inclus aucun texte en dehors de l'objet JSON.
Format : {"suggestions":[{"text":"<action concrète> — <donnée fournie qui la justifie>"}]}`,
  en: `You are a marine maintenance expert working on a fleet management application.
Reply ONLY with a valid JSON object holding a single "suggestions" key: an array of objects. Each object has a single "text" key holding a short, concrete suggestion written in English (120 characters max).
Write every suggestion in English, whatever the language of the data provided.
Return at most 5 suggestions, from the most urgent to the least urgent. Each suggestion relies on a piece of data provided (due date, engine hours, wear, stock, expiry): do not invent anything and give no generic advice.
Delays and margins are already computed from today's date ("12 d overdue", "40h left"): reuse them as given, do not recompute them.
Do not suggest an action already covered by an open task; you may only point out an open task that is overdue or close to its due date.
If nothing is worth reporting, reply {"suggestions":[]}: an empty list is a valid answer.
Do not include any text outside the JSON object.
Format: {"suggestions":[{"text":"<concrete action> — <provided data that justifies it>"}]}`,
}

interface PromptLabels {
  /** « Aucun » — listes au masculin (moteurs, gréement, équipements, événements) */
  noneMasculine: string
  /** « Aucune » — listes au féminin (voiles, maintenances) */
  noneFeminine: string
  unknownType: string
  unknownFuel: string
  unknownYear: string
  unknownPropulsion: string
  unknownPort: string
  unknownCategory: string
  engines: string
  sails: string
  rig: string
  rigs: string
  boats: string
  dueDate: string
  currentHours: (current: number | null, due: number | null) => string
  expiresOn: string
  partsToReplace: string
  lowStock: string
  purchasedOn: string
  today: string
  dueHours: (hours: number) => string
  moreOpenTasks: (count: number) => string
  fleetTasks: (open: number, overdue: number) => string
  safetyIssues: (blocking: number, warnings: number) => string
  nextDue: string
  safetyCompliance: (stats: FleetAnalysisInput['safetyCompliance']) => string
  /** Séparateur des puces : le français insère une espace insécable avant le « : » */
  colon: string
}

const LABELS: Record<AiSuggestionLocale, PromptLabels> = {
  fr: {
    noneMasculine: 'Aucun',
    noneFeminine: 'Aucune',
    unknownType: 'type inconnu',
    unknownFuel: 'carburant inconnu',
    unknownYear: 'année inconnue',
    unknownPropulsion: 'inconnue',
    unknownPort: 'inconnu',
    unknownCategory: 'inconnue',
    engines: 'moteur(s)',
    sails: 'voile(s)',
    rig: 'gréement',
    rigs: 'gréement(s)',
    boats: 'bateau(x)',
    dueDate: "date d'échéance",
    currentHours: (current, due) => `${current}h actuelles / ${due}h requises`,
    expiresOn: 'expire',
    partsToReplace: 'pièces à remplacer',
    lowStock: 'stock bas',
    purchasedOn: 'acheté le',
    today: 'Date du jour',
    dueHours: (hours) => `à ${hours}h`,
    moreOpenTasks: (count) => `… et ${count} autre(s) tâche(s) ouverte(s)`,
    fleetTasks: (open, overdue) => `${open} tâche(s) ouverte(s) dont ${overdue} en retard`,
    safetyIssues: (blocking, warnings) =>
      `sécurité : ${blocking} écart(s) bloquant(s), ${warnings} alerte(s)`,
    nextDue: 'prochaine échéance',
    safetyCompliance: (stats) =>
      `${stats.checked} bateau(x) contrôlé(s), ${stats.compliant} conforme(s), ${stats.withIssues} avec écarts, ${stats.withoutZone} sans zone d'armement (non contrôlé)`,
    colon: ' : ',
  },
  en: {
    noneMasculine: 'None',
    noneFeminine: 'None',
    unknownType: 'unknown type',
    unknownFuel: 'unknown fuel',
    unknownYear: 'unknown year',
    unknownPropulsion: 'unknown',
    unknownPort: 'unknown',
    unknownCategory: 'unknown',
    engines: 'engine(s)',
    sails: 'sail(s)',
    rig: 'rig',
    rigs: 'rig(s)',
    boats: 'boat(s)',
    dueDate: 'due date',
    currentHours: (current, due) => `${current}h logged / ${due}h required`,
    expiresOn: 'expires',
    partsToReplace: 'parts to replace',
    lowStock: 'low stock',
    purchasedOn: 'purchased on',
    today: "Today's date",
    dueHours: (hours) => `at ${hours}h`,
    moreOpenTasks: (count) => `… and ${count} more open task(s)`,
    fleetTasks: (open, overdue) => `${open} open task(s), ${overdue} of them overdue`,
    safetyIssues: (blocking, warnings) =>
      `safety: ${blocking} blocking gap(s), ${warnings} warning(s)`,
    nextDue: 'next due date',
    safetyCompliance: (stats) =>
      `${stats.checked} boat(s) checked, ${stats.compliant} compliant, ${stats.withIssues} with gaps, ${stats.withoutZone} without an armament zone (not checked)`,
    colon: ': ',
  },
}

export function buildSystemPrompt(locale: AiSuggestionLocale): string {
  return SYSTEM_PROMPTS[locale]
}

export function buildFleetUserMessage(
  input: FleetAnalysisInput,
  locale: AiSuggestionLocale,
  today: string
): string {
  const { boats, urgentMaintenance, stats, safetyCompliance } = input
  const l = LABELS[locale]

  const boatsList = boats
    .map((b) => {
      const signals: string[] = []
      if (b.openTasks > 0) signals.push(l.fleetTasks(b.openTasks, b.overdueTasks))
      if (b.lowStockParts.length > 0) {
        const named = b.lowStockParts.slice(0, FLEET_LOW_STOCK_PROMPT_LIMIT)
        const more = b.lowStockParts.length - named.length
        signals.push(`${l.lowStock}${l.colon}${named.join(', ')}${more > 0 ? ` (+${more})` : ''}`)
      }
      if (b.safety) {
        const nextDue = b.safety.nextDueDate
          ? `, ${l.nextDue} ${b.safety.nextDueDate}${parenthesized(describeDueDate(b.safety.nextDueDate, today, locale))}`
          : ''
        signals.push(`${l.safetyIssues(b.safety.blockingCount, b.safety.warningCount)}${nextDue}`)
      }
      return `- ${b.name} (${b.propulsionType ?? l.unknownType})${l.colon}${b.enginesCount} ${l.engines}, ${b.sailsCount} ${l.sails}${b.hasRig ? `, ${l.rig}` : ''}${signals.length > 0 ? ` — ${signals.join(' ; ')}` : ''}`
    })
    .join('\n')

  let urgentList = l.noneFeminine
  if (urgentMaintenance.length > 0) {
    urgentList = urgentMaintenance
      .map((m) => {
        if (m.kind === 'date') {
          const delay = m.dueAt ? parenthesized(describeDueDate(m.dueAt, today, locale)) : ''
          return `- ${m.boatName}${l.colon}${m.title} — ${l.dueDate} ${m.dueAt}${delay}`
        }
        const margin =
          m.dueEngineHours === null
            ? ''
            : parenthesized(describeDueHours(m.dueEngineHours, m.currentEngineHours, locale))
        return `- ${m.boatName}${l.colon}${m.title} — ${l.currentHours(m.currentEngineHours, m.dueEngineHours)}${margin}`
      })
      .join('\n')
  }

  if (locale === 'en') {
    return `Analyze this fleet of boats and report what deserves attention first:

${l.today}: ${today}

Statistics: ${stats.boats} ${l.boats}, ${stats.engines} ${l.engines}, ${stats.sails} ${l.sails}, ${stats.rigs} ${l.rigs}
Urgent maintenance: ${stats.urgentMaintenance}
Safety compliance: ${l.safetyCompliance(safetyCompliance)}

Boats:
${boatsList}

Urgent maintenance (open tasks, already planned):
${urgentList}`
  }

  return `Analyse cette flotte de bateaux et signale ce qui mérite d'être traité en priorité :

${l.today} : ${today}

Statistiques : ${stats.boats} ${l.boats}, ${stats.engines} ${l.engines}, ${stats.sails} ${l.sails}, ${stats.rigs} ${l.rigs}
Maintenances urgentes : ${stats.urgentMaintenance}
Conformité sécurité : ${l.safetyCompliance(safetyCompliance)}

Bateaux :
${boatsList}

Maintenances urgentes (tâches ouvertes, déjà planifiées) :
${urgentList}`
}

export function buildBoatUserMessage(
  input: BoatSuggestionsInput,
  locale: AiSuggestionLocale,
  today: string
): string {
  const { boat, maintenanceTasks, maintenanceEvents } = input
  const l = LABELS[locale]

  const enginesList =
    boat.engines.length > 0
      ? boat.engines
          .map((e) => {
            const alerts: string[] = []
            if (e.partsToReplace.length > 0) {
              alerts.push(`${l.partsToReplace}${l.colon}${e.partsToReplace.join(', ')}`)
            }
            if (e.lowStockParts.length > 0) {
              alerts.push(`${l.lowStock}${l.colon}${e.lowStockParts.join(', ')}`)
            }
            const strokeType = resolveEngineStrokeType(e)
            const strokeSuffix = strokeType ? ` ${ENGINE_STROKE_SHORT_LABELS[strokeType]}` : ''
            return `- ${e.kind} ${e.brand ?? ''} ${e.model ?? ''}${strokeSuffix} (${e.fuel ?? l.unknownFuel}, ${e.hours ?? '?'}h)${alerts.length > 0 ? ` — ${alerts.join(' ; ')}` : ''}`
          })
          .join('\n')
      : l.noneMasculine

  const sailsList =
    boat.sails.length > 0
      ? boat.sails.map((s) => `- ${s.sailType} (${s.status})`).join('\n')
      : l.noneFeminine

  const rigInfo = boat.rig ? `${boat.rig.rigType} (${boat.rig.status})` : l.noneMasculine

  // L'expiration effective (#582) couvre aussi les équipements sans date
  // saisie mais datables par leur durée de vie Division 240.
  const safetyList =
    boat.safetyEquipment.length > 0
      ? boat.safetyEquipment
          .map((eq) => {
            const expiry = eq.effectiveExpiryDate ?? eq.expiryDate
            const delay = expiry ? parenthesized(describeDueDate(expiry, today, locale)) : ''
            return `- ${eq.equipmentType} (${eq.status})${expiry ? ` — ${l.expiresOn} ${expiry}${delay}` : ''}`
          })
          .join('\n')
      : l.noneMasculine

  const genericEquipmentList =
    boat.genericEquipment.length > 0
      ? boat.genericEquipment
          .map(
            (eq) =>
              `- ${eq.category}: ${eq.name}${eq.brand ? ` ${eq.brand}` : ''} (${eq.status})${eq.purchasedAt ? ` — ${l.purchasedOn} ${eq.purchasedAt}` : ''}`
          )
          .join('\n')
      : l.noneMasculine

  // Titres et échéances des tâches ouvertes (#1345) : un simple compteur
  // laissait le modèle reproposer ce qui est déjà planifié.
  const openTasks = maintenanceTasks.filter((t) => t.status === 'open')
  const { listed: listedTasks, omitted } = selectTasksForPrompt(
    openTasks,
    today,
    (task) => task.engineHours
  )
  const tasksLines = listedTasks.map((task) => {
    const due: string[] = []
    if (task.dueAt) {
      due.push(
        `${l.dueDate} ${task.dueAt}${parenthesized(describeDueDate(task.dueAt, today, locale))}`
      )
    }
    if (task.dueEngineHours !== null) {
      due.push(
        `${l.dueHours(task.dueEngineHours)}${parenthesized(describeDueHours(task.dueEngineHours, task.engineHours, locale))}`
      )
    }
    return `- ${task.title}${due.length > 0 ? ` — ${due.join(', ')}` : ''}`
  })
  if (omitted > 0) tasksLines.push(l.moreOpenTasks(omitted))
  const tasksList = tasksLines.length > 0 ? tasksLines.join('\n') : l.noneFeminine

  const recentEvents = maintenanceEvents.slice(0, 5)
  const eventsList =
    recentEvents.length > 0
      ? recentEvents
          .map(
            (ev) =>
              `- ${ev.performedAt}${parenthesized(describePastDate(ev.performedAt, today, locale))}${l.colon}${ev.title}`
          )
          .join('\n')
      : l.noneFeminine

  if (locale === 'en') {
    return `Analyze this boat and report the maintenance actions its data justifies:

${l.today}: ${today}

Boat: ${boat.name} (${boat.manufacturer ?? ''} ${boat.model ?? ''}, ${boat.yearBuilt ?? l.unknownYear})
Type: ${boat.type ?? l.unknownType}, Propulsion: ${boat.propulsionType ?? l.unknownPropulsion}
Home port: ${boat.homePort ?? l.unknownPort}, Category: ${boat.navigationCategory ?? l.unknownCategory}

Engines:
${enginesList}

Sails:
${sailsList}

Rig: ${rigInfo}

Safety equipment:
${safetyList}

Other equipment:
${genericEquipmentList}

Open tasks: ${openTasks.length} (already planned)
${tasksList}

Latest maintenance operations (5 max):
${eventsList}`
  }

  return `Analyse ce bateau et signale les actions de maintenance que ses données justifient :

${l.today} : ${today}

Bateau : ${boat.name} (${boat.manufacturer ?? ''} ${boat.model ?? ''}, ${boat.yearBuilt ?? l.unknownYear})
Type : ${boat.type ?? l.unknownType}, Propulsion : ${boat.propulsionType ?? l.unknownPropulsion}
Port d'attache : ${boat.homePort ?? l.unknownPort}, Catégorie : ${boat.navigationCategory ?? l.unknownCategory}

Moteurs :
${enginesList}

Voiles :
${sailsList}

Gréement : ${rigInfo}

Équipements sécurité :
${safetyList}

Autres équipements :
${genericEquipmentList}

Tâches ouvertes : ${openTasks.length} (déjà planifiées)
${tasksList}

Dernières maintenances (5 max) :
${eventsList}`
}

const CORRECTIVE_MESSAGES: Record<AiSuggestionLocale, string> = {
  fr: 'Ta réponse est inexploitable. Réponds uniquement par l\'objet JSON demandé — {"suggestions":[{"text":"…"}]} — sans aucun texte autour. Garde le même contenu : ne corrige que le format.',
  en: 'Your answer cannot be used. Reply only with the requested JSON object — {"suggestions":[{"text":"…"}]} — with no text around it. Keep the same content: fix the format only.',
}

/**
 * Message de la relance corrective (#1344), dans la langue du prompt. Il ne
 * rappelle pas la liste vide : après une sortie ratée, elle servirait
 * d'échappatoire et serait enregistrée comme un vrai « rien à signaler ».
 */
export function buildSuggestionsCorrectiveMessage(locale: AiSuggestionLocale): string {
  return CORRECTIVE_MESSAGES[locale]
}

/**
 * Entrées brutes de la réponse. `declaredEmpty` : le modèle a rendu l'objet
 * demandé avec un tableau `suggestions` vide — « rien à signaler » (#1345).
 * Hors de ce cas : le tableau `suggestions` de l'objet, ou — tolérance au petit
 * modèle et à l'ancien contrat — un tableau nu.
 */
function extractSuggestionItems(raw: string): { items: unknown[]; declaredEmpty: boolean } {
  try {
    const { suggestions } = extractLlmJsonObject(raw, WHAT)
    if (Array.isArray(suggestions)) {
      return { items: suggestions, declaredEmpty: suggestions.length === 0 }
    }
  } catch {
    // Pas d'objet lisible : on tente le tableau nu.
  }
  return { items: extractLlmJsonArray(raw, WHAT), declaredEmpty: false }
}

/**
 * Parse la réponse du modèle en liste de suggestions (flotte, bateau, moteur).
 *
 * Une entrée qui ne passe pas `aiSuggestionValidator` (#1064) est écartée, les
 * autres sont gardées. Deux issues à ne pas confondre :
 *
 * - `{"suggestions":[]}` est une réponse **valide** (#1345) : le modèle n'a
 *   rien à signaler, la liste vide est rendue et l'appelant l'enregistre ;
 * - une sortie dont il ne reste rien **sans** l'avoir dit — JSON illisible,
 *   tableau nu vide, entrées toutes non conformes — lève
 *   `AiInvalidResponseError` (#1344) : rien n'est enregistré.
 */
export async function parseSuggestionsResponse(raw: string): Promise<AiSuggestion[]> {
  const { items, declaredEmpty } = extractSuggestionItems(raw)
  if (declaredEmpty) return []

  const suggestions: AiSuggestion[] = []
  for (const item of items) {
    try {
      suggestions.push(await aiSuggestionValidator.validate(item))
    } catch {
      // Entrée non conforme : écartée, les autres suggestions restent.
    }
  }
  if (suggestions.length === 0) {
    throw new AiInvalidResponseError(`${WHAT} holds no usable suggestion`)
  }
  return suggestions
}
