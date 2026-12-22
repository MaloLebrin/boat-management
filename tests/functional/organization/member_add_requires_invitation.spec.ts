import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { assertFieldErrors, inertiaErrors } from '#tests/support/validation'

/**
 * « Ajouter un membre » passe par une invitation (#1186).
 *
 * L'ancien `POST /organization/members` rattachait directement tout compte
 * trouvé par e-mail : aucun consentement, et un `boat_owner` ajouté ainsi
 * n'avait aucune ligne `boat_owners`. Il n'existe plus : l'écran
 * `/organization/members` envoie une invitation, que l'invité accepte.
 */
test.group('Organization members — ajout par invitation (#1186)', (group) => {
  group.each.setup(() => truncateDb())

  test('POST /organization/members ne rattache plus un compte existant sans son accord', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const target = await UserFactory.create()

    await client
      .post('/organization/members')
      .loginAs(admin)
      .form({ email: target.email, role: 'member' })
      .redirects(0)

    const membership = await OrganizationMembership.query()
      .where('userId', target.id)
      .where('organizationId', admin.organizationId!)
      .first()
    assert.isNull(membership)
  })

  test('POST /organization/members ne crée pas de boat_owner sans bateau', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const target = await UserFactory.create()

    await client
      .post('/organization/members')
      .loginAs(admin)
      .form({ email: target.email, role: 'boat_owner' })
      .redirects(0)

    const membership = await OrganizationMembership.query()
      .where('userId', target.id)
      .where('organizationId', admin.organizationId!)
      .first()
    assert.isNull(membership)
  })

  test("inviter un compte existant crée une invitation en attente, pas d'appartenance", async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const target = await UserFactory.create()

    const response = await client
      .post('/organization/invitations')
      .loginAs(admin)
      .form({ email: target.email, role: 'member' })
      .redirects(0)

    response.assertStatus(302)
    const invitation = await OrganizationInvitation.query()
      .where('organizationId', admin.organizationId!)
      .where('email', target.email)
      .firstOrFail()
    assert.equal(invitation.status, 'pending')

    const membership = await OrganizationMembership.query()
      .where('userId', target.id)
      .where('organizationId', admin.organizationId!)
      .first()
    assert.isNull(membership)
  })

  test('une invitation boat_owner sans bateau est refusée par la validation, sous le champ', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()

    const response = await client
      .post('/organization/invitations')
      .loginAs(admin)
      .form({ email: 'owner@example.com', role: 'boat_owner' })
      .redirects(0)

    assertFieldErrors(assert, response, ['boatIds'])
    assert.equal(inertiaErrors(response).boatIds[0], 'Select at least one boat for a boat owner.')
    assert.isNull(await OrganizationInvitation.query().where('email', 'owner@example.com').first())
  })

  test('une invitation boat_owner avec une liste de bateaux vide est refusée', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()

    const response = await client
      .post('/organization/invitations')
      .loginAs(admin)
      .json({ email: 'owner@example.com', role: 'boat_owner', boatIds: [] })
      .redirects(0)

    assertFieldErrors(assert, response, ['boatIds'])
  })

  test('GET /organization/members fournit les bateaux pour le sélecteur du propriétaire', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()

    const response = await client.get('/organization/members').loginAs(admin).withInertia()

    response.assertStatus(200)
    const props = response.inertiaProps as { boatOptions: { id: number; name: string }[] }
    assert.deepEqual(props.boatOptions, [{ id: boat.id, name: boat.name }])
  })
})
