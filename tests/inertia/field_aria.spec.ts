import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { defineComponent, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import BaseCheckbox from '../../inertia/components/base/BaseCheckbox.vue'
import BaseCombobox from '../../inertia/components/base/BaseCombobox.vue'
import BaseCopyField from '../../inertia/components/base/BaseCopyField.vue'
import BaseField from '../../inertia/components/base/BaseField.vue'
import BaseInput from '../../inertia/components/base/BaseInput.vue'
import BaseRadio from '../../inertia/components/base/BaseRadio.vue'
import BaseSelect from '../../inertia/components/base/BaseSelect.vue'
import BaseTextarea from '../../inertia/components/base/BaseTextarea.vue'
import BaseToggle from '../../inertia/components/base/BaseToggle.vue'
import { describedByIds } from '../../inertia/utils/field_aria'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (key: string) => key }),
}))
vi.mock('~/composables/use_clipboard', () => ({
  useClipboard: () => ({ copied: { value: false }, supported: { value: true }, copy: vi.fn() }),
}))

/**
 * #959 — chaque contrôle cite, dans `aria-describedby`, l'id du texte d'aide ou
 * du message d'erreur réellement présent dans le DOM.
 */
interface FieldCase {
  name: string
  component: Component
  /** Sélecteur de l'élément qui reçoit le focus. */
  control: string
  props: Record<string, unknown>
}

const options = [{ label: 'A', value: 'a' }]

const cases: FieldCase[] = [
  { name: 'BaseInput', component: BaseInput, control: 'input', props: { id: 'f', modelValue: '' } },
  { name: 'BaseInput sans id', component: BaseInput, control: 'input', props: { modelValue: '' } },
  { name: 'BaseSelect', component: BaseSelect, control: 'select', props: { id: 'f', options } },
  { name: 'BaseTextarea', component: BaseTextarea, control: 'textarea', props: { id: 'f' } },
  {
    name: 'BaseCombobox',
    component: BaseCombobox,
    control: 'input[role="combobox"]',
    props: { id: 'f', options: [{ label: 'A', value: 'a' }] },
  },
  {
    name: 'BaseCheckbox',
    component: BaseCheckbox,
    control: 'input[type="checkbox"]',
    props: { id: 'f' },
  },
  { name: 'BaseToggle', component: BaseToggle, control: '[role="switch"]', props: { id: 'f' } },
  {
    name: 'BaseRadio',
    component: BaseRadio,
    control: '[role="radiogroup"]',
    props: { name: 'r', options },
  },
]

/** Le texte de l'élément désigné par l'`aria-describedby` du contrôle. */
function describedText(w: VueWrapper, control: string): string {
  const ids = w.get(control).attributes('aria-describedby')?.split(' ') ?? []
  return ids.map((id) => w.get(`[id="${id}"]`).text()).join(' | ')
}

describe.each(cases)('$name', ({ component, control, props }) => {
  const mountField = (extra: Record<string, unknown>) =>
    mount(component, { props: { label: 'Libellé', ...props, ...extra } })

  test('sans aide ni erreur : ni aria-describedby ni aria-invalid', () => {
    const w = mountField({})
    expect(w.get(control).attributes('aria-describedby')).toBeUndefined()
    expect(w.get(control).attributes('aria-invalid')).toBeUndefined()
  })

  test("avec aide : aria-describedby pointe vers l'aide", () => {
    const w = mountField({ hint: 'Une aide' })
    expect(describedText(w, control)).toBe('Une aide')
    expect(w.get(control).attributes('aria-invalid')).toBeUndefined()
  })

  test("avec erreur : aria-describedby pointe vers l'erreur, aria-invalid posé", () => {
    const w = mountField({ error: 'Champ requis' })
    expect(describedText(w, control)).toBe('Champ requis')
    expect(w.get(control).attributes('aria-invalid')).toBe('true')
    expect(w.get('[role="alert"]').attributes('id')).toBe(
      w.get(control).attributes('aria-describedby')
    )
  })

  test("avec aide et erreur : seule l'erreur, affichée, est citée", () => {
    const w = mountField({ hint: 'Une aide', error: 'Champ requis' })
    expect(describedText(w, control)).toBe('Champ requis')
  })

  test("l'erreur qui apparaît puis disparaît met le lien à jour", async () => {
    const w = mountField({ hint: 'Une aide' })
    await w.setProps({ error: 'Champ requis' })
    expect(describedText(w, control)).toBe('Champ requis')
    await w.setProps({ error: undefined })
    expect(describedText(w, control)).toBe('Une aide')
    expect(w.get(control).attributes('aria-invalid')).toBeUndefined()
  })
})

describe('BaseField', () => {
  test("dérive les ids de l'id du contrôle (htmlFor)", () => {
    const w = mount(BaseField, { props: { label: 'L', hint: 'Aide', htmlFor: 'ship' } })
    expect(w.get('p').attributes('id')).toBe('ship-hint')
    expect(w.get('label').attributes('id')).toBe('ship-label')
  })

  test("garde role=alert sur l'erreur, avec son id", () => {
    const w = mount(BaseField, { props: { error: 'Requis', htmlFor: 'ship' } })
    expect(w.get('[role="alert"]').attributes('id')).toBe('ship-error')
  })

  test('sans htmlFor, deux champs ont des ids distincts', () => {
    const Pair = defineComponent(() => () => [
      h(BaseField, { hint: 'Aide 1' }),
      h(BaseField, { hint: 'Aide 2' }),
    ])
    const ids = mount(Pair)
      .findAll('p')
      .map((p) => p.attributes('id'))
    expect(ids[0]).toBeTruthy()
    expect(ids[1]).toBeTruthy()
    expect(ids[0]).not.toBe(ids[1])
  })

  test('expose describedBy / invalid au slot pour un contrôle libre', () => {
    const w = mount(BaseField, {
      props: { error: 'Requis', htmlFor: 'x' },
      slots: {
        default: `<template #default="{ describedBy, invalid }">
          <input id="x" :aria-describedby="describedBy" :aria-invalid="invalid" />
        </template>`,
      },
    })
    expect(w.get('input').attributes('aria-describedby')).toBe('x-error')
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
  })

  test("n'expose pas d'id de libellé quand il n'y a pas de libellé", () => {
    const w = mount(BaseRadio, { props: { name: 'r', options } })
    expect(w.get('[role="radiogroup"]').attributes('aria-labelledby')).toBeUndefined()
  })

  test('BaseRadio : le groupe est nommé par le libellé du champ', () => {
    const w = mount(BaseRadio, { props: { name: 'r', label: 'Choix', options } })
    const labelId = w.get('[role="radiogroup"]').attributes('aria-labelledby')
    expect(w.get(`[id="${labelId}"]`).text()).toBe('Choix')
  })
})

describe('contrôle Base* imbriqué dans un BaseField', () => {
  const nested = (
    control: Component,
    fieldProps: Record<string, unknown>,
    controlProps: Record<string, unknown> = {}
  ) =>
    mount(
      defineComponent(
        () => () => h(BaseField, { label: 'L', ...fieldProps }, () => h(control, controlProps))
      )
    )

  test.each([
    ['BaseInput', BaseInput, 'input', {}],
    ['BaseSelect', BaseSelect, 'select', { options }],
    ['BaseTextarea', BaseTextarea, 'textarea', {}],
    ['BaseCombobox', BaseCombobox, 'input', { id: 'c', options: [] }],
    ['BaseCheckbox', BaseCheckbox, 'input[type="checkbox"]', {}],
    ['BaseToggle', BaseToggle, '[role="switch"]', {}],
    ['BaseRadio', BaseRadio, '[role="radiogroup"]', { name: 'r', options }],
  ] as const)(
    "%s reprend l'erreur du champ englobant",
    (_name, control, selector, controlProps) => {
      const w = nested(control, { error: 'Erreur externe' }, controlProps)
      expect(describedText(w, selector)).toBe('Erreur externe')
      expect(w.get(selector).attributes('aria-invalid')).toBe('true')
    }
  )

  test.each([
    ['BaseInput', BaseInput, 'input', {}],
    ['BaseSelect', BaseSelect, 'select', { options }],
    ['BaseTextarea', BaseTextarea, 'textarea', {}],
    ['BaseCombobox', BaseCombobox, 'input', { id: 'c', options: [] }],
  ] as const)(
    "%s prend la bordure d'erreur (data-invalid) du champ englobant",
    (_name, control, selector, controlProps) => {
      const invalid = nested(control, { error: 'Erreur externe' }, controlProps)
      expect(invalid.get(selector).attributes('data-invalid')).toBe('true')
      const valid = nested(control, { hint: 'Aide externe' }, controlProps)
      expect(valid.get(selector).attributes('data-invalid')).toBeUndefined()
    }
  )

  test('même id visé par le champ englobant et le contrôle : aucun id dupliqué', () => {
    const w = nested(
      BaseInput,
      { htmlFor: 'x', hint: 'Aide externe' },
      { id: 'x', label: 'Interne', hint: 'Aide interne' }
    )
    const ids = w.findAll('[id]').map((el) => el.attributes('id'))
    expect(new Set(ids).size).toBe(ids.length)
    expect(describedText(w, 'input')).toBe('Aide interne | Aide externe')
  })

  test('trois niveaux : les descriptions se cumulent du plus proche au plus lointain', () => {
    const w = mount(
      defineComponent(
        () => () =>
          h(BaseField, { error: 'Niveau 1' }, () =>
            h(BaseField, { hint: 'Niveau 2' }, () => h(BaseInput, { hint: 'Niveau 3' }))
          )
      )
    )
    expect(describedText(w, 'input')).toBe('Niveau 3 | Niveau 2 | Niveau 1')
    expect(w.get('input').attributes('aria-invalid')).toBe('true')
  })

  test("un champ voisin, hors du champ en erreur, n'est pas touché", () => {
    const w = mount(
      defineComponent(() => () => [
        h(BaseField, { error: 'Erreur' }, () => h(BaseInput, { id: 'a' })),
        h(BaseInput, { id: 'b' }),
      ])
    )
    expect(w.get('#b').attributes('aria-describedby')).toBeUndefined()
    expect(w.get('#b').attributes('aria-invalid')).toBeUndefined()
  })

  test("BaseInput reprend l'aide du champ englobant", () => {
    const w = nested(BaseInput, { hint: 'Aide externe' })
    expect(describedText(w, 'input')).toBe('Aide externe')
    expect(w.get('input').attributes('aria-invalid')).toBeUndefined()
  })

  test('cumule sa propre aide et celle du champ englobant', () => {
    const w = nested(BaseInput, { error: 'Erreur externe' }, { hint: 'Aide interne' })
    expect(describedText(w, 'input')).toBe('Aide interne | Erreur externe')
  })

  test('sans aide ni erreur nulle part : aucun attribut', () => {
    const w = nested(BaseInput, {})
    expect(w.get('input').attributes('aria-describedby')).toBeUndefined()
  })
})

describe('BaseInput', () => {
  test("conserve un aria-describedby fourni par l'appelant", () => {
    const w = mount(BaseInput, {
      props: { id: 'f', hint: 'Aide' },
      attrs: { 'aria-describedby': 'ailleurs' },
    })
    expect(w.get('input').attributes('aria-describedby')).toBe('ailleurs f-hint')
  })

  test("relie l'erreur résolue depuis `errors`", () => {
    const w = mount(BaseInput, {
      props: { id: 'email', name: 'email', errors: { email: 'Invalide' } },
    })
    expect(describedText(w, 'input')).toBe('Invalide')
  })
})

test("BaseCopyField relie son aide à l'input", () => {
  const w = mount(BaseCopyField, { props: { modelValue: 'abc', id: 'k', hint: 'À copier' } })
  expect(describedText(w, 'input')).toBe('À copier')
})

test('rendu serveur : les ids générés sont cohérents entre aide et contrôle', async () => {
  const html = await renderToString(h(BaseInput, { hint: 'Aide', modelValue: '' }))
  const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1]
  expect(describedBy).toBeTruthy()
  expect(html).toContain(`<p id="${describedBy}"`)
})

describe('describedByIds', () => {
  test('assemble les ids présents, sans doublon', () => {
    expect(describedByIds('a', undefined, 'b', 'a', '')).toBe('a b')
  })

  test('retourne undefined sans aucun id', () => {
    expect(describedByIds(undefined, null, '')).toBeUndefined()
  })
})
