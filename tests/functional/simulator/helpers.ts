import { DateTime } from 'luxon'
import SimulatorFollowUpConsent from '#models/simulator_follow_up_consent'

/** Un accord confirmé pour les relances d'un lead (#1314). */
export function confirmedConsent(leadId: string, confirmedAt = DateTime.now()) {
  return SimulatorFollowUpConsent.create({
    simulatorLeadId: leadId,
    requestedAt: confirmedAt,
    confirmedAt,
  })
}
