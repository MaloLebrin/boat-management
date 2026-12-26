import { mount } from '@vue/test-utils'
import { defineComponent, reactive } from 'vue'
import { test, expect, vi } from 'vitest'

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return {
    ...actual,
    usePage: vi.fn(),
  }
})

import { usePage } from '@inertiajs/vue3'
import { useT } from '../../inertia/composables/use_t'

function mountWithProps(props: Record<string, unknown>) {
  vi.mocked(usePage).mockReturnValue({ props } as ReturnType<typeof usePage>)

  let result: ReturnType<typeof useT> | undefined
  mount(
    defineComponent({
      setup() {
        result = useT()
        return {}
      },
      template: '<div />',
    })
  )
  return result!
}

const appT = {
  'navigation_logs.count': '{count, plural, one {# trip} other {# trips}}',
  'greeting': 'Hello {name}',
}

const appTFr = {
  'navigation_logs.count': '{count, plural, one {# sortie} other {# sorties}}',
  'greeting': 'Bonjour {name}',
}

test('returns the key unchanged when it does not exist', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('unknown.key')).toBe('unknown.key')
})

test('interpolates simple {var} placeholders', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('greeting', { name: 'Alice' })).toBe('Hello Alice')
})

test('plural EN: singular branch for count = 1', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('navigation_logs.count', { count: 1 })).toBe('1 trip')
})

test('plural EN: other branch for count = 0', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('navigation_logs.count', { count: 0 })).toBe('0 trips')
})

test('plural EN: other branch for count > 1', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('navigation_logs.count', { count: 3 })).toBe('3 trips')
})

test('plural FR: singular branch for count = 1', () => {
  const { t } = mountWithProps({ appT: appTFr, locale: 'fr' })
  expect(t('navigation_logs.count', { count: 1 })).toBe('1 sortie')
})

test('plural FR: "one" category also covers count = 0 (CLDR fr rule)', () => {
  const { t } = mountWithProps({ appT: appTFr, locale: 'fr' })
  expect(t('navigation_logs.count', { count: 0 })).toBe('0 sortie')
})

test('plural FR: other branch for count > 1', () => {
  const { t } = mountWithProps({ appT: appTFr, locale: 'fr' })
  expect(t('navigation_logs.count', { count: 5 })).toBe('5 sorties')
})

test('plural key is returned raw when called without vars', () => {
  const { t } = mountWithProps({ appT, locale: 'en' })
  expect(t('navigation_logs.count')).toBe('{count, plural, one {# trip} other {# trips}}')
})

/** Résout un message isolé, sans passer par une vraie clé de traduction. */
function translate(message: string, vars: Record<string, string | number>, locale = 'en') {
  return mountWithProps({ appT: { 'test.key': message }, locale }).t('test.key', vars)
}

const TAGS_EN = '{count, plural, =0 {No objects} one {# object} other {# objects}}'
const TAGS_FR = '{count, plural, =0 {Aucun objet} one {# objet} other {# objets}}'

test('plural: exact =0 branch wins over the plural category (#1278)', () => {
  expect(translate(TAGS_EN, { count: '0' })).toBe('No objects')
  // En français, 0 relève de la catégorie `one` : `=0` doit passer devant.
  expect(translate(TAGS_FR, { count: '0' }, 'fr')).toBe('Aucun objet')
})

test('plural: exact branch wins whatever its position', () => {
  const message = '{count, plural, one {# item} other {# items} =1 {A single item} =2 {A pair}}'
  expect(translate(message, { count: 1 })).toBe('A single item')
  expect(translate(message, { count: 2 })).toBe('A pair')
  expect(translate(message, { count: 3 })).toBe('3 items')
})

test('plural: categories still apply next to an exact branch', () => {
  expect(translate(TAGS_EN, { count: '1' })).toBe('1 object')
  expect(translate(TAGS_EN, { count: '4' })).toBe('4 objects')
  expect(translate(TAGS_FR, { count: '1' }, 'fr')).toBe('1 objet')
  expect(translate(TAGS_FR, { count: '4' }, 'fr')).toBe('4 objets')
})

test('plural: a variable inside a branch is interpolated (#1278)', () => {
  const message =
    '{count, plural, one {{formatted} organisation} other {{formatted} organisations}}, démo exclue'
  expect(translate(message, { count: '1', formatted: '1' }, 'fr')).toBe(
    '1 organisation, démo exclue'
  )
  expect(translate(message, { count: '1200', formatted: '1 200' }, 'fr')).toBe(
    '1 200 organisations, démo exclue'
  )
})

test('plural: # and a variable can share a branch', () => {
  const message = '{count, plural, one {# document on {boat}} other {# documents on {boat}}}.'
  expect(translate(message, { count: 2, boat: 'Ariel' })).toBe('2 documents on Ariel.')
})

test('plural: several plurals in the same message', () => {
  const message =
    '{expired, plural, =0 {None expired} other {# expired}} · {soon, plural, =0 {none soon} other {# soon}}'
  expect(translate(message, { expired: 0, soon: 3 })).toBe('None expired · 3 soon')
})

test('plural: in a nested plural, # is the count of the innermost one', () => {
  const message =
    '{count, plural, one {One expires in {days, plural, one {# day} other {# days}}} other {# expire, the first in {days, plural, one {# day} other {# days}}}}'
  expect(translate(message, { count: 1, days: 5 })).toBe('One expires in 5 days')
  expect(translate(message, { count: 3, days: 1 })).toBe('3 expire, the first in 1 day')
})

test('plural: # and braces coming from a value, or # outside a plural, are left alone', () => {
  const message = 'Berth #4: {count, plural, one {# boat, {name}} other {# boats, {name}}}'
  expect(translate(message, { count: 1, name: '#7 {count}' })).toBe('Berth #4: 1 boat, #7 {count}')
})

test('plural: a malformed message is returned without throwing', () => {
  expect(translate('{count, plural, one {# boat', { count: 1 })).toBe('{count, plural, one {# boat')
  expect(translate('{count, plural, }', { count: 1 })).toBe('{count, plural, }')
})

test('locale defaults to "en" when absent from page props', () => {
  const { locale } = mountWithProps({ appT })
  expect(locale.value).toBe('en')
})

/**
 * #1058 — `appT` n'est plus une prop `always()` : un partial reload
 * (`only: [...]`) ne le renvoie pas. Le client Inertia fusionne alors les
 * props reçues dans celles de la page courante (`{ ...courantes, ...reçues }`,
 * même composant) ; une visite complète les remplace. On rejoue ces deux
 * règles sur une page réactive pour vérifier que `t()` ne régresse pas.
 */
function mountOnReactivePage(initialProps: Record<string, unknown>) {
  const page = reactive({ props: initialProps })
  vi.mocked(usePage).mockReturnValue(page as unknown as ReturnType<typeof usePage>)

  let result: ReturnType<typeof useT> | undefined
  mount(
    defineComponent({
      setup() {
        result = useT()
        return {}
      },
      template: '<div />',
    })
  )

  return {
    t: result!.t,
    locale: result!.locale,
    partialReload(received: Record<string, unknown>) {
      page.props = { ...page.props, ...received }
    },
    fullVisit(received: Record<string, unknown>) {
      page.props = received
    },
  }
}

test('keeps translating after a navigation followed by a partial reload without appT', () => {
  const page = mountOnReactivePage({ appT, locale: 'en', boats: [] })
  page.fullVisit({ appT, locale: 'en', notifications: { unreadCount: 0 } })

  // Réponse d'un `router.reload({ only: ['notifications'] })` : les props
  // `always()` (locale) reviennent, le dictionnaire non.
  page.partialReload({ locale: 'en', notifications: { unreadCount: 3 } })

  expect(page.t('greeting', { name: 'Alice' })).toBe('Hello Alice')
  expect(page.t('navigation_logs.count', { count: 2 })).toBe('2 trips')
})

test('keeps translating across several partial reloads in a row', () => {
  const page = mountOnReactivePage({ appT: appTFr, locale: 'fr' })

  page.partialReload({ locale: 'fr', assistantConversation: { conversation: null } })
  page.partialReload({ locale: 'fr', assistantConversation: { conversation: { id: 1 } } })

  expect(page.t('greeting', { name: 'Alice' })).toBe('Bonjour Alice')
})

test('follows the new dictionary when a full visit changes the locale', () => {
  const page = mountOnReactivePage({ appT, locale: 'en' })
  page.partialReload({ locale: 'en' })

  // `POST /locale` est une visite complète : nouveau dictionnaire, nouvelle locale.
  page.fullVisit({ appT: appTFr, locale: 'fr' })

  expect(page.locale.value).toBe('fr')
  expect(page.t('navigation_logs.count', { count: 1 })).toBe('1 sortie')
})
