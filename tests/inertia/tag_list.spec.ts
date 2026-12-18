import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a :href="href"><slot /></a>', props: ['href'] },
}))

import TagList from '../../inertia/components/tags/TagList.vue'
import type { TagSummary } from '../../shared/types/tag'

const TAGS: TagSummary[] = [
  { id: 1, name: 'Hivernage', color: 'mint' },
  { id: 2, name: 'Urgent', color: 'coral' },
]

test('rend une pastille par tag, sans lien par défaut', () => {
  const w = mount(TagList, { props: { tags: TAGS } })
  expect(w.findAll('[data-testid="tag-badge"]').map((b) => b.text())).toEqual([
    'Hivernage',
    'Urgent',
  ])
  expect(w.find('a').exists()).toBe(false)
})

test('avec hrefFor, chaque pastille est un lien', () => {
  const w = mount(TagList, {
    props: { tags: TAGS, hrefFor: (tag: TagSummary) => `/x?tag=${tag.id}` },
  })
  expect(w.findAll('a').map((a) => a.attributes('href'))).toEqual(['/x?tag=1', '/x?tag=2'])
})

test('aucun tag : rien n’est rendu', () => {
  const w = mount(TagList, { props: { tags: [] } })
  expect(w.find('[data-testid="tag-list"]').exists()).toBe(false)
})
