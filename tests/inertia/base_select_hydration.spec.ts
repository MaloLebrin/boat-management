import { renderToString } from '@vue/server-renderer'
import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))

import BaseSelect from '../../inertia/components/base/BaseSelect.vue'

/**
 * Valeur préremplie d'un `BaseSelect` rendu par le serveur (#1284). Sans
 * `selected` sur l'option, la page ouverte par son URL montrait la première
 * option, et l'enregistrement l'écrivait en base.
 */
const options = [
  { label: 'Euro', value: 'EUR' },
  { label: 'Livre', value: 'GBP' },
  { label: 'Dollar', value: 'USD' },
]

interface HostProps {
  modelValue: string | number
  allowEmpty?: boolean
  options?: { label: string; value: string | number }[]
}

function host(props: HostProps) {
  const value = ref(props.modelValue)
  const component = defineComponent({
    setup: () => () =>
      h('form', [
        h(BaseSelect, {
          options,
          ...props,
          id: 'currency',
          name: 'currency',
          modelValue: value.value,
        }),
      ]),
  })
  return { component, value }
}

async function serverPage(props: HostProps) {
  const { component, value } = host(props)
  const container = document.createElement('div')
  container.innerHTML = await renderToString(createSSRApp(component))
  document.body.append(container)
  const select = container.querySelector('select')!
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})

  async function hydrate() {
    createSSRApp(component).mount(container)
    await nextTick()
    const messages = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
    expect(messages).not.toMatch(/Hydration/)
  }

  const submitted = () => new FormData(container.querySelector('form')!).get('currency')
  return { select, value, hydrate, submitted }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

test('la valeur enregistrée est choisie avant et après l’hydratation', async () => {
  const page = await serverPage({ modelValue: 'GBP' })
  expect(page.submitted()).toBe('GBP')

  await page.hydrate()
  expect(page.select.value).toBe('GBP')
  expect(page.submitted()).toBe('GBP')
})

test('une valeur numérique est choisie', async () => {
  const page = await serverPage({
    modelValue: 2,
    options: [
      { label: 'Un', value: 1 },
      { label: 'Deux', value: 2 },
    ],
  })
  await page.hydrate()
  expect(page.submitted()).toBe('2')
})

test('sans valeur, l’invite reste choisie', async () => {
  const page = await serverPage({ modelValue: '' })
  await page.hydrate()
  expect(page.select.selectedOptions[0]?.textContent?.trim()).toBe('common.selectPlaceholder')
})

test('un choix fait avant l’hydratation est conservé', async () => {
  const page = await serverPage({ modelValue: 'GBP' })
  page.select.value = 'USD'
  await page.hydrate()
  expect(page.submitted()).toBe('USD')
})

test('une valeur absente des options n’est pas remplacée par la première', async () => {
  const page = await serverPage({ modelValue: 'XPF' })
  await page.hydrate()
  expect(page.select.selectedIndex).toBe(-1)
})

test('un choix fait avant l’hydratation survit à une valeur absente des options', async () => {
  const page = await serverPage({ modelValue: 'XPF' })
  page.select.value = 'USD'
  await page.hydrate()
  expect(page.submitted()).toBe('USD')
})

test('le champ suit la valeur après l’hydratation', async () => {
  const page = await serverPage({ modelValue: 'GBP', allowEmpty: true })
  await page.hydrate()
  for (const next of ['USD', '', 'EUR']) {
    page.value.value = next
    await nextTick()
    expect(page.select.value).toBe(next)
  }
})
