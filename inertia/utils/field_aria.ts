import { inject, type ComputedRef, type InjectionKey } from 'vue'

/**
 * Lien accessible entre un champ et ses textes d'aide / d'erreur (#959).
 *
 * `BaseField` porte les ids de son aide et de son erreur ; le contrôle
 * (`<input>`, `<select>`…) doit les citer dans `aria-describedby`, sinon un
 * lecteur d'écran qui se place sur le champ n'annonce ni l'un ni l'autre.
 */
export interface FieldAriaContext {
  /** Id du bloc affiché (erreur, sinon aide) ; `undefined` si aucun. */
  describedBy: ComputedRef<string | undefined>
  invalid: ComputedRef<boolean>
}

export const FIELD_ARIA_KEY: InjectionKey<FieldAriaContext> = Symbol('fieldAria')

/**
 * Contexte du `BaseField` **englobant** un contrôle `Base*` — le cas
 * `<BaseField :error="…"><BaseInput /></BaseField>`, où le libellé et l'erreur
 * vivent dans le champ externe. `null` hors de tout `BaseField`.
 *
 * À appeler dans le `setup` du contrôle : il précède le `BaseField` interne du
 * contrôle, qui ne peut donc pas masquer le champ externe.
 */
export function useParentFieldAria(): FieldAriaContext | null {
  return inject(FIELD_ARIA_KEY, null)
}

/** Assemble une valeur d'`aria-describedby` ; `undefined` si aucun id. */
export function describedByIds(...ids: ReadonlyArray<unknown>): string | undefined {
  const present = ids.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
  return present.length > 0 ? [...new Set(present)].join(' ') : undefined
}
