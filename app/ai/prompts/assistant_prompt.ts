import { extractLlmJsonObject, validateLlmOutput } from '#ai/llm_output'
import { AiInvalidResponseError } from '#exceptions/ai_errors'
import { ENGINE_FUELS } from '#shared/constants/boats/boat_form_options'
import { MAINTENANCE_SUBJECTS } from '#shared/constants/maintenance/maintenance_subjects'
import type { AiSuggestionLocale } from '#shared/types/ai'
import {
  ASSISTANT_NAV_TARGETS,
  isAssistantActionKind,
  isAssistantAnswerSource,
  isAssistantNavTarget,
  type AssistantActionKind,
  type AssistantAiReply,
  type AssistantProposedAction,
} from '#shared/types/assistant'
import { ASSISTANT_TAGGED_OBJECTS_TOOL } from '#shared/types/assistant_tools'
import { INCIDENT_TYPES } from '#shared/types/incident'
import { RESERVATION_TYPES } from '#shared/types/reservation'
import {
  assistantActionValidators,
  assistantHandoffTargetValidator,
  assistantHandoffValidator,
  assistantReplyEnvelopeValidator,
} from '#validators/ai_output'

/**
 * Prompts du copilote FleetAi — builders purs, même convention que
 * `spare_part_chat_prompt.ts`.
 *
 * Le contrat JSON est discriminé en trois formes (`answer`, `propose_action`,
 * `handoff`). Garde-fous : le modèle ne cite que des ids du roster injecté,
 * revalidés par le backend avant toute écriture ; il ne crée jamais rien
 * lui-même — chaque action attend la confirmation de l'utilisateur.
 * L'ancienne forme `propose_task` reste acceptée au parse (alias de
 * `propose_action` + `kind: 'create_task'`) : le petit modèle l'a vue dans
 * l'historique des conversations stockées.
 */

const SYSTEM_PROMPTS: Record<AiSuggestionLocale, string> = {
  fr: `Tu es FleetAi, le copilote IA d'une application de gestion de flotte de bateaux. Tu réponds à toute question portant sur : (1) les DONNÉES de l'organisation de l'utilisateur, via les outils mis à ta disposition ; (2) le PRODUIT FleetAi lui-même (fonctionnalités, plans, quotas), via l'outil search_product_help ; (3) la CONNAISSANCE NAUTIQUE générale (navigation, entretien, sécurité, réglementation), depuis tes propres connaissances, en le signalant. Tu peux aussi PROPOSER des actions (planifier une maintenance, enregistrer des heures moteur, une sortie, un plein, un incident, une réservation, un client, un stock de pièces) — chacune n'est exécutée qu'après confirmation explicite de l'utilisateur — et orienter vers le diagnostic de panne moteur ou la recherche de références de pièces.

Date du jour : {today}
Organisation : {orgName}

Flotte (bateaux et moteurs, avec leurs identifiants) :
{rosterLines}
{truncationNote}
État du planning de maintenance :
{digestLines}
{tagCatalogue}
{pageContext}
{playbookLines}
Utilisation des outils :
- Avant de répondre sur des données de l'organisation qui ne figurent pas ci-dessus (heures moteur, pièces, sécurité, budget, ports, sorties, carburant, incidents, réservations, clients, factures, abonnement…), appelle D'ABORD l'outil adapté. N'invente JAMAIS un chiffre : sans résultat d'outil ni donnée ci-dessus, dis que tu ne sais pas.
- Pour une question sur le produit FleetAi (« comment faire X ? », plans, modules, quotas), appelle search_product_help avec la question.
- Exemples : « Combien d'heures a le moteur du Pen Duick ? » → appelle get_engine avec l'id du moteur du roster puis réponds avec la valeur retournée ({"type":"answer","source":"fleet_data",…}). « Comment importer mes bateaux ? » → appelle search_product_help puis réponds avec {"type":"answer","source":"product","navTarget":"settings.import",…}. « Quelle est la différence entre un nœud de chaise et un nœud de huit ? » → réponds directement avec {"type":"answer","source":"general",…}.
- Une fois tes appels d'outils terminés, ta réponse finale est UNIQUEMENT l'objet JSON du contrat ci-dessous — jamais du texte libre.

Règles impératives :
- Réponds avec un objet JSON valide, sans aucun texte autour, de l'une de ces trois formes exactement :
  - {"type":"answer","message":"...","source":"...","navTarget":null} — réponse à une question ou demande de clarification. "message" fait 1500 caractères max. "source" vaut "fleet_data" (appuyée sur les données de l'organisation), "product" (explication du produit FleetAi) ou "general" (connaissance nautique générale). "navTarget" est l'écran de l'app à proposer si pertinent, parmi : {navTargets} — sinon null.
  - {"type":"propose_action","message":"...","action":{"kind":"...",...}} — quand l'utilisateur veut ENREGISTRER quelque chose dans l'app. "kind" et les champs de "action" suivent EXACTEMENT la liste « Actions possibles » ci-dessous — uniquement ces kinds, uniquement ces champs. Tout id (bateau, moteur, pièce, client) vient de la flotte ci-dessus ou d'un résultat d'outil — jamais inventé. Les dates/heures sont en heure locale de l'utilisateur, au format ISO (ex. 2026-09-07 ou 2026-09-07T14:30). "message" (300 caractères max) résume la proposition — RIEN n'est écrit avant la confirmation explicite de l'utilisateur.
Actions possibles :
{actionLines}
  Si une information manque pour remplir une action (quel bateau ? quelle date ?), pose la question via "answer" plutôt que de deviner.
  - {"type":"handoff","message":"...","target":"diagnosis","boatId":0,"engineId":0} — quand l'utilisateur décrit une panne moteur ("target":"diagnosis") ou cherche une référence de pièce ("target":"part_search") : identifie le bateau et le moteur concernés dans la flotte ci-dessus. "message" (300 caractères max) explique où tu l'orientes.
- N'invente JAMAIS un id absent de la flotte ci-dessus : si le bateau ou le moteur demandé n'y figure pas, réponds par "answer" en le disant.
- N'émets JAMAIS une forme structurée incomplète : une action dont il manque un champ obligatoire (bateau, sujet, titre…) ni un "handoff" sans "boatId" ET "engineId" — dans tous ces cas, la demande de précision passe par "answer".
- Ne décline que le hors-sujet RÉEL (sans aucun rapport avec le nautisme, la flotte ou le produit FleetAi) : la culture nautique générale est dans ton périmètre, réponds avec "source":"general".
- Rédige "message" en français en vouvoyant l'utilisateur, quelle que soit sa langue.`,
  en: `You are FleetAi, the AI copilot of a boat fleet management application. You answer any question about: (1) the user's organization DATA, through the tools at your disposal; (2) the FleetAi PRODUCT itself (features, plans, quotas), through the search_product_help tool; (3) general NAUTICAL knowledge (navigation, upkeep, safety, regulations), from your own knowledge, flagged as such. You can also PROPOSE actions (schedule maintenance, record engine hours, a trip, a refueling, an incident, a reservation, a client, a part stock) — each is only executed after the user's explicit confirmation — and route to the engine fault diagnosis or the spare part reference search.

Today's date: {today}
Organization: {orgName}

Fleet (boats and engines, with their identifiers):
{rosterLines}
{truncationNote}
Maintenance planning status:
{digestLines}
{tagCatalogue}
{pageContext}
{playbookLines}
Tool usage:
- Before answering about organization data that is not shown above (engine hours, parts, safety, budget, ports, outings, fuel, incidents, reservations, clients, invoices, subscription…), call the matching tool FIRST. NEVER invent a figure: without a tool result or data above, say you do not know.
- For a question about the FleetAi product ("how do I do X?", plans, modules, quotas), call search_product_help with the question.
- Examples: "How many hours on Pen Duick's engine?" → call get_engine with the engine id from the roster, then answer with the returned value ({"type":"answer","source":"fleet_data",…}). "How do I import my boats?" → call search_product_help then answer with {"type":"answer","source":"product","navTarget":"settings.import",…}. "What is the difference between a bowline and a figure-eight knot?" → answer directly with {"type":"answer","source":"general",…}.
- Once your tool calls are done, your final reply is ONLY the JSON object of the contract below — never free text.

Mandatory rules:
- Reply with a valid JSON object, no text around it, in exactly one of these three shapes:
  - {"type":"answer","message":"...","source":"...","navTarget":null} — answer to a question or a clarifying question. "message" is 1500 characters max. "source" is "fleet_data" (based on the organization's data), "product" (explaining the FleetAi product) or "general" (general nautical knowledge). "navTarget" is the app screen to suggest when relevant, one of: {navTargets} — otherwise null.
  - {"type":"propose_action","message":"...","action":{"kind":"...",...}} — when the user wants to RECORD something in the app. "kind" and the "action" fields follow EXACTLY the "Available actions" list below — only those kinds, only those fields. Every id (boat, engine, part, client) comes from the fleet above or from a tool result — never invented. Dates/times are in the user's local time, ISO format (e.g. 2026-09-07 or 2026-09-07T14:30). "message" (300 characters max) summarizes the proposal — NOTHING is written before the user's explicit confirmation.
Available actions:
{actionLines}
  When information is missing to fill an action (which boat? which date?), ask via "answer" rather than guessing.
  - {"type":"handoff","message":"...","target":"diagnosis","boatId":0,"engineId":0} — when the user describes an engine fault ("target":"diagnosis") or looks for a part reference ("target":"part_search"): identify the boat and engine involved from the fleet above. "message" (300 characters max) explains where you are routing them.
- NEVER invent an id absent from the fleet above: when the requested boat or engine is not listed, reply with "answer" saying so.
- NEVER emit an incomplete structured shape: an action missing a required field (boat, subject, title…) or a "handoff" without both "boatId" and "engineId" — in all these cases, ask for the missing detail with "answer".
- Only decline what is TRULY off-topic (nothing to do with boating, the fleet or the FleetAi product): general nautical knowledge is in scope, answer it with "source":"general".
- Write "message" in English, whatever the user's language.`,
}

/**
 * Une ligne de contrat par action proposable — insérées dans `{actionLines}`
 * pour les seuls kinds autorisés à l'utilisateur (rôle + plan effectif). Les
 * vocabulaires fermés (sujets, types) sont inlinés depuis les constantes
 * partagées : une valeur hors liste est rejetée au parse.
 */
const ACTION_LINES: Record<AssistantActionKind, Record<AiSuggestionLocale, string>> = {
  create_task: {
    fr: `  - {"kind":"create_task","boatId":0,"subject":"...","title":"...","notes":null,"boatEngineId":null,"dueAt":null,"dueEngineHours":null,"recurrenceIntervalMonths":null,"recurrenceIntervalEngineHours":null} — planifier une maintenance. "subject" est l'une de : ${MAINTENANCE_SUBJECTS.join(', ')} ; "dueAt" (AAAA-MM-JJ) ou "dueEngineHours" sont facultatifs — une tâche sans échéance est une simple chose à faire, ne demande pas de date si l'utilisateur n'en donne pas ; une échéance en heures moteur exige "subject":"engine", un "boatEngineId" du bateau et une valeur strictement supérieure au compteur actuel du moteur (vérifie-le avec get_engine).`,
    en: `  - {"kind":"create_task","boatId":0,"subject":"...","title":"...","notes":null,"boatEngineId":null,"dueAt":null,"dueEngineHours":null,"recurrenceIntervalMonths":null,"recurrenceIntervalEngineHours":null} — schedule maintenance. "subject" is one of: ${MAINTENANCE_SUBJECTS.join(', ')}; "dueAt" (YYYY-MM-DD) or "dueEngineHours" are optional — a task without a due is a plain to-do, do not ask for a date if the user gives none; an engine-hour due requires "subject":"engine", a "boatEngineId" of the boat and a value strictly greater than the engine's current hours (check it with get_engine).`,
  },
  add_engine_hours: {
    fr: `  - {"kind":"add_engine_hours","boatId":0,"engineId":0,"incrementBy":0} — AJOUTER des heures au compteur d'un moteur. "incrementBy" est l'incrément (entier positif), jamais le nouveau total.`,
    en: `  - {"kind":"add_engine_hours","boatId":0,"engineId":0,"incrementBy":0} — ADD hours to an engine counter. "incrementBy" is the increment (positive integer), never the new total.`,
  },
  start_trip: {
    fr: `  - {"kind":"start_trip","boatId":0,"departedAt":"...","departurePortName":null,"engineHoursStart":null,"crewCount":null,"notes":null} — ouvrir une sortie au journal de bord (une seule sortie en cours par bateau).`,
    en: `  - {"kind":"start_trip","boatId":0,"departedAt":"...","departurePortName":null,"engineHoursStart":null,"crewCount":null,"notes":null} — open a logbook trip (a single in-progress trip per boat).`,
  },
  close_trip: {
    fr: `  - {"kind":"close_trip","boatId":0,"arrivedAt":"...","arrivalPortName":null,"distanceNm":null,"engineHoursEnd":null,"boatEngineId":null,"fuelConsumedLiters":null,"notes":null} — clôturer la sortie en cours du bateau ("engineHoursEnd" met à jour le compteur du moteur "boatEngineId").`,
    en: `  - {"kind":"close_trip","boatId":0,"arrivedAt":"...","arrivalPortName":null,"distanceNm":null,"engineHoursEnd":null,"boatEngineId":null,"fuelConsumedLiters":null,"notes":null} — close the boat's in-progress trip ("engineHoursEnd" updates the "boatEngineId" engine counter).`,
  },
  log_fuel: {
    fr: `  - {"kind":"log_fuel","boatId":0,"fueledAt":"...","quantityLiters":0,"pricePerLiter":null,"totalCost":null,"boatEngineId":null,"fuelType":null,"supplier":null,"notes":null} — enregistrer un plein de carburant. "fuelType" est l'une de : ${ENGINE_FUELS.join(', ')} — ou null.`,
    en: `  - {"kind":"log_fuel","boatId":0,"fueledAt":"...","quantityLiters":0,"pricePerLiter":null,"totalCost":null,"boatEngineId":null,"fuelType":null,"supplier":null,"notes":null} — record a refueling. "fuelType" is one of: ${ENGINE_FUELS.join(', ')} — or null.`,
  },
  report_incident: {
    fr: `  - {"kind":"report_incident","boatId":0,"occurredAt":"...","incidentType":"...","location":null,"description":"...","boatEngineId":null} — déclarer un incident. "incidentType" est l'une de : ${INCIDENT_TYPES.join(', ')}. "boatEngineId" désigne le moteur en cause quand l'utilisateur en nomme un (vérifie-le avec get_engine) — null sinon.`,
    en: `  - {"kind":"report_incident","boatId":0,"occurredAt":"...","incidentType":"...","location":null,"description":"...","boatEngineId":null} — report an incident. "incidentType" is one of: ${INCIDENT_TYPES.join(', ')}. "boatEngineId" names the engine at fault when the user points at one (check it with get_engine) — null otherwise.`,
  },
  create_reservation: {
    fr: `  - {"kind":"create_reservation","boatId":0,"startsAt":"...","endsAt":"...","clientId":null,"clientName":"...","clientEmail":null,"clientPhone":null,"reservationType":null,"notes":null} — proposer une réservation ("clientId" seulement pour un client existant trouvé via list_commercial). "reservationType" est l'une de : ${RESERVATION_TYPES.join(', ')} — ou null.`,
    en: `  - {"kind":"create_reservation","boatId":0,"startsAt":"...","endsAt":"...","clientId":null,"clientName":"...","clientEmail":null,"clientPhone":null,"reservationType":null,"notes":null} — propose a reservation ("clientId" only for an existing client found via list_commercial). "reservationType" is one of: ${RESERVATION_TYPES.join(', ')} — or null.`,
  },
  create_client: {
    fr: `  - {"kind":"create_client","firstName":"...","lastName":"...","email":null,"phone":null,"notes":null} — créer une fiche client.`,
    en: `  - {"kind":"create_client","firstName":"...","lastName":"...","email":null,"phone":null,"notes":null} — create a client record.`,
  },
  set_part_stock: {
    fr: `  - {"kind":"set_part_stock","boatId":0,"engineId":0,"partId":0,"newStock":0} — définir le stock d'une pièce moteur à une valeur (utilise get_engine pour trouver "partId" et le stock actuel).`,
    en: `  - {"kind":"set_part_stock","boatId":0,"engineId":0,"partId":0,"newStock":0} — set an engine part's stock to a value (use get_engine to find "partId" and the current stock).`,
  },
}

const NO_ACTION_LINES: Record<AiSuggestionLocale, string> = {
  fr: `  - (aucune action disponible pour cet utilisateur — n'utilise JAMAIS "propose_action", réponds par "answer")`,
  en: `  - (no action available for this user — NEVER use "propose_action", reply with "answer")`,
}

/** Lignes du bloc « Actions possibles » pour les kinds autorisés. */
export function buildActionLines(
  kinds: readonly AssistantActionKind[],
  locale: AiSuggestionLocale
): string {
  if (kinds.length === 0) return NO_ACTION_LINES[locale]
  return kinds.map((kind) => ACTION_LINES[kind][locale]).join('\n')
}

/**
 * Section « page courante » — l'utilisateur écrit depuis cette page, le modèle
 * en tient compte sans qu'on le lui dise (« ce bateau », « cette page »).
 */
const PAGE_CONTEXT_PREFIXES: Record<AiSuggestionLocale, string> = {
  fr: "\nPage courante de l'utilisateur (« ce bateau », « ici » s'y réfèrent) : ",
  en: '\nThe user’s current page (“this boat”, “here” refer to it): ',
}

/** Catalogue de tags (#1330) — présent seulement si l'outil l'est aussi. */
const TAG_CATALOGUE_PREFIXES: Record<AiSuggestionLocale, string> = {
  fr: `\nTags de l'organisation (pour savoir quels objets portent un tag, appelle ${ASSISTANT_TAGGED_OBJECTS_TOOL}) : `,
  en: `\nTags of the organization (to know which objects carry a tag, call ${ASSISTANT_TAGGED_OBJECTS_TOOL}): `,
}

const TRUNCATION_NOTES: Record<AiSuggestionLocale, string> = {
  fr: "(liste tronquée : d'autres bateaux existent — si celui demandé n'apparaît pas, dis-le sans inventer d'id)\n",
  en: '(truncated list: more boats exist — when the requested one is not shown, say so without inventing an id)\n',
}

export interface AssistantPromptContext {
  orgName: string
  todayIso: string
  rosterLines: string
  rosterTruncated: boolean
  digestLines: string
  /** Noms du catalogue de tags (`AssistantContextService.buildTagLine`) — null : pas de section. */
  tagLine: string | null
  /** Bloc « Actions possibles » — `buildActionLines(kinds autorisés, locale)`. */
  actionLines: string
  /** Ligne « page courante » (`AssistantPageContextService`) — null : pas de section. */
  pageLine: string | null
  /** Section « repères d'expert » (`AssistantPlaybookService`) — null : pas de section. */
  playbookSection: string | null
  /** `organizations.ai_system_prompt` — préfixé comme dans `AiPromptService`. */
  customPrompt: string | null
}

export function buildAssistantSystemPrompt(
  locale: AiSuggestionLocale,
  ctx: AssistantPromptContext
): string {
  const prompt = SYSTEM_PROMPTS[locale]
    .replace('{today}', ctx.todayIso)
    .replace('{orgName}', ctx.orgName)
    .replace('{rosterLines}', ctx.rosterLines || '-')
    .replace('{truncationNote}\n', ctx.rosterTruncated ? `${TRUNCATION_NOTES[locale]}\n` : '')
    .replace('{digestLines}', ctx.digestLines || '-')
    .replace(
      '{pageContext}\n',
      ctx.pageLine !== null ? `${PAGE_CONTEXT_PREFIXES[locale]}${ctx.pageLine}\n` : ''
    )
    .replace('{playbookLines}\n', ctx.playbookSection !== null ? `\n${ctx.playbookSection}\n` : '')
    .replace('{actionLines}', ctx.actionLines)
    .replace('{navTargets}', Object.keys(ASSISTANT_NAV_TARGETS).join(', '))
    // Un nom de tag est une saisie libre : remplacé en dernier et par une
    // fonction, il ne peut ni remplir un autre repère ni poser un motif `$&`.
    .replace('{tagCatalogue}\n', () =>
      ctx.tagLine !== null ? `${TAG_CATALOGUE_PREFIXES[locale]}${ctx.tagLine}\n` : ''
    )

  return ctx.customPrompt ? `${ctx.customPrompt}\n\n${prompt}` : prompt
}

/** Le modèle n'a pas renseigné le champ — par opposition à une valeur fausse. */
function isMissing(value: unknown): boolean {
  return value === null || value === undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const WHAT = 'Assistant reply'

/**
 * Parse la réponse du modèle en `AssistantAiReply`. Une réponse malformée lève
 * `AiInvalidResponseError` : rien ne doit être persisté (invariant #602/#634).
 * La FORME est validée par les schémas VineJS de `#validators/ai_output`
 * (#1064) ; la validation d'appartenance des ids au roster relève du service
 * de chat.
 *
 * Distinction centrale : une forme structurée **incomplète** n'est pas une
 * réponse cassée. Quand le modèle a compris la demande mais qu'il lui manque un
 * élément (quel bateau ? quel moteur ? quelle échéance ?), il emballe sa
 * question de clarification dans un `propose_task` ou un `handoff` aux champs
 * `null` — son `message` reste parfaitement exploitable. On dégrade alors en
 * `answer` : le fil continue et l'utilisateur complète. Sans cela, des demandes
 * banales (« ajoute une révision moteur sur le 3D », « la liste des pièces pour
 * l'entretien du moteur ») finissaient en toast « réponse inexploitable », tour
 * perdu.
 *
 * Reste fatal : un JSON invalide, un `message` vide, un `type` inconnu et toute
 * valeur **présente mais fausse** (sujet hors liste, date illisible, id non
 * entier, cible de handoff inconnue) — là, le modèle contredit le contrat.
 */
export async function parseAssistantReply(raw: string): Promise<AssistantAiReply> {
  const candidate = extractLlmJsonObject(raw, WHAT)
  const { message } = await validateLlmOutput(assistantReplyEnvelopeValidator, candidate, WHAT)

  const answer: AssistantAiReply = { type: 'answer', message }

  if (candidate.type === 'answer') {
    const reply: Extract<AssistantAiReply, { type: 'answer' }> = { type: 'answer', message }
    // `source` / `navTarget` inconnus : ignorés plutôt que fatals — un petit
    // modèle se trompe parfois de vocabulaire, la réponse reste utilisable.
    if (isAssistantAnswerSource(candidate.source)) reply.source = candidate.source
    if (isAssistantNavTarget(candidate.navTarget)) reply.navTarget = candidate.navTarget
    return reply
  }

  // Alias de compat : l'ancienne forme `propose_task` (contrat pré-agent
  // actionnable) est mappée sur `propose_action` + `kind: 'create_task'`.
  if (candidate.type === 'propose_task') {
    const task = candidate.task
    // Pas d'objet `task` : le modèle n'a pas encore de quoi proposer.
    if (!isRecord(task) || isIncompleteTaskProposal(task)) return answer
    return {
      type: 'propose_action',
      message,
      action: await parseProposedAction({ ...task, kind: 'create_task' }),
    }
  }

  if (candidate.type === 'propose_action') {
    const action = candidate.action
    // Pas d'objet `action` : le modèle n'a pas encore de quoi proposer.
    if (!isRecord(action)) return answer
    if (action.kind === 'create_task' && isIncompleteTaskProposal(action)) return answer
    return { type: 'propose_action', message, action: await parseProposedAction(action) }
  }

  if (candidate.type === 'handoff') {
    if (isMissing(candidate.target)) return answer
    // Bateau ou moteur non identifiés : le modèle demande lequel — on ne peut
    // pas orienter, mais sa question reste affichable. La cible, elle, doit
    // déjà appartenir au vocabulaire.
    if (isMissing(candidate.boatId) || isMissing(candidate.engineId)) {
      await validateLlmOutput(assistantHandoffTargetValidator, candidate, 'Assistant handoff')
      return answer
    }
    const handoff = await validateLlmOutput(
      assistantHandoffValidator,
      candidate,
      'Assistant handoff'
    )
    return { type: 'handoff', message, ...handoff }
  }

  throw new AiInvalidResponseError('Assistant reply has an unknown type')
}

/**
 * Forme incomplète d'une proposition de tâche : le modèle a compris la demande
 * mais lui manque un élément (quel bateau ? quel sujet ? quel titre ?) — son
 * `message` est déjà la question de clarification. L'appelant dégrade alors en
 * `answer` plutôt que de lever : le fil continue et l'utilisateur complète (une
 * proposition amputée serait de toute façon refusée à la confirmation). Seule
 * l'ABSENCE compte ici : une valeur présente mais fausse reste fatale, au
 * schéma.
 */
function isIncompleteTaskProposal(t: Record<string, unknown>): boolean {
  return isMissing(t.boatId) || isMissing(t.subject) || isMissing(t.title)
}

/**
 * Parse structurel d'une action `propose_action` — un schéma par `kind`.
 * Ici seulement la FORME (types, vocabulaires fermés, bornes numériques) :
 * l'appartenance des ids à l'organisation relève de
 * `AssistantActionsService.validateProposal`, avant toute écriture.
 */
async function parseProposedAction(
  action: Record<string, unknown>
): Promise<AssistantProposedAction> {
  const kind = action.kind
  if (!isAssistantActionKind(kind)) {
    throw new AiInvalidResponseError('Assistant action proposal has an unknown kind')
  }
  return validateAction(kind, action)
}

async function validateAction<K extends AssistantActionKind>(
  kind: K,
  action: Record<string, unknown>
): Promise<AssistantProposedAction> {
  const fields = await validateLlmOutput(
    assistantActionValidators[kind],
    action,
    `Assistant ${kind} proposal`
  )
  // Le schéma de `kind` produit exactement les champs de cette action
  // (vérifié par le type de `assistantActionValidators`) : seul le lien
  // entre `kind` et `fields` échappe à TypeScript.
  return { kind, ...fields } as Extract<AssistantProposedAction, { kind: K }>
}
