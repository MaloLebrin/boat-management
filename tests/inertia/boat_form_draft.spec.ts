import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'

/**
 * Formulaire bateau et aller-retour catalogue (#571).
 *
 * Choisir un constructeur recharge les modèles par une visite partielle qui
 * pose `?brandId=` dans l'URL ; le layout clé la page sur l'URL et la remonte.
 * Sans brouillon, toute la saisie repartait à vide — on ne pouvait plus créer
 * de bateau en passant par le catalogue.
 */
const store = new Map<string, unknown>()

vi.mock('@inertiajs/vue3', () => ({
  router: { reload: vi.fn() },
  useRemember: (data: unknown, key: string) => {
    const state = ref(store.has(key) ? store.get(key) : data)
    return new Proxy(state, {
      get: (target, prop) => (prop === 'value' ? target.value : Reflect.get(target, prop)),
      set: (target, prop, value) => {
        if (prop === 'value') store.set(key, value)
        return Reflect.set(target, prop, value)
      },
    })
  },
}))

vi.mock('~/composables/use_t', async () => {
  const { ref: vueRef } = await import('vue')
  return { useT: () => ({ t: (key: string) => key, locale: vueRef('fr') }) }
})

import BoatFormHullFields from '../../inertia/components/boats/hull/BoatFormHullFields.vue'

const PORTS = [
  {
    id: 4,
    name: 'Concarneau',
    pontoons: [{ id: 40, name: 'A', spots: [{ id: 400, name: 'A1' }] }],
    mouillages: [],
  },
]

function setUrl(search: string) {
  window.history.replaceState({}, '', `/boats/new${search}`)
}

function mountForm(props: Record<string, unknown> = {}) {
  return mount(BoatFormHullFields, {
    props: {
      mode: 'create',
      propulsionType: '',
      showMastHeight: false,
      errors: {},
      countryOptions: [],
      ports: PORTS,
      ...props,
    },
  })
}

function valueOf(w: ReturnType<typeof mountForm>, name: string): string {
  return (w.find(`[name="${name}"]`).element as HTMLInputElement).value
}

beforeEach(() => {
  store.clear()
  setUrl('')
})

describe('brouillon du formulaire bateau', () => {
  test('la saisie survit au remontage de l’aller-retour catalogue', async () => {
    const first = mountForm()
    await first.find('input[name="name"]').setValue('Albatros')
    await first.find('input[name="registrationNumber"]').setValue('CC 12345')
    await first.find('input[name="yearBuilt"]').setValue('2012')
    first.unmount()

    setUrl('?brandId=1')
    const second = mountForm()

    expect(valueOf(second, 'name')).toBe('Albatros')
    expect(valueOf(second, 'registrationNumber')).toBe('CC 12345')
    expect(valueOf(second, 'yearBuilt')).toBe('2012')
  })

  test('la propulsion, tenue par la page, est rendue à la page', async () => {
    const first = mountForm()
    // La page tient la propulsion : on rejoue sa mise à jour par la prop.
    await first.setProps({ propulsionType: 'sailboat' })
    await first.find('input[name="name"]').setValue('Albatros')
    first.unmount()

    setUrl('?brandId=1')
    const second = mountForm()

    expect(second.emitted('update:propulsionType')?.at(-1)).toEqual(['sailboat'])
  })

  test('la place au port est retrouvée après le remontage', async () => {
    store.set('boat-form:new', { touched: true, values: { spotId: '400' } })
    setUrl('?brandId=1')
    const second = mountForm()

    expect((second.find('select#portId').element as HTMLSelectElement).value).toBe('4')
  })

  test('hors aller-retour catalogue, un brouillon abandonné ne ressuscite pas', async () => {
    const first = mountForm()
    await first.find('input[name="name"]').setValue('Albatros')
    first.unmount()

    setUrl('')
    expect(valueOf(mountForm(), 'name')).toBe('')
  })
})
