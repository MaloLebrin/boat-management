import type Tag from '#models/tag'
import type { TagRow, TagSummary } from '#shared/types/tag'

/** Pastille d'un tag : ce qu'affichent les fiches et le champ de saisie. */
export function toTagSummary(tag: Tag): TagSummary {
  return { id: tag.id, name: tag.name, color: tag.color }
}

/** Ligne du catalogue, avec le nombre d'objets tagués (`withCount('taggings')`). */
export function toTagRow(tag: Tag): TagRow {
  return { ...toTagSummary(tag), usageCount: Number(tag.$extras.taggings_count ?? 0) }
}
