import type { TAG_COLORS, TAGGABLE_COLUMNS } from '#shared/constants/tags'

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

/** Catalogue servi à une page dont un formulaire porte un champ de tags. */
export type TagOptionsProps = {
  tagOptions: TagSummary[]
}

/** Saisie d'un tag (création ou modification depuis le catalogue). */
export interface TagPayload {
  name: string
  color: TagColor
}

/** Entité qui peut porter des tags. */
export type TaggableEntity = keyof typeof TAGGABLE_COLUMNS

/** Un objet précis à tagger : son entité et son identifiant. */
export interface TaggableTarget {
  entity: TaggableEntity
  id: number
}

/** Tags d'objets de plusieurs entités, par entité puis par identifiant (#1329). */
export type TagsByEntity = Partial<Record<TaggableEntity, ReadonlyMap<number, TagSummary[]>>>
