import type {
  AdminDataTransferState,
  AdminSimulatorLeadConsent,
  AdminSimulatorLeadConversion,
} from '#shared/types/admin'
import type { AnnouncementStatus } from '#shared/types/announcement'
import type { SimulatorFollowUpReminderState } from '#shared/types/simulator'

/**
 * Variantes de `BaseBadge` par statut métier (vague 3.3). Une seule
 * correspondance par vocabulaire, partagée par les cartes de la fiche bateau,
 * les pages d'équipement, les listes et les inventaires — au lieu d'une copie
 * locale par composant (quatorze `statusVariant`, trois `wearStateVariant`,
 * deux `maintenanceVariant` avant cette vague).
 */
export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

/** Statut d'un équipement mécanique ou de gréement : moteur, voile, gréement. */
export function equipmentStatusVariant(status: string): BadgeVariant {
  if (status === 'operational') return 'success'
  if (status === 'in_maintenance') return 'info'
  if (status === 'out_of_service') return 'warning'
  return 'neutral'
}

/** Alias historique de `equipmentStatusVariant` (inventaire des moteurs, #598). */
export const engineStatusVariant = equipmentStatusVariant

/** Statut d'un équipement de sécurité ou générique : conforme, à vérifier, sinon en défaut. */
export function safetyStatusVariant(status: string): BadgeVariant {
  if (status === 'ok') return 'success'
  if (status === 'to_check') return 'warning'
  return 'danger'
}

/** État d'usure d'une pièce moteur. */
export function wearStateVariant(state: string): BadgeVariant {
  if (state === 'new') return 'success'
  if (state === 'good') return 'info'
  if (state === 'worn') return 'warning'
  if (state === 'to_replace') return 'danger'
  return 'neutral'
}

/** Pastille d'entretien d'un bateau dans la liste de la flotte. */
export function maintenanceVariant(maintenance: {
  urgentCount: number
  upcomingCount: number
}): BadgeVariant {
  if (maintenance.urgentCount > 0) return 'warning'
  if (maintenance.upcomingCount > 0) return 'info'
  return 'neutral'
}

/** Statut d'un incident de navigation. */
export function incidentStatusVariant(status: string): BadgeVariant {
  if (status === 'open') return 'danger'
  if (status === 'in_progress') return 'warning'
  return 'neutral'
}

/** Validité d'un document administratif du bateau (#461). */
export function documentStatusVariant(status: string): BadgeVariant {
  if (status === 'valid') return 'success'
  if (status === 'expiring_soon') return 'warning'
  if (status === 'expired') return 'danger'
  return 'neutral'
}

/** Disponibilité d'un bateau (#870). */
export function boatStatusVariant(status: string): BadgeVariant {
  if (status === 'available') return 'success'
  if (status === 'in_maintenance') return 'warning'
  if (status === 'out_of_service') return 'danger'
  return 'neutral'
}

/** Traitement d'un message de contact au back-office (#1136) : à traiter ressort. */
export function contactMessageStatusVariant(status: string): BadgeVariant {
  if (status === 'new') return 'warning'
  if (status === 'handled') return 'success'
  return 'neutral'
}

/** Accord d'un lead du simulateur aux relances (#1335) : seul « confirmé » permet de lui écrire. */
export function simulatorConsentVariant(consent: AdminSimulatorLeadConsent): BadgeVariant {
  if (consent === 'confirmed') return 'success'
  if (consent === 'pending') return 'info'
  return consent === 'withdrawn' ? 'warning' : 'neutral'
}

/** Relance d'un lead du simulateur (#1335). */
export function simulatorReminderVariant(state: SimulatorFollowUpReminderState): BadgeVariant {
  if (state === 'sent') return 'success'
  if (state === 'scheduled') return 'info'
  return state === 'failed' ? 'danger' : 'neutral'
}

/** Conversion d'un lead du simulateur en compte (#1335). */
export function simulatorConversionVariant(conversion: AdminSimulatorLeadConversion): BadgeVariant {
  if (conversion === 'converted') return 'success'
  return conversion === 'existingCustomer' ? 'info' : 'neutral'
}

/** Import ou export au back-office (#1365) : seuls l'échec et le blocage appellent le support. */
export function dataTransferStateVariant(state: AdminDataTransferState): BadgeVariant {
  if (state === 'failed') return 'danger'
  if (state === 'stalled') return 'warning'
  if (state === 'ready') return 'success'
  return state === 'queued' ? 'info' : 'neutral'
}

/** Annonce plateforme au back-office (#1364). */
export function announcementStatusVariant(status: AnnouncementStatus): BadgeVariant {
  if (status === 'active') return 'success'
  return status === 'scheduled' ? 'info' : 'neutral'
}
