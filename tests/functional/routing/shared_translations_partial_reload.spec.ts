import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'

interface InertiaPageBody {
  component: string
  props: Record<string, unknown>
}

/**
 * #1058 — le dictionnaire i18n (`appT`, ≥ 320 Ko) était partagé en `always()` :
 * il repartait sur chaque partial reload `only: [...]`, alors que le client
 * Inertia garde déjà celui de la visite complète. Ces tests figent le contrat :
 * présent sur une visite complète, absent d'un partial reload qui ne le
 * demande pas.
 */
async function visitLogin(client: ApiClient): Promise<InertiaPageBody> {
  const response = await client.get('/login').cookie('locale', 'fr').withInertia()
  response.assertStatus(200)
  return response.body() as InertiaPageBody
}

test.group('Props partagées — appT hors des partial reloads (functional, #1058)', () => {
  test('une visite complète porte le dictionnaire client, sans les namespaces backend', async ({
    client,
    assert,
  }) => {
    const page = await visitLogin(client)
    const appT = page.props.appT as Record<string, string>

    assert.isObject(appT)
    assert.isString(appT['auth.login.title'])
    const namespaces = new Set(Object.keys(appT).map((key) => key.split('.')[0]))
    for (const backendOnly of [
      'flash',
      'marketing',
      'validator',
      'csv',
      'featureFlags',
      'emails',
    ]) {
      assert.isFalse(namespaces.has(backendOnly), `${backendOnly} ne doit pas partir au front`)
    }
  })

  test('un partial reload (X-Inertia-Partial-Data) ne contient plus appT', async ({
    client,
    assert,
  }) => {
    const { component } = await visitLogin(client)

    const response = await client
      .get('/login')
      .cookie('locale', 'fr')
      .withInertia()
      .header('X-Inertia-Partial-Component', component)
      .header('X-Inertia-Partial-Data', 'errors')
    response.assertStatus(200)

    const props = (response.body() as InertiaPageBody).props
    assert.notProperty(props, 'appT')
    // Les props `always()` continuent de partir : la locale reste connue du front.
    assert.equal(props.locale, 'fr')
    assert.property(props, 'flash')
  })

  test('un partial reload qui demande appT le reçoit', async ({ client, assert }) => {
    const { component } = await visitLogin(client)

    const response = await client
      .get('/login')
      .cookie('locale', 'fr')
      .withInertia()
      .header('X-Inertia-Partial-Component', component)
      .header('X-Inertia-Partial-Data', 'appT')
    response.assertStatus(200)

    const appT = (response.body() as InertiaPageBody).props.appT as Record<string, string>
    assert.isString(appT['auth.login.title'])
  })

  test('des en-têtes partiels visant un autre composant rendent une visite complète', async ({
    client,
    assert,
  }) => {
    // Cas d'une mutation `only: [...]` redirigée vers une autre page : le
    // client n'a pas de props à fusionner, le dictionnaire doit donc repartir.
    const response = await client
      .get('/login')
      .cookie('locale', 'fr')
      .withInertia()
      .header('X-Inertia-Partial-Component', 'boats/index')
      .header('X-Inertia-Partial-Data', 'boats')
    response.assertStatus(200)

    assert.property((response.body() as InertiaPageBody).props, 'appT')
  })
})
