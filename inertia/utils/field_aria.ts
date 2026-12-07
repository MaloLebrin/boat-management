import type { ComputedRef, InjectionKey } from 'vue'

/**
 * Lien accessible entre un champ et ses textes d'aide / d'erreur (#959).
 *
 * `BaseField` porte les ids de son aide et de son erreur ; le contrôle
 * (`<input>`, `<select>`…) doit les citer dans `aria-describedby`, sinon un
 * lecteur d'écran qui se place sur le champ n'annonce ni l'un ni l'autre.
 *
 * Un `BaseField` fournit ce contexte à ses descendants : un champ imbriqué —
 * le `BaseField` interne d'un `BaseInput` posé dans
 * `<BaseField :error="…"><BaseInput /></BaseField>` — le reprend et l'ajoute
 * au sien. Les contrôles n'ont donc qu'une source : le slot de leur champ.
 */
export interface FieldAriaContext {
  /** Base des ids du champ : sert à un champ imbriqué pour ne pas les dupliquer. */
  baseId: ComputedRef<string>
  /** Ids des blocs affichés (erreur, sinon aide), champs englobants compris. */
  describedBy: ComputedRef<string | undefined>
  /** Vrai si ce champ ou un champ englobant porte une erreur. */
  invalid: ComputedRef<boolean>
}

export const FIELD_ARIA_KEY: InjectionKey<FieldAriaContext> = Symbol('fieldAria')

/** Assemble une valeur d'`aria-describedby` ; `undefined` si aucun id. */
export function describedByIds(...ids: ReadonlyArray<unknown>): string | undefined {
  const present = ids.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
  return present.length > 0 ? [...new Set(present)].join(' ') : undefined
}
