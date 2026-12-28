import { computed, ref, type ComputedRef } from 'vue'
import type { TagSummary } from '#shared/types/tag'

interface Tagged {
  tags: readonly TagSummary[]
}

export interface TagFilter {
  /** Tags portés par au moins un objet, triés par nom ; vide = pas de filtre à proposer. */
  options: ComputedRef<{ value: number; label: string }[]>
  activeTagId: ComputedRef<number | undefined>
  /** Reçoit la valeur d'un `BaseSelect` ; vide = tous les tags. */
  select: (value: string | number) => void
  matches: (item: Tagged) => boolean
}

/**
 * Filtre par tag d'objets déjà chargés dans la page (#1255, #1329) : seuls les
 * tags réellement portés sont proposés. Un tag retiré de son dernier objet
 * n'est plus proposé, et la liste redevient complète.
 */
export function useTagFilter(items: () => readonly Tagged[]): TagFilter {
  const selected = ref<string | number>('')

  const options = computed(() => {
    const tags = new Map(items().flatMap((item) => item.tags.map((tag) => [tag.id, tag.name])))
    return [...tags]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  })
  const activeTagId = computed(
    () => options.value.find((option) => option.value === Number(selected.value))?.value
  )

  return {
    options,
    activeTagId,
    select: (value) => (selected.value = value),
    matches: (item) =>
      activeTagId.value === undefined || item.tags.some((tag) => tag.id === activeTagId.value),
  }
}
