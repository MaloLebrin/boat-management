import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import { test, expect, vi, describe } from 'vitest'

/**
 * Pavillon d'un bateau et pays d'un port en liste fermée (#580).
 *
 * La liste arrive du serveur dans la prop `countryOptions` (#1190) ; sa
 * construction (tri, libellés) est testée dans `tests/unit/helpers/countries.spec.ts`.
 */

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (key: string) => key, locale: computed(() => 'fr') }),
}))

vi.mock('@inertiajs/vue3', () => ({
  useForm: (data: Record<string, unknown>) => ({ ...data, errors: {}, processing: false }),
  Head: { template: '<div><slot /></div>' },
  router: { reload: vi.fn() },
}))

import { COUNTRY_CODES } from '../../shared/constants/countries'
import { countryOptions } from '../../shared/helpers/countries'
import BoatFormLegalFields from '../../inertia/components/boats/hull/BoatFormLegalFields.vue'
import PortsEdit from '../../inertia/pages/ports/edit.vue'
import PortsNew from '../../inertia/pages/ports/new.vue'

const OPTIONS = countryOptions('fr')

/**
 * Ce qu'enverrait un serveur dont l'ICU n'est pas celui du navigateur : ordre et
 * libellés que l'environnement de test ne produirait pas lui-même.
 */
const FOREIGN_ICU_OPTIONS = [
  { value: 'IO', label: 'Terr. brit. océan Indien' },
  { value: 'TF', label: 'Terres australes' },
  { value: 'DE', label: 'Allemagne (serveur)' },
]

function mountLegalFields(flagCountry = '') {
  return mount(BoatFormLegalFields, {
    props: {
      errors: {},
      navigationCategory: '',
      maxPersons: '',
      hullIdentificationNumber: '',
      francisationNumber: '',
      flagCountry,
      countryOptions: OPTIONS,
    },
  })
}

describe('BoatFormLegalFields — pavillon', () => {
  test('rend un select pays et non plus un champ texte libre', () => {
    const w = mountLegalFields()

    expect(w.find('select#flagCountry').exists()).toBe(true)
    expect(w.find('select[name="flagCountry"]').exists()).toBe(true)
    expect(w.find('input[name="flagCountry"]').exists()).toBe(false)
  })

  test('propose les 249 pays plus une option vide', () => {
    const options = mountLegalFields().findAll('select#flagCountry option')

    expect(options.length).toBe(COUNTRY_CODES.length + 1)
    expect(options[0].attributes('value')).toBe('')
  })

  test('ouvre la liste sur les pavillons maritimes courants, pas sur l’alphabet', () => {
    const options = mountLegalFields().findAll('select#flagCountry option')
    const values = options.slice(1, 12).map((o) => o.attributes('value'))

    expect(values).toEqual(['FR', 'GB', 'BE', 'NL', 'DE', 'ES', 'IT', 'PT', 'CH', 'MT', 'PL'])
  })

  test('rend les libellés dans la locale de l’app', () => {
    const options = mountLegalFields().findAll('select#flagCountry option')

    expect(options[1].text()).toBe('France')
    expect(options.find((o) => o.attributes('value') === 'DE')!.text()).toBe('Allemagne')
  })

  test('présélectionne la valeur déjà enregistrée', () => {
    expect(mountLegalFields('IT').find<HTMLSelectElement>('select#flagCountry').element.value).toBe(
      'IT'
    )
  })
})

describe('Formulaire port — pays', () => {
  test('rend un select pays sans le maxlength qui bloquait la saisie à 2 caractères', () => {
    const w = mount(PortsNew, { props: { countryOptions: OPTIONS } })

    expect(w.find('select#country').exists()).toBe(true)
    expect(w.find('select[name="country"]').exists()).toBe(true)
    expect(w.find('input[name="country"]').exists()).toBe(false)
    expect(w.find('select#country').attributes('maxlength')).toBeUndefined()
  })

  test('propose la même liste que le formulaire bateau, option vide comprise', () => {
    const options = mount(PortsNew, { props: { countryOptions: OPTIONS } }).findAll(
      'select#country option'
    )

    expect(options.length).toBe(COUNTRY_CODES.length + 1)
    expect(options[0].attributes('value')).toBe('')
    expect(options[1].attributes('value')).toBe('FR')
    expect(options[1].text()).toBe('France')
  })

  /**
   * #1190 : reconstruite avec l'ICU du navigateur, la liste divergeait du HTML
   * serveur et une `<option>` gardait la `value` d'un pays sous le nom d'un autre.
   */
  test('rend la liste du serveur telle quelle, sans la traduire ni la retrier', () => {
    const port = { id: 1, name: 'Port', city: null, country: 'TF', address: null, notes: null }
    const wrappers = [
      mount(PortsNew, { props: { countryOptions: FOREIGN_ICU_OPTIONS } }),
      mount(PortsEdit, {
        props: { port: port as never, countryOptions: FOREIGN_ICU_OPTIONS },
      }),
    ]

    for (const w of wrappers) {
      const rendered = w
        .findAll('select#country option')
        .slice(1)
        .map((o) => ({ value: o.attributes('value'), label: o.text() }))
      expect(rendered).toEqual(FOREIGN_ICU_OPTIONS)
    }
    expect(wrappers[1].find<HTMLSelectElement>('select#country').element.value).toBe('TF')
  })
})
