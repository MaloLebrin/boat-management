import { defineComponent, provide, type ComputedRef, type InjectionKey } from 'vue'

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
  /** Id du libellé affiché (le sien, sinon celui d'un champ englobant). */
  labelId: ComputedRef<string | undefined>
  /** Id que vise le libellé quand l'appelant n'a pas donné de `htmlFor` (#1279). */
  controlId: ComputedRef<string>
  /** Ids des blocs affichés (erreur, sinon aide), champs englobants compris. */
  describedBy: ComputedRef<string | undefined>
  /** Vrai si ce champ ou un champ englobant porte une erreur. */
  invalid: ComputedRef<boolean>
  /**
   * Un champ imbriqué se déclare, avec l'id que vise son propre libellé. Rend
   * vrai s'il peut reprendre `controlId` : seul le premier déclaré le peut,
   * sinon deux contrôles d'un même champ partageraient un id.
   */
  register: (target: ComputedRef<string | undefined>) => ComputedRef<boolean>
}

export const FIELD_ARIA_KEY: InjectionKey<FieldAriaContext | null> = Symbol('fieldAria')

/**
 * Zone à côté du libellé (`label-right`) : un contrôle posé là n'est pas celui
 * du champ, il n'en reprend ni l'id ni les descriptions (#1279).
 */
export const FieldAside = defineComponent((_props, { slots }) => {
  provide(FIELD_ARIA_KEY, null)
  return () => slots.default?.()
})

const NATIVE_CONTROLS = 'input:not([type="hidden"]), select, textarea, button[role="switch"]'

/** Ce que le libellé d'un champ peut viser parmi les contrôles déjà rendus. */
export interface FieldTarget {
  /** Id du contrôle nommé par le libellé ; absent pour un groupe ou un champ sans contrôle. */
  controlId?: string
  /** Vrai si les cases / radios du slot n'ont pas encore de groupe qui les réunisse. */
  needsGroup: boolean
}

/**
 * Cherche le contrôle à nommer dans le contenu d'un champ. Un contrôle natif
 * sans id reçoit `fallbackId`. Un groupe de radios ou de cases n'a pas de
 * cible : un `for` nommerait la première option, et cliquer le libellé la
 * cocherait.
 */
export function resolveFieldTarget(content: HTMLElement, fallbackId: string): FieldTarget {
  const controls = content.querySelectorAll<HTMLElement>(NATIVE_CONTROLS)
  const first = controls[0]
  if (!first) return { needsGroup: false }
  if (first.matches('[type="radio"], [type="checkbox"]')) {
    const group = first.closest('[role="radiogroup"], [role="group"], fieldset')
    if (group && group !== content && content.contains(group)) return { needsGroup: false }
    if (controls.length > 1) return { needsGroup: true }
  }
  if (!first.id) first.id = fallbackId
  return { controlId: first.id, needsGroup: false }
}

/** Focus d'un groupe sans cible : l'option choisie, sinon la première active. */
export function focusFieldGroup(content: HTMLElement): void {
  const active = Array.from(
    content.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea, button')
  ).filter((el) => !el.matches(':disabled'))
  const chosen = active.find((el) => el.matches(':checked, [aria-pressed="true"]'))
  ;(chosen ?? active[0])?.focus()
}

/** Assemble une valeur d'`aria-describedby` ; `undefined` si aucun id. */
export function describedByIds(...ids: ReadonlyArray<unknown>): string | undefined {
  const present = ids.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
  return present.length > 0 ? [...new Set(present)].join(' ') : undefined
}
