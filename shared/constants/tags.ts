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
