/**
 * Types du formulaire de coque (moteurs, voiles et gréement se gèrent depuis la
 * fiche bateau).
 *
 * `BoatEditPayload` vit dans `#shared/types/boat` (type de retour de
 * `toEditForm`) et les vocabulaires `EngineKind`, `SailType`, `RigType`,
 * `NavigationCategory` dans `#shared/constants/boats/boat_form_options`, à côté
 * des options de select dont ils dérivent (#1062).
 */
export type { BoatEditPayload } from '#shared/types/boat'

export type PropulsionTypeUi = 'sailboat' | 'motorboat' | 'catamaran' | 'rib' | 'other' | ''

export type PortForForm = {
  id: number
  name: string
  pontoons: Array<{ id: number; name: string; spots: Array<{ id: number; name: string }> }>
  mouillages: Array<{ id: number; name: string; spots: Array<{ id: number; name: string }> }>
}

export function parsePropulsionType(value: string | null | undefined): PropulsionTypeUi {
  if (!value) return ''
  const allowed: PropulsionTypeUi[] = ['sailboat', 'motorboat', 'catamaran', 'rib', 'other']
  return allowed.includes(value as PropulsionTypeUi) ? (value as PropulsionTypeUi) : ''
}
