import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { assertPageContract } from '#tests/support/inertia_page'
import type { InvitationAcceptPageProps } from '#shared/types/organization'
import type { ApiResponse } from '@japa/api-client'
import type { Assert } from '@japa/assert'

/**
 * La page tape ses props avec `InvitationAcceptPageProps` (#1112), un type
 * nommé que `requiredPropsOf` ne sait pas lire : la liste est donc tenue ici,
 * et `satisfies` la rattache au type — une prop ajoutée au type sans être
 * ajoutée ici casse la compilation.
 */
const PAGE_PROPS = {
  error: true,
  invitation: true,
  isAuthenticated: true,
  accountExists: true,
  token: true,
} satisfies Record<keyof InvitationAcceptPageProps, true>

function assertInvitationPage(assert: Assert, response: ApiResponse) {
  assertPageContract(assert, response, 'invitations/accept', { derive: false })
  const props = response.inertiaProps as Record<string, unknown>
  for (const name of Object.keys(PAGE_PROPS)) {
    assert.property(props, name)
  }
}

/**
 * Contrat de la page d'acceptation d'invitation (#689).
 *
 * ⚠️ Ce composant est rendu depuis **cinq** endroits du contrôleur — jeton
 * absent, invitation valide, introuvable, expirée, déjà utilisée — avec la même
 * forme de props et une prop `error` qui seule les distingue. Épingler le
 * composant ne distingue donc pas les cinq états : ce test fige le contrat de
 * props, pas la sémantique de chaque état, et il ne faut pas lire ici une
 * couverture qu'il n'apporte pas.
 */

test.group('Invitations page contract (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('GET /invitations/accept without a token renders invitations/accept', async ({
    client,
    assert,
  }) => {
    assertInvitationPage(assert, await client.get('/invitations/accept').withInertia())
  })

  test('GET /invitations/accept with an unknown token renders the same page', async ({
    client,
    assert,
  }) => {
    assertInvitationPage(
      assert,
      await client.get('/invitations/accept?token=unknown').withInertia()
    )
  })
})
