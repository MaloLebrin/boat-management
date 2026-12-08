import {
  compileLlmObject,
  llmId,
  llmIsoDate,
  llmLenientEnum,
  llmOptionalAmount,
  llmOptionalId,
  llmOptionalIsoDate,
  llmOptionalText,
  llmText,
  llmTextList,
  type LlmValidator,
} from '#ai/llm_output'
import { ENGINE_FUELS } from '#shared/constants/boats/boat_form_options'
import { MAINTENANCE_SUBJECTS } from '#shared/constants/maintenance/maintenance_subjects'
import type { AssistantActionKind, AssistantProposedAction } from '#shared/types/assistant'
import { DIAGNOSTIC_SHEET_SLUGS } from '#shared/types/diagnostic'
import { INCIDENT_TYPES } from '#shared/types/incident'
import { RESERVATION_TYPES } from '#shared/types/reservation'
import vine from '@vinejs/vine'

/**
 * Schémas des sorties de modèle (#1064, audit A-07) — ce que le backend
 * accepte d'un LLM avant toute écriture. Ils ne valident que la FORME
 * (types, vocabulaires fermés, bornes) : l'appartenance des ids à
 * l'organisation, la cohérence avec la motorisation ou la phase de la
 * conversation restent à la charge du parseur et du service.
 *
 * Les parseurs qui les appliquent vivent à côté de leurs prompts, dans
 * `app/ai/prompts/` ; les briques (`llmText`, `llmId`…) dans
 * `app/ai/llm_output.ts`.
 */

// --- Copilote (assistant_prompt.ts) ----------------------------------------

/** Enveloppe commune aux trois formes : un `message` affichable. */
export const assistantReplyEnvelopeValidator = compileLlmObject({ message: llmText() })

export const assistantHandoffTargetValidator = compileLlmObject({
  target: vine.enum(['diagnosis', 'part_search'] as const),
})

export const assistantHandoffValidator = compileLlmObject({
  target: vine.enum(['diagnosis', 'part_search'] as const),
  boatId: llmId(),
  engineId: llmId(),
})

export type AssistantActionFields<K extends AssistantActionKind> = Omit<
  Extract<AssistantProposedAction, { kind: K }>,
  'kind'
>

/**
 * Une action par `kind` — sans le `kind`, posé par le parseur. L'annotation
 * garantit à la compilation qu'il y a un schéma par `kind` et que sa sortie a
 * exactement la forme de l'action du domaine.
 */
export const assistantActionValidators: {
  [K in AssistantActionKind]: LlmValidator<AssistantActionFields<K>>
} = {
  create_task: compileLlmObject({
    boatId: llmId(),
    subject: vine.enum(MAINTENANCE_SUBJECTS),
    title: llmText(),
    notes: llmOptionalText(),
    boatEngineId: llmOptionalId(),
    dueAt: llmOptionalIsoDate(),
    dueEngineHours: llmOptionalId(),
    recurrenceIntervalMonths: llmOptionalId(),
    recurrenceIntervalEngineHours: llmOptionalId(),
  }),
  add_engine_hours: compileLlmObject({
    boatId: llmId(),
    engineId: llmId(),
    incrementBy: llmId(),
  }),
  start_trip: compileLlmObject({
    boatId: llmId(),
    departedAt: llmIsoDate(),
    departurePortName: llmOptionalText(),
    engineHoursStart: llmOptionalAmount(),
    crewCount: llmOptionalId(),
    notes: llmOptionalText(),
  }),
  close_trip: compileLlmObject({
    boatId: llmId(),
    arrivedAt: llmIsoDate(),
    arrivalPortName: llmOptionalText(),
    distanceNm: llmOptionalAmount(),
    engineHoursEnd: llmOptionalAmount(),
    boatEngineId: llmOptionalId(),
    fuelConsumedLiters: llmOptionalAmount(),
    notes: llmOptionalText(),
  }),
  log_fuel: compileLlmObject({
    boatId: llmId(),
    fueledAt: llmIsoDate(),
    quantityLiters: vine.number({ strict: true }).positive(),
    pricePerLiter: llmOptionalAmount(),
    totalCost: llmOptionalAmount(),
    boatEngineId: llmOptionalId(),
    fuelType: llmLenientEnum(ENGINE_FUELS),
    supplier: llmOptionalText(),
    notes: llmOptionalText(),
  }),
  report_incident: compileLlmObject({
    boatId: llmId(),
    occurredAt: llmIsoDate(),
    incidentType: vine.enum(INCIDENT_TYPES),
    location: llmOptionalText(),
    description: llmText(),
    boatEngineId: llmOptionalId(),
  }),
  create_reservation: compileLlmObject({
    boatId: llmId(),
    startsAt: llmIsoDate(),
    endsAt: llmIsoDate(),
    clientId: llmOptionalId(),
    clientName: llmText(),
    clientEmail: llmOptionalText(),
    clientPhone: llmOptionalText(),
    reservationType: llmLenientEnum(RESERVATION_TYPES),
    notes: llmOptionalText(),
  }),
  create_client: compileLlmObject({
    firstName: llmText(),
    lastName: llmText(),
    email: llmOptionalText(),
    phone: llmOptionalText(),
    notes: llmOptionalText(),
  }),
  set_part_stock: compileLlmObject({
    boatId: llmId(),
    engineId: llmId(),
    partId: llmId(),
    newStock: vine.number({ strict: true }).withoutDecimals().min(0),
  }),
}

// --- Diagnostic moteur (engine_diagnosis_prompt.ts) -------------------------

export const engineDiagnosisValidator = compileLlmObject({
  summary: llmText(),
  recommendedSheet: vine.enum(DIAGNOSTIC_SHEET_SLUGS),
  causes: llmTextList(),
  nextStep: llmText(),
})

// --- Diagnostic public (public_diagnosis_prompt.ts) -------------------------

export const publicDiagnosisQuestionValidator = compileLlmObject({ message: llmText() })

export const publicDiagnosisResultValidator = compileLlmObject({
  summary: llmText(),
  causes: llmTextList(),
  nextStep: llmText(),
})

// --- Recherche de pièces (spare_part_chat_prompt.ts) ------------------------

export const sparePartReplyEnvelopeValidator = compileLlmObject({ message: llmText() })

/** `modelCode` est requis mais peut valoir `null` : moteur non identifié. */
export const sparePartEngineReplyValidator = compileLlmObject({
  modelCode: llmText().nullable(),
})

/** `partKey` est requis mais peut valoir `null` : pièce non identifiée. */
export const sparePartPartReplyValidator = compileLlmObject({
  partKey: llmText().nullable(),
})

// --- Suggestions flotte/bateau/moteur (suggestions_prompt.ts) ---------------

/** Une suggestion ; une entrée non conforme est écartée, pas fatale. */
export const aiSuggestionValidator = compileLlmObject({ text: vine.string() })
