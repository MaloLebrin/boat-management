import { computed, ref, type Ref, type WritableComputedRef } from 'vue'

/**
 * Noms de tags d'un formulaire à brouillon (#1255, #1329). Le brouillon ne range
 * que des chaînes : `draft` porte la liste en JSON, `tags` la rend au champ.
 */
export function useTagsDraft(): { draft: Ref<string>; tags: WritableComputedRef<string[]> } {
  const draft = ref('[]')
  const tags = computed<string[]>({
    get: () => JSON.parse(draft.value),
    set: (names) => (draft.value = JSON.stringify(names)),
  })
  return { draft, tags }
}
