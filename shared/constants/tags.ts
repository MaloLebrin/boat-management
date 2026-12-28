/**
 * Tags des objets de la flotte (épopée #1156, socle #1157).
 *
 * Les couleurs sont les palettes de marque, jamais un hex : la pastille suit
 * ainsi le thème sombre comme le reste de l'app.
 */
export const TAG_COLORS = ['coral', 'mint', 'amber', 'violet', 'sky', 'lilac', 'peach'] as const

/** Longueur maximale d'un nom de tag, après rognage. */
export const TAG_NAME_MAX_LENGTH = 40

/** Nombre maximal de tags par organisation : au-delà, le tag n'est plus un repère. */
export const TAGS_PER_ORGANIZATION_LIMIT = 200

export const SETTINGS_TAGS_PATH = '/settings/tags'

/** Nombre maximal de tags sur un même objet. */
export const TAGS_PER_OBJECT_LIMIT = 20

/**
 * Entités taggables et leur colonne dans `taggings` (épopée #1156). Chaque lot
 * ajoute la sienne, par migration, et repose la contrainte `num_nonnulls`.
 */
export const TAGGABLE_COLUMNS = {
  inventoryItem: 'inventory_item_id',
  boatEngine: 'boat_engine_id',
  boatEnginePart: 'boat_engine_part_id',
  boatGenericEquipment: 'boat_generic_equipment_id',
  boatSail: 'boat_sail_id',
  boatBattery: 'boat_battery_id',
  boatSafetyEquipment: 'boat_safety_equipment_id',
  boatTank: 'boat_tank_id',
  boatRig: 'boat_rig_id',
  boatInstrumentDevice: 'boat_instrument_device_id',
} as const
