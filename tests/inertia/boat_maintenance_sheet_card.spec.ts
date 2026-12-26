import { router } from '@inertiajs/vue3'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { h } from 'vue'

/**
 * #1288 — refuser la confirmation supprimait quand même la fiche.
 *
 * Le `<Form>` et le routeur d'Inertia sont ici les **vrais** : le défaut tenait
 * à leur comportement (`<Form>` envoie sa visite sans lire
 * `event.defaultPrevented`), qu'un doublon de `<Form>` masquait. Seul le réseau
 * est remplacé, et c'est lui qu'on observe.
 */
vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (s: string) => s }),
}))

import BoatMaintenanceSheetCard from '../../inertia/components/boats/sheets/BoatMaintenanceSheetCard.vue'

/** Requêtes réellement parties, « MÉTHODE chemin ». */
let requests: string[] = []

/** Enregistre l'envoi et ne répond jamais : la réponse n'est pas le sujet. */
class RecordingXhr {
  upload = { addEventListener() {} }
  #request = ''
  open(method: string, url: string) {
    this.#request = `${method} ${new URL(url, window.location.href).pathname}`
  }
  send() {
    requests.push(this.#request)
  }
  addEventListener() {}
  setRequestHeader() {}
  getAllResponseHeaders() {
    return ''
  }
  abort() {}
}

let wrapper: VueWrapper

function mountCard() {
  wrapper = mount(TuyauProvider, {
    attachTo: document.body,
    props: { client: {} },
    slots: {
      default: () =>
        h(BoatMaintenanceSheetCard, {
          boat: { id: 9 } as never,
          sheet: {
            id: 6,
            type: 'entretien',
            title: 'Entretien annuel',
            status: 'in_progress',
            performedAt: '2026-04-01',
            notes: null,
            items: [],
          },
          canManage: true,
        }),
    },
  })
}

async function clickButton(label: string) {
  const button = wrapper.findAll('button').find((b) => b.text().trim() === label)
  expect(button, `bouton « ${label} » introuvable`).toBeTruthy()
  ;(button!.element as HTMLButtonElement).click()
  await flushPromises()
}

function stubConfirm(answer: boolean) {
  const confirm = vi.fn((_message: string) => answer)
  vi.stubGlobal('confirm', confirm)
  return confirm
}

beforeAll(() => {
  router.init({
    initialPage: { component: 'boats/show', props: { errors: {} }, url: '/boats/9' } as never,
    resolveComponent: () => ({}) as never,
    swapComponent: async () => {},
  })
})

beforeEach(() => {
  requests = []
  vi.stubGlobal('XMLHttpRequest', RecordingXhr)
  mountCard()
})

afterEach(() => {
  router.cancelAll()
  wrapper.unmount()
  vi.unstubAllGlobals()
})

describe('BoatMaintenanceSheetCard — suppression', () => {
  test('refuser la confirmation n’envoie aucune requête', async () => {
    const confirm = stubConfirm(false)

    await clickButton('common.delete')

    expect(confirm.mock.calls).toEqual([['boats.sheets.confirmDelete']])
    expect(requests).toEqual([])
  })

  test('confirmer supprime la fiche, une seule fois', async () => {
    const confirm = stubConfirm(true)

    await clickButton('common.delete')

    expect(confirm.mock.calls).toEqual([['boats.sheets.confirmDelete']])
    expect(requests).toEqual(['DELETE /boats/9/maintenance-sheets/6'])
  })

  test('refuser puis se raviser : le bouton reste utilisable', async () => {
    stubConfirm(false)
    await clickButton('common.delete')
    expect(requests).toEqual([])

    stubConfirm(true)
    await clickButton('common.delete')

    expect(requests).toEqual(['DELETE /boats/9/maintenance-sheets/6'])
  })
})
