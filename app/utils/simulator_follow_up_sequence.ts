import type {
  SimulatorFollowUpReminderInput,
  SimulatorFollowUpReminderState,
  SimulatorFollowUpStep,
} from '#shared/types/simulator'
import type { DateTime } from 'luxon'

/** Relances d'un accord confirmé, en jours après la confirmation (#1314). */
export const SIMULATOR_FOLLOW_UP_DELAYS: Record<SimulatorFollowUpStep, number> = { d3: 3, d7: 7 }

/** Au-delà de ce retard, une relance encore en attente ne partira plus. */
const OVERDUE_AFTER_DAYS = 1

/**
 * Clé de déduplication d'une relance. Préfixe propre aux relances avec accord :
 * la migration de #1314 a clos les clés `simulator-nurture-*`, programmées sans.
 */
export function simulatorFollowUpKey(step: SimulatorFollowUpStep, consentId: string): string {
  return `simulator-follow-up-${step}:${consentId}`
}

/**
 * Ce qu'est devenue une relance (#1335). Une relance abandonnée à l'envoi laisse
 * sa clé `pending` : on la reconnaît aux raisons de l'abandon (accord retiré,
 * compte existant), et à défaut à son échéance passée.
 */
export function followUpReminderState(
  { step, keyStatus, confirmedAt, withdrawn, hasAccount }: SimulatorFollowUpReminderInput,
  now: DateTime
): SimulatorFollowUpReminderState {
  if (keyStatus === null || confirmedAt === null) return 'notScheduled'
  if (keyStatus === 'completed') return 'sent'
  if (keyStatus === 'failed') return 'failed'
  if (keyStatus === 'running') return 'scheduled'

  const deadline = confirmedAt.plus({ days: SIMULATOR_FOLLOW_UP_DELAYS[step] + OVERDUE_AFTER_DAYS })
  return withdrawn || hasAccount || deadline < now ? 'notSent' : 'scheduled'
}
