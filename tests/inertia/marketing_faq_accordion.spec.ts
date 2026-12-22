import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { createSSRApp, h, type Component } from 'vue'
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

  test('identifiants uniques entre deux sections, stables du serveur au client', async () => {
    const createPage = () =>
      createSSRApp({ render: () => h('div', [h(component, props), h(component, props)]) })
    const idsOf = (root: Element) => Array.from(root.querySelectorAll('dd'), (dd) => dd.id)

    const root = document.createElement('div')
    root.innerHTML = await renderToString(createPage())
    const serverIds = idsOf(root)
    expect(serverIds).toHaveLength(root.querySelectorAll('button').length)
    expect(serverIds.every(Boolean)).toBe(true)
    expect(new Set(serverIds).size).toBe(serverIds.length)

    const clientRoot = document.createElement('div')
    createPage().mount(clientRoot)
    expect(idsOf(clientRoot)).toEqual(serverIds)
  })
})
