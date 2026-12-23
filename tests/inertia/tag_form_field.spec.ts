import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'

const pageProps: Record<string, unknown> = {}

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props: pageProps }) }))

import TagFormField from '../../inertia/components/tags/TagFormField.vue'
import TagInput from '../../inertia/components/tags/TagInput.vue'

beforeEach(() => {
  pageProps.featureFlags = ['tags']
  pageProps.tagOptions = [{ id: 1, name: 'Hivernage', color: 'mint' }]
})

function render(modelValue: string[], errors: Record<string, string> = {}) {
  return mount(TagFormField, { props: { id: 'tags', modelValue, errors } })
}

function posted(w: ReturnType<typeof render>) {
  return w
    .findAll<HTMLInputElement>('input[type="hidden"]')
    .map((input) => [input.attributes('name'), input.element.value])
}

test('envoie un champ caché par tag, et le catalogue vient de la page', () => {
  const w = render(['Hivernage', 'À commander'])

  expect(posted(w)).toEqual([
    ['tags[]', 'Hivernage'],
    ['tags[]', 'À commander'],
  ])
  expect(w.getComponent(TagInput).props('options')).toEqual(pageProps.tagOptions)
})

test('sans tag, envoie un champ vide : le serveur retire les tags', () => {
  expect(posted(render([]))).toEqual([['tags', '']])
})

test('affiche une erreur portée par un tag précis', () => {
  expect(render(['x'], { 'tags.0': 'Trop long' }).getComponent(TagInput).props('error')).toBe(
    'Trop long'
  )
})

test('flag coupé : rien n’est affiché ni envoyé', () => {
  pageProps.featureFlags = []
  const w = render(['Hivernage'])

  expect(w.findComponent(TagInput).exists()).toBe(false)
  expect(posted(w)).toEqual([])
})
