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
