import { mount, type VueWrapper } from '@vue/test-utils'
import { renderToString } from '@vue/server-renderer'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick, ref, type Component, type VNode } from 'vue'

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('~/composables/use_clipboard', () => ({
  useClipboard: () => ({ copied: { value: false }, supported: { value: true }, copy: vi.fn() }),
}))
vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<span />' },
  router: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
  useForm: (data: Record<string, unknown>) => ({ ...data, errors: {}, processing: false }),
  usePage: () => ({ props: { appT: {}, locale: 'en', errors: {}, organizationCurrency: 'EUR' } }),
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :errors="{}" :processing="false" /></form>' },
}))

import AdminUsersToolbar from '../../inertia/components/admin/users/AdminUsersToolbar.vue'
import BaseCheckbox from '../../inertia/components/base/BaseCheckbox.vue'
import BaseCombobox from '../../inertia/components/base/BaseCombobox.vue'
import BaseCopyField from '../../inertia/components/base/BaseCopyField.vue'
import BaseField from '../../inertia/components/base/BaseField.vue'
import BaseInput from '../../inertia/components/base/BaseInput.vue'
import BaseRadio from '../../inertia/components/base/BaseRadio.vue'
import BaseRadioList from '../../inertia/components/base/BaseRadioList.vue'
import BaseSegmentedControl from '../../inertia/components/base/BaseSegmentedControl.vue'
import BaseSelect from '../../inertia/components/base/BaseSelect.vue'
import BaseTextarea from '../../inertia/components/base/BaseTextarea.vue'
import BaseToggle from '../../inertia/components/base/BaseToggle.vue'
import ReservationForm from '../../inertia/components/reservations/ReservationForm.vue'
import SettingsBrandingTab from '../../inertia/components/settings/tabs/SettingsBrandingTab.vue'

/**
 * #1279 — sans `htmlFor`, le libellé d'un `BaseField` nomme son contrôle et lui
 * donne le focus au clic, sans jamais produire deux ids identiques.
 */
let mounted: VueWrapper[] = []

async function show(component: Component, props: Record<string, unknown> = {}) {
  const w = mount(component, { props, attachTo: document.body })
  mounted.push(w)
  await nextTick()
  return w
}

const render = (content: () => VNode | VNode[]) => show(defineComponent(() => content))

afterEach(() => {
  for (const w of mounted) w.unmount()
  mounted = []
  document.body.innerHTML = ''
})

const text = (el: Element | null) => el?.textContent?.trim() ?? ''

/** Nom accessible : `aria-labelledby`, puis `aria-label`, puis les `<label>` liés. */
function accessibleName(el: Element): string {
  const ids = el.getAttribute('aria-labelledby')?.split(' ')
  if (ids) return ids.map((id) => text(document.getElementById(id))).join(' ')
  const own = el.getAttribute('aria-label')
  if (own) return own
  return Array.from((el as HTMLInputElement).labels ?? [])
    .map(text)
    .filter(Boolean)
    .join(' ')
}

function expectUniqueIds() {
  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
}

/** Aucun `for` ne vise un id absent. */
function expectNoDanglingLabel() {
  for (const label of document.querySelectorAll<HTMLLabelElement>('label[for]')) {
    expect(document.getElementById(label.htmlFor), text(label)).not.toBeNull()
  }
}

const options = [
  { label: 'A', value: 'a' },
  { label: 'B', value: 'b' },
]

const controls: Array<[string, Component, string, Record<string, unknown>]> = [
  ['BaseInput', BaseInput, 'input', { modelValue: '' }],
  ['BaseSelect', BaseSelect, 'select', { options }],
  ['BaseTextarea', BaseTextarea, 'textarea', {}],
  ['BaseCombobox', BaseCombobox, 'input', { id: 'combo', options }],
  ['BaseCheckbox', BaseCheckbox, 'input', {}],
  ['BaseToggle', BaseToggle, '[role="switch"]', {}],
  ['BaseCopyField', BaseCopyField, 'input', { modelValue: 'x' }],
]

describe.each(controls)('%s', (_name, component, selector, props) => {
  test('son propre libellé le nomme et le vise', async () => {
    const w = await show(component, { label: 'Libellé', ...props })
    const control = w.get(selector).element
    expect(accessibleName(control)).toBe('Libellé')
    expect(w.get<HTMLLabelElement>('label').element.control).toBe(control)
    expectUniqueIds()
  })

  test("le libellé d'un champ englobant le nomme et le vise", async () => {
    const w = await render(() => h(BaseField, { label: 'Externe' }, () => h(component, props)))
    const control = w.get(selector).element
    expect(accessibleName(control)).toBe('Externe')
    expect(w.get<HTMLLabelElement>('label').element.control).toBe(control)
    expectUniqueIds()
  })
})

test('BaseToggle avec id : le libellé vise le bouton, pas le champ caché', async () => {
  const w = await show(BaseToggle, { id: 'on', name: 'on', label: 'Actif', modelValue: true })
  expect(accessibleName(w.get('[role="switch"]').element)).toBe('Actif')
  expect(w.get<HTMLInputElement>('input[type="hidden"]').element.value).toBe('true')
})

describe('groupes', () => {
  const groups: Array<[string, Component, string]> = [
    ['BaseRadio', BaseRadio, '[role="radiogroup"]'],
    ['BaseRadioList', BaseRadioList, '[role="radiogroup"]'],
    ['BaseSegmentedControl', BaseSegmentedControl, '[role="group"]'],
  ]

  test.each(groups)(
    "%s : le champ nomme le groupe, le clic donne le focus à l'option choisie",
    async (_name, component, selector) => {
      const onUpdate = vi.fn()
      const w = await render(() =>
        h(BaseField, { label: 'Choix' }, () =>
          h(component, { 'name': 'c', options, 'modelValue': 'b', 'onUpdate:modelValue': onUpdate })
        )
      )
      expect(w.findAll(selector)).toHaveLength(1)
      expect(accessibleName(w.get(selector).element)).toBe('Choix')
      expect(w.get('label').attributes('for')).toBeUndefined()
      await w.get('label').trigger('click')
      const choices = w.get(selector).findAll('input, button')
      expect(document.activeElement).toBe(choices[1].element)
      expect(onUpdate).not.toHaveBeenCalled()
      expectUniqueIds()
    }
  )

  test("BaseRadio seul : le libellé ne s'ajoute pas au nom de la première option", async () => {
    const w = await show(BaseRadio, { name: 'c', label: 'Choix', options })
    expect(accessibleName(w.get('[role="radiogroup"]').element)).toBe('Choix')
    expect(accessibleName(w.get('input').element)).toBe('A')
  })

  test('radios natives sans groupe : le champ en devient un', async () => {
    const w = await render(() =>
      h(BaseField, { label: 'Choix' }, () =>
        options.map((o) => h('label', [h('input', { type: 'radio', name: 'c' }), o.label]))
      )
    )
    expect(accessibleName(w.get('[role="group"]').element)).toBe('Choix')
    expect(w.findAll('input').map((i) => accessibleName(i.element))).toEqual(['A', 'B'])
    expectUniqueIds()
  })
})

describe('contrôles natifs dans le slot', () => {
  test.each(['input', 'select', 'textarea'])('%s sans id', async (tag) => {
    const w = await render(() => h(BaseField, { label: 'Natif' }, () => h('div', [h(tag)])))
    expect(accessibleName(w.get(tag).element)).toBe('Natif')
    expectUniqueIds()
  })

  test("l'id posé par l'appelant est gardé", async () => {
    const w = await render(() =>
      h(BaseField, { label: 'Natif' }, () => [
        h('input', { type: 'hidden', name: 'x' }),
        h('input', { id: 'mine' }),
      ])
    )
    expect(w.get('label').attributes('for')).toBe('mine')
    expect(w.get('input[type="hidden"]').attributes('id')).toBeUndefined()
  })

  test('controlId lié par le slot', async () => {
    const w = await render(() =>
      h(BaseField, { label: 'Natif' }, ({ controlId }: { controlId: string }) =>
        h('input', { id: controlId })
      )
    )
    expect(accessibleName(w.get('input').element)).toBe('Natif')
  })

  test('contrôle apparu puis retiré après le montage', async () => {
    const on = ref(false)
    const w = await render(() =>
      h(BaseField, { label: 'Couleur' }, () =>
        on.value ? h('input', { type: 'color' }) : h('button', 'Choisir')
      )
    )
    expect(w.get('label').attributes('for')).toBeUndefined()
    on.value = true
    await nextTick()
    await nextTick()
    expect(accessibleName(w.get('input').element)).toBe('Couleur')
    on.value = false
    await nextTick()
    await nextTick()
    expect(w.get('label').attributes('for')).toBeUndefined()
  })
})

describe('ids uniques', () => {
  test('plusieurs contrôles dans un champ : le premier porte le libellé', async () => {
    const w = await render(() =>
      h(BaseField, { label: 'Période' }, () => [h(BaseInput), h(BaseInput), h('input')])
    )
    expect(accessibleName(w.findAll('input')[0].element)).toBe('Période')
    expectUniqueIds()
  })

  test('le contrôle suivant prend le relais quand le premier disparaît', async () => {
    const first = ref(true)
    const w = await render(() =>
      h(BaseField, { label: 'L' }, () => [
        first.value ? h(BaseInput, { key: 'a' }) : null,
        h(BaseTextarea, { key: 'b' }),
      ])
    )
    first.value = false
    await nextTick()
    await nextTick()
    expect(accessibleName(w.get('textarea').element)).toBe('L')
    expectUniqueIds()
  })

  const select = () => h(BaseSelect, { options })
  const besides: Array<[string, () => VNode]> = [
    ['trailing de BaseInput', () => h(BaseInput, { label: 'L' }, { trailing: select })],
    ['label-right de BaseInput', () => h(BaseInput, { label: 'L' }, { 'label-right': select })],
    [
      'label-right de BaseField',
      () => h(BaseField, { label: 'L' }, { 'label-right': select, 'default': () => h(BaseInput) }),
    ],
    ['slot de BaseCheckbox', () => h(BaseCheckbox, { label: 'L' }, () => select())],
    [
      'à côté de controlId, avec control="single"',
      () =>
        h(
          BaseField,
          { label: 'L', control: 'single' },
          {
            default: ({ controlId }: { controlId: string }) => [
              h('input', { id: controlId }),
              select(),
            ],
          }
        ),
    ],
  ]

  test.each(besides)('second contrôle, %s : il garde son propre id', async (_name, content) => {
    const w = await render(content)
    expectUniqueIds()
    expect(w.get<HTMLLabelElement>('label').element.control).toBe(w.get('input').element)
  })

  test("label-right ne reprend pas l'erreur du champ", async () => {
    const w = await render(() =>
      h(BaseField, { label: 'L', error: 'Requis' }, { 'label-right': select })
    )
    expect(w.get('select').attributes('aria-invalid')).toBeUndefined()
  })

  test('trois niveaux', async () => {
    const w = await render(() =>
      h(BaseField, { label: 'Un' }, () =>
        h(BaseField, { label: 'Deux' }, () => h(BaseInput, { label: 'Trois' }))
      )
    )
    expect(accessibleName(w.get('input').element)).toBe('Un Deux Trois')
    expectUniqueIds()
  })

  test("avec htmlFor, rien ne change : un contrôle sans id n'hérite pas de l'id visé", async () => {
    const w = await render(() =>
      h(BaseField, { label: 'L', htmlFor: 'x' }, () => [h('input', { id: 'x' }), h(BaseInput)])
    )
    expect(w.get('label').attributes('for')).toBe('x')
    expectUniqueIds()
  })
})

test('mêmes ids au rendu serveur et après hydratation, sans avertissement', async () => {
  const page = defineComponent(() => () => [
    h(BaseInput, { label: 'Seul', modelValue: '' }),
    h(BaseField, { label: 'Englobant' }, () => h(BaseSelect, { options, modelValue: 'a' })),
    h(BaseField, { label: 'Deux' }, () => [h(BaseInput), h(BaseTextarea)]),
    h(BaseRadio, { name: 'c', label: 'Choix', options }),
    h(BaseField, { label: 'Natif' }, () => h('input', { type: 'color' })),
  ])
  const container = document.createElement('div')
  container.innerHTML = await renderToString(createSSRApp(page))
  document.body.append(container)

  // Le lien existe dès le HTML du serveur pour les contrôles `Base*`.
  expect(accessibleName(container.querySelector('input')!)).toBe('Seul')
  expect(accessibleName(container.querySelector('select')!)).toBe('Englobant')
  const serverIds = Array.from(container.querySelectorAll('[id]')).map((el) => [el, el.id] as const)
  expect(serverIds.length).toBeGreaterThan(0)
  expectUniqueIds()

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = createSSRApp(page)
  app.mount(container)
  await nextTick()
  const messages = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
  warn.mockRestore()
  error.mockRestore()
  expect(messages).not.toMatch(/Hydration/)
  for (const [el, id] of serverIds) {
    expect(el.isConnected).toBe(true)
    expect(el.id).toBe(id)
  }
  expect(accessibleName(container.querySelector('input[type="color"]')!)).toBe('Natif')
  expectUniqueIds()
  expectNoDanglingLabel()
  app.unmount()
})

describe('écrans', () => {
  const visible = 'input:not([type="hidden"]), select, textarea'

  function expectAllNamed(w: VueWrapper, minimum: number) {
    const fields = w.findAll(visible)
    expect(fields.length).toBeGreaterThanOrEqual(minimum)
    for (const field of fields) expect(accessibleName(field.element), field.html()).not.toBe('')
    for (const label of w.findAll<HTMLLabelElement>('label')) {
      expect(label.element.control, label.text()).not.toBeNull()
    }
    expectUniqueIds()
  }

  test('formulaire de réservation', async () => {
    expectAllNamed(await show(ReservationForm, { boatId: 1 }), 8)
  })

  test('filtres du back-office (utilisateurs)', async () => {
    const filters = {
      q: '',
      twoFactor: '',
      sso: '',
      platformAdmin: '',
      anonymized: '',
      suspended: '',
      page: 1,
    }
    const w = await show(AdminUsersToolbar, { filters })
    expectAllNamed(w, 6)
    expect(accessibleName(w.get('input').element)).toBe('admin.users.filters.search')
  })

  test('couleurs de marque : sélecteurs natifs, sans modifier la page', async () => {
    const w = await show(SettingsBrandingTab, {
      branding: { logoUrl: null, primaryColor: '#111111', secondaryColor: null, appName: null },
    })
    expect(accessibleName(w.get('input[type="color"]').element)).toBe(
      'settings.branding.primaryColorLabel'
    )
    expectUniqueIds()
  })
})
