import type { QueueDedupKeyStatus } from './queue.js'
import type { DateTime } from 'luxon'

export const SIMULATOR_BOAT_TYPES = ['motorboat', 'sailboat', 'catamaran', 'rib'] as const
export type SimulatorBoatType = (typeof SIMULATOR_BOAT_TYPES)[number]

export const SIMULATOR_WEAR_LEVELS = ['new', 'good', 'worn', 'to_replace'] as const
export type SimulatorWearLevel = (typeof SIMULATOR_WEAR_LEVELS)[number]

export const SIMULATOR_WINTERING_ZONES = ['covered', 'outdoor', 'sea'] as const
export type SimulatorWinteringZone = (typeof SIMULATOR_WINTERING_ZONES)[number]

export interface SimulatorBoatInput {
  boatType: SimulatorBoatType
  lengthM: number
  yearBuilt: number
  navigationCategory: 'A' | 'B' | 'C' | 'D'
  hasDedicatedEngine: boolean
  hullWear: SimulatorWearLevel
  engineWear: SimulatorWearLevel | null
  safetyWear: SimulatorWearLevel
  riggingWear: SimulatorWearLevel | null
  winteringZone?: SimulatorWinteringZone
}

export interface SimulatorCostCategory {
  key: string
  minCost: number
  maxCost: number
}

export interface SimulatorCostBreakdown {
  categories: SimulatorCostCategory[]
  totalMin: number
  totalMax: number
}

export interface SimulatorLeadPayload {
  email: string
  boatType: SimulatorBoatType
  lengthM: number
  hullWear?: SimulatorWearLevel | null
  engineWear?: SimulatorWearLevel | null
  safetyWear?: SimulatorWearLevel | null
  riggingWear?: SimulatorWearLevel | null
  winteringZone?: SimulatorWinteringZone | null
  totalMin: number
  totalMax: number
  locale?: string
  /** Absents d'une page restée ouverte pendant le déploiement de #1314. */
  yearBuilt?: number
  navigationCategory?: SimulatorBoatInput['navigationCategory']
  /** Case « relances », non cochée par défaut (#1314). */
  followUpConsent?: boolean
}

/** Liens signés d'un e-mail du simulateur ; pas de désinscription sans accord (#1314). */
export interface SimulatorEmailLinks {
  signupUrl: string
  unsubscribeUrl: string | null
}

/** Relances d'un accord confirmé : conseils à J+3, rappel de l'estimation à J+7 (#1314). */
export type SimulatorFollowUpStep = 'd3' | 'd7'

/** Ce qu'est devenue une relance ; `notSent` : abandonnée à l'envoi, ou qui le sera (#1335). */
export type SimulatorFollowUpReminderState =
  | 'notScheduled'
  | 'scheduled'
  | 'sent'
  | 'notSent'
  | 'failed'

/** De quoi déduire l'état d'une relance (`followUpReminderState`). */
export interface SimulatorFollowUpReminderInput {
  step: SimulatorFollowUpStep
  /** Statut de sa clé dans `queue_dedup_keys` ; `null` : pas de clé. */
  keyStatus: QueueDedupKeyStatus | null
  confirmedAt: DateTime | null
  withdrawn: boolean
  hasAccount: boolean
}

export interface SimulatorBenchmarkEntry {
  avgMin: number
  avgMax: number
  count: number
}

/**
 * Map des benchmarks par type de bateau et tranche de longueur.
 * Clé : `${boatType}:${lengthBracket}` ex: "sailboat:9-12"
 * Brackets : '<6', '6-9', '9-12', '12-15', '15+'
 */
export type SimulatorBenchmarkMap = Record<string, SimulatorBenchmarkEntry>

export interface SimulatorSharePayload {
  input: SimulatorBoatInput
  breakdown: SimulatorCostBreakdown
  locale?: string
}
