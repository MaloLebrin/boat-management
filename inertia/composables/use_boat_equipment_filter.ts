import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { useTagFilter, type TagFilter } from '~/composables/use_tag_filter'
import { sortEnginesByStatus } from '#shared/helpers/engine'
import type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
import type { BoatShowDetail } from '#shared/types/boat_show'

export type BoatEquipmentType = 'engine' | 'sail' | 'rig' | 'safety' | 'generic'

interface VisibleEquipment {
  engines: BoatShowDetail['engines']
  sails: BoatShowDetail['sails']
  rig: BoatShowDetail['rig']
  safety: BoatShowDetail['safetyEquipment']
  generic: BoatShowDetail['genericEquipment']
  batteries: BoatBatteryRow[]
  tanks: BoatTankRow[]
}

interface BoatEquipmentFilter {
  type: Ref<'all' | BoatEquipmentType>
  tagFilter: TagFilter
  isTagActive: ComputedRef<boolean>
  visible: ComputedRef<VisibleEquipment>
  /** Une section s'affiche si son type est choisi et, sous un tag, si elle a un résultat. */
  shows: (type: BoatEquipmentType, count: number) => boolean
  isEmpty: ComputedRef<boolean>
}

/**
 * Filtres de l'onglet Équipements (#1329) : type **et** tag. Sous un tag, une
 * section sans résultat disparaît, sinon sa carte annoncerait à tort que le
 * bateau n'a « aucune voile ».
 */
export function useBoatEquipmentFilter(
  boat: () => BoatShowDetail,
  batteries: () => BoatBatteryRow[],
  tanks: () => BoatTankRow[]
): BoatEquipmentFilter {
  const type = ref<'all' | BoatEquipmentType>('all')
  const tagFilter = useTagFilter(() => {
    const { engines, sails, rig, safetyEquipment, genericEquipment } = boat()
    const rigs = rig ? [rig] : []
    return [
      ...engines,
      ...sails,
      ...rigs,
      ...safetyEquipment,
      ...genericEquipment,
      ...batteries(),
      ...tanks(),
    ]
  })
  const isTagActive = computed(() => tagFilter.activeTagId.value !== undefined)

  const visible = computed<VisibleEquipment>(() => {
    const { engines, sails, rig, safetyEquipment, genericEquipment } = boat()
    return {
      engines: sortEnginesByStatus(engines.filter(tagFilter.matches)),
      sails: sails.filter(tagFilter.matches),
      rig: rig && tagFilter.matches(rig) ? rig : null,
      safety: safetyEquipment.filter(tagFilter.matches),
      generic: genericEquipment.filter(tagFilter.matches),
      batteries: batteries().filter(tagFilter.matches),
      tanks: tanks().filter(tagFilter.matches),
    }
  })

  const shows = (section: BoatEquipmentType, count: number) =>
    (type.value === 'all' || type.value === section) && (!isTagActive.value || count > 0)

  const isEmpty = computed(() => {
    const { engines, sails, rig, safety, generic, batteries: b, tanks: k } = visible.value
    return (
      isTagActive.value &&
      !shows('engine', engines.length) &&
      !shows('sail', sails.length) &&
      !shows('rig', rig ? 1 : 0) &&
      !shows('safety', safety.length) &&
      !shows('generic', generic.length + b.length + k.length)
    )
  })

  return { type, tagFilter, isTagActive, visible, shows, isEmpty }
}
