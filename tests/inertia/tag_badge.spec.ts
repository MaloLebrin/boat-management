import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}))

import TagBadge from '../../inertia/components/tags/TagBadge.vue'
import { TAG_BADGE_CLASSES } from '../../inertia/utils/tag_colors'
import { TAG_COLORS } from '../../shared/constants/tags'

test('rend le nom avec les classes de sa palette', () => {
  const w = mount(TagBadge, { props: { name: 'Hivernage', color: 'mint' } })
  expect(w.text()).toBe('Hivernage')
  expect(w.classes()).toContain('bg-mint-100')
  expect(w.classes()).toContain('text-mint-700')
  expect(w.find('[data-testid="tag-badge-remove"]').exists()).toBe(false)
})

test('chaque couleur du catalogue a ses classes, sans hex ni couleur Tailwind par défaut', () => {
  for (const color of TAG_COLORS) {
    expect(TAG_BADGE_CLASSES[color]).toContain(`bg-${color}-100`)
    expect(TAG_BADGE_CLASSES[color]).not.toMatch(/#|gray|slate|red|white/)
  }
})

test('retirable : le bouton porte un libellé accessible et émet remove', async () => {
  const w = mount(TagBadge, { props: { name: 'Urgent', color: 'coral', removable: true } })
  const button = w.find('[data-testid="tag-badge-remove"]')
  expect(button.attributes('aria-label')).toBe('common.tags.remove:{"name":"Urgent"}')
  await button.trigger('click')
  expect(w.emitted('remove')).toHaveLength(1)
})
