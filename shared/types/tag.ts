import type { TAG_COLORS } from '#shared/constants/tags'

/** Couleur d'un tag : une palette de marque. */
export type TagColor = (typeof TAG_COLORS)[number]

/** Tag tel que l'affichent une pastille ou un champ de saisie. */
export interface TagSummary {
  id: number
  name: string
  color: TagColor
}

/** Ligne de l'écran Réglages → Tags. */
export interface TagRow extends TagSummary {
  /** Nombre d'objets qui portent ce tag, toutes entités confondues. */
  usageCount: number
}

/** Props de la page `settings/tags`. */
export type SettingsTagsProps = {
  tags: TagRow[]
  limit: number
}

/** Saisie d'un tag (création ou modification depuis le catalogue). */
export interface TagPayload {
  name: string
  color: TagColor
}
