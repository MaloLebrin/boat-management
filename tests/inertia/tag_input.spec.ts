import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}))

import TagInput from '../../inertia/components/tags/TagInput.vue'
import { TAGS_PER_OBJECT_LIMIT } from '../../shared/constants/tags'
import type { TagSummary } from '../../shared/types/tag'

const OPTIONS: TagSummary[] = [
  { id: 1, name: 'Hivernage', color: 'mint' },
  { id: 2, name: 'À commander', color: 'amber' },
  { id: 3, name: 'Urgent', color: 'coral' },
]

function mountInput(modelValue: string[] = [], extra: { max?: number } = {}) {
  const w = mount(TagInput, {
    props: {
      'id': 'tags',
      'options': OPTIONS,
      ...extra,
      modelValue,
      'onUpdate:modelValue': (value: string[]) => w.setProps({ modelValue: value }),
    },
  })
  return w
}

test('affiche les tags choisis avec la couleur du catalogue', () => {
  const w = mountInput(['Hivernage', 'Nouveau'])
  const badges = w.findAll('[data-testid="tag-input"] > [data-testid="tag-badge"]')
  expect(badges.map((badge) => badge.text())).toEqual(['Hivernage×', 'Nouveau×'])
  expect(badges[0].classes()).toContain('bg-mint-100')
})

test('propose le catalogue au focus, sans les tags déjà choisis', async () => {
  const w = mountInput(['Urgent'])
  await w.find('input').trigger('focus')
  const options = w.findAll('[data-testid="tag-input-option"]')
  expect(options.map((option) => option.text())).toEqual(['Hivernage', 'À commander'])
})

test('filtre sans tenir compte de la casse ni des accents', async () => {
  const w = mountInput()
  const input = w.find('input')
  await input.trigger('focus')
  await input.setValue('a com')
  const options = w.findAll('[data-testid="tag-input-option"]')
  expect(options.map((option) => option.text())).toEqual(['À commander'])
})

test('Entrée sur un nom connu reprend l’orthographe du catalogue', async () => {
  const w = mountInput()
  const input = w.find('input')
  await input.trigger('focus')
  await input.setValue('urgent')
  await input.trigger('keydown', { key: 'Enter' })
  expect(w.props('modelValue')).toEqual(['Urgent'])
  expect((input.element as HTMLInputElement).value).toBe('')
})

test('un nom inconnu se propose à la création, puis s’ajoute tel quel', async () => {
  const w = mountInput()
  const input = w.find('input')
  await input.trigger('focus')
  await input.setValue('  Sous   garantie ')
  const create = w.find('[data-testid="tag-input-create"]')
  expect(create.text()).toBe('common.tags.create:{"name":"Sous garantie"}')
  await create.trigger('mousedown')
  expect(w.props('modelValue')).toEqual(['Sous garantie'])
})

test('la virgule valide aussi la saisie, et un doublon n’est jamais ajouté', async () => {
  const w = mountInput(['Hivernage'])
  const input = w.find('input')
  await input.setValue('HIVERNAGE')
  await input.trigger('keydown', { key: ',' })
  expect(w.props('modelValue')).toEqual(['Hivernage'])
})

test('Retour arrière dans un champ vide retire le dernier tag ; la croix retire le sien', async () => {
  const w = mountInput(['Hivernage', 'Urgent', 'Nouveau'])
  await w.find('input').trigger('keydown', { key: 'Backspace' })
  expect(w.props('modelValue')).toEqual(['Hivernage', 'Urgent'])
  await w.findAll('[data-testid="tag-badge-remove"]')[0].trigger('click')
  expect(w.props('modelValue')).toEqual(['Urgent'])
})

test('l’option active est annoncée par aria-activedescendant, jamais hors des bornes', async () => {
  const w = mountInput()
  const input = w.find('input')
  expect(input.attributes('aria-activedescendant')).toBeUndefined()

  await input.trigger('focus')
  expect(input.attributes('aria-activedescendant')).toBe('tags-option-0')
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(input.attributes('aria-activedescendant')).toBe('tags-option-1')
  expect(w.find('#tags-option-1').attributes('aria-selected')).toBe('true')

  // Aucune suggestion possible : la flèche bas ne sort pas de la liste.
  await w.setProps({ modelValue: ['Hivernage', 'À commander', 'Urgent'] })
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(input.attributes('aria-activedescendant')).toBeUndefined()
  await input.setValue('nouveau')
  expect(input.attributes('aria-activedescendant')).toBe('tags-option-0')
})

test('au plafond, le champ se désactive et refuse tout ajout', async () => {
  const w = mountInput(['Hivernage'], { max: 2 })
  const input = w.find('input')
  await input.setValue('Urgent')
  await input.trigger('keydown', { key: 'Enter' })
  expect(w.props('modelValue')).toEqual(['Hivernage', 'Urgent'])

  expect(input.attributes('disabled')).toBeDefined()
  expect(input.attributes('placeholder')).toBe('common.tags.full:{"max":"2"}')
  await input.setValue('Encore')
  await input.trigger('keydown', { key: 'Enter' })
  expect(w.props('modelValue')).toEqual(['Hivernage', 'Urgent'])

  // Retirer un tag rouvre la saisie.
  await w.findAll('[data-testid="tag-badge-remove"]')[0].trigger('click')
  expect(input.attributes('disabled')).toBeUndefined()
})

test('par défaut, le plafond est la limite du serveur', () => {
  const full = Array.from({ length: TAGS_PER_OBJECT_LIMIT }, (_, index) => `Tag ${index}`)
  expect(mountInput(full).find('input').attributes('disabled')).toBeDefined()
  expect(mountInput(full.slice(1)).find('input').attributes('disabled')).toBeUndefined()
})
