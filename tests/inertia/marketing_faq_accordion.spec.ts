import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { createSSRApp, h, nextTick, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import GuideFaqSection from '../../inertia/components/marketing/guide/GuideFaqSection.vue'
import HelpFaqGroupsSection from '../../inertia/components/marketing/help/HelpFaqGroupsSection.vue'

/**
 * Accordéons de FAQ des pages Aide et Guide (#1196) : un `<button>` n'accepte
 * que du contenu phrasé, donc c'est le `<dt>` qui contient le bouton. Chaque
 * bouton désigne sa réponse par `aria-controls`, réponse repliée comprise.
 */
const heading = { eyebrow: 'FAQ', title: 'Questions', titleHighlight: 'fréquentes' }
const items = [
  { q: 'Question 1', a: 'Réponse 1' },
  { q: 'Question 2', a: 'Réponse 2' },
]

const CASES: Array<{ name: string; component: Component; props: Record<string, unknown> }> = [
  { name: 'GuideFaqSection', component: GuideFaqSection, props: { ...heading, items } },
  {
    name: 'HelpFaqGroupsSection',
    component: HelpFaqGroupsSection,
    props: {
      ...heading,
      groups: [
        { title: 'Groupe A', items },
        { title: 'Groupe B', items },
      ],
    },
  },
]

describe.each(CASES)('$name — accordéon', ({ component, props }) => {
  test('chaque question est un bouton dans un <dt>, suivi de sa réponse <dd>', () => {
    const wrapper = mount(component, { props })
    const buttons = wrapper.findAll('button')

    expect(buttons.length).toBeGreaterThan(0)
    expect(wrapper.findAll('button dt')).toHaveLength(0)
    for (const button of buttons) {
      const term = button.element.parentElement
      expect(term?.tagName).toBe('DT')
      expect(term?.nextElementSibling?.tagName).toBe('DD')
      expect(button.attributes('aria-controls')).toBeTruthy()
      expect(button.attributes('aria-controls')).toBe(term?.nextElementSibling?.id)
    }
  })

  test('une seule réponse ouverte à la fois, un second clic la referme', async () => {
    const wrapper = mount(component, { props })
    const buttons = wrapper.findAll('button')
    const last = buttons.length - 1
    const expanded = () => buttons.map((b) => b.attributes('aria-expanded') === 'true')
    const visible = () => wrapper.findAll('dd').map((d) => d.attributes('hidden') === undefined)
    const onlyOpen = (index: number) => buttons.map((_, i) => i === index)

    expect(expanded()).toEqual(onlyOpen(-1))
    expect(visible()).toEqual(onlyOpen(-1))

    for (const index of [0, last]) {
      await buttons[index].trigger('click')
      expect(expanded()).toEqual(onlyOpen(index))
      expect(visible()).toEqual(onlyOpen(index))
    }

    await buttons[last].trigger('click')
    expect(expanded()).toEqual(onlyOpen(-1))
    expect(visible()).toEqual(onlyOpen(-1))
  })

  test('identifiants uniques entre deux sections, conservés à l’hydratation', async () => {
    const createPage = () =>
      createSSRApp({ render: () => h('div', [h(component, props), h(component, props)]) })
    const idsOf = (root: Element) => Array.from(root.querySelectorAll('dd'), (dd) => dd.id)

    const root = document.createElement('div')
    root.innerHTML = await renderToString(createPage())
    const serverIds = idsOf(root)
    expect(serverIds).toHaveLength(root.querySelectorAll('button').length)
    expect(serverIds.every(Boolean)).toBe(true)
    expect(new Set(serverIds).size).toBe(serverIds.length)

    // Hydrate le HTML du serveur : Vue signale tout écart par `warn` ou `error`.
    const serverAnswers = Array.from(root.querySelectorAll('dd'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      createPage().mount(root)
      await nextTick()
      expect(warn).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
      error.mockRestore()
    }
    expect(idsOf(root)).toEqual(serverIds)

    // Les nœuds du serveur sont repris, et le bouton hydraté ouvre sa réponse.
    expect(root.querySelector('dd')).toBe(serverAnswers[0])
    root.querySelector('button')?.click()
    await nextTick()
    expect(serverAnswers[0].hidden).toBe(false)
  })
})
