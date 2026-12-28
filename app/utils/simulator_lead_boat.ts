import type SimulatorLead from '#models/simulator_lead'
import type {
  SimulatorBoatInput,
  SimulatorBoatType,
  SimulatorWearLevel,
  SimulatorWinteringZone,
} from '#shared/types/simulator'

/** Le bateau simulé, relu depuis le lead. */
export function boatFromLead(lead: SimulatorLead): SimulatorBoatInput {
  return {
    boatType: lead.boatType as SimulatorBoatType,
    lengthM: lead.lengthM,
    // Absents d'un lead antérieur à #1314 ; ils n'entrent pas dans le calcul.
    yearBuilt: lead.yearBuilt ?? 2010,
    navigationCategory: lead.navigationCategory ?? 'B',
    // Le simulateur met l'usure à `null` quand le bateau n'a pas de moteur, elle
    // dit donc si un voilier en a un (#1277).
    hasDedicatedEngine: lead.engineWear !== null,
    hullWear: (lead.hullWear as SimulatorWearLevel) ?? 'good',
    engineWear: lead.engineWear as SimulatorWearLevel | null,
    safetyWear: (lead.safetyWear as SimulatorWearLevel) ?? 'good',
    riggingWear: lead.riggingWear as SimulatorWearLevel | null,
    winteringZone: (lead.winteringZone as SimulatorWinteringZone | null) ?? undefined,
  }
}
