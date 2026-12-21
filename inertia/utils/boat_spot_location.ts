import type { PortForForm } from '~/types/boat_form'

/** Port et ponton (ou mouillage) d'une place, pour pré-sélectionner les listes. */
export interface BoatSpotLocation {
  portId?: number
  pontoonId?: number
  mouillageId?: number
}

/** Retrouve où se trouve la place `spotId` parmi les ports de l'organisation. */
export function locateBoatSpot(
  ports: PortForForm[] | undefined,
  spotId: number | ''
): BoatSpotLocation {
  if (!spotId || !ports) return {}
  for (const port of ports) {
    const pontoon = port.pontoons.find((pt) => pt.spots.some((s) => s.id === spotId))
    if (pontoon) return { portId: port.id, pontoonId: pontoon.id }
    const mouillage = port.mouillages.find((m) => m.spots.some((s) => s.id === spotId))
    if (mouillage) return { portId: port.id, mouillageId: mouillage.id }
  }
  return {}
}
