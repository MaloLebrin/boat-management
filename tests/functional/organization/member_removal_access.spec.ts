import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import { truncateDb } from '#tests/utils/db'
import OrganizationMembership from '#models/organization_membership'
import OrganizationInvitationService from '#services/organization_invitation_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser, createBoatOwnerUser, createMemberUser } from '#tests/functional/helpers'
import type User from '#models/user'
import type { ApiClient } from '@japa/api-client'

/**
 * Un membre retiré perd l'accès tout de suite, et aucune page ne le lui rend
 * (#1283) : `users.organization_id` gardait l'accès ouvert, et l'annuaire
 * recréait son adhésion en `admin`.
 */
async function removeMember(client: ApiClient, admin: User, member: User) {
  const membership = await OrganizationMembership.query()
    .where('userId', member.id)
    .where('organizationId', admin.organizationId!)
    .firstOrFail()
  const response = await client
    .delete(`/organization/members/${membership.id}`)
    .loginAs(admin)
    .redirects(0)
  response.assertStatus(302)
  await member.refresh()
}

function rolesIn(organizationId: number) {
  return OrganizationMembership.query().where('organizationId', organizationId).orderBy('userId')
}

async function ownedBoatIds(user: User): Promise<number[]> {
  const boats = await user.related('ownedBoats').query().orderBy('boats.id')
  return boats.map((boat) => boat.id)
}

test.group('Organization members — accès après un retrait (#1283)', (group) => {
  group.each.setup(() => truncateDb())

  test('le membre n’a plus d’organisation, et l’annuaire ne recrée pas son adhésion', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()
    const before = await client.get(`/boats/${boat.id}`).loginAs(member).withInertia()
    before.assertStatus(200)

    await removeMember(client, admin, member)

    assert.isNull(member.organizationId)
    const denied = await client.get(`/boats/${boat.id}`).loginAs(member).redirects(0)
    assert.include([302, 403, 404], denied.status())
    for (const viewer of [admin, member]) {
      await client.get('/settings/members').loginAs(viewer).withInertia()
      await client.get('/organization/members').loginAs(viewer).withInertia()
    }
    const memberships = await rolesIn(admin.organizationId!)
    assert.deepEqual(
      memberships.map((m) => m.userId),
      [admin.id]
    )
  })

  test('il bascule sur la plus ancienne de ses autres organisations', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    const [first, second] = [await createAdminUser(), await createAdminUser()]
    for (const other of [first, second]) {
      await OrganizationMembership.create({
        userId: member.id,
        organizationId: other.organizationId!,
        role: 'mechanic',
      })
    }

    await removeMember(client, admin, member)

    assert.equal(member.organizationId, first.organizationId)
    assert.equal(await member.getEffectiveRoleInOrg(first.organizationId!), 'mechanic')
    assert.isNull(await member.getEffectiveRoleInOrg(admin.organizationId!))
  })

  test('son organisation active ne change pas si on le retire d’une autre', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const member = await createAdminUser()
    const home = member.organizationId
    await OrganizationMembership.create({
      userId: member.id,
      organizationId: admin.organizationId!,
      role: 'member',
    })

    await removeMember(client, admin, member)

    assert.equal(member.organizationId, home)
  })

  test('un propriétaire retiré perd ses bateaux, et peut être réinvité sur d’autres', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const elsewhere = await createAdminUser()
    const [boat, other, foreign] = [
      await BoatFactory.merge({ organizationId: admin.organizationId! }).create(),
      await BoatFactory.merge({ organizationId: admin.organizationId! }).create(),
      await BoatFactory.merge({ organizationId: elsewhere.organizationId! }).create(),
    ]
    await owner.related('ownedBoats').attach([boat.id, foreign.id])
    const before = await client.get(`/owner/boats/${boat.id}`).loginAs(owner).withInertia()
    before.assertStatus(200)

    await removeMember(client, admin, owner)

    assert.deepEqual(await ownedBoatIds(owner), [foreign.id])
    const denied = await client.get(`/owner/boats/${boat.id}`).loginAs(owner).redirects(0)
    denied.assertStatus(302)

    // Lignes laissées par un retrait d’avant le correctif : l’invitation les remplace.
    await owner.related('ownedBoats').attach([boat.id, other.id])
    const invitations = await app.container.make(OrganizationInvitationService)
    const { plainToken } = await invitations.create(
      admin.organizationId!,
      admin.id,
      owner.email,
      'boat_owner',
      [other.id]
    )
    await invitations.accept(plainToken, owner.id)
    assert.deepEqual(await ownedBoatIds(owner), [other.id, foreign.id])
  })

  test('un compte sans adhésion est réparé en `member` quand un admin existe', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const drifted = await UserFactory.merge({ organizationId: admin.organizationId! }).create()

    const response = await client.get('/settings/members').loginAs(drifted).withInertia()

    response.assertStatus(200)
    const repaired = await OrganizationMembership.findByOrFail('userId', drifted.id)
    assert.equal(repaired.role, 'member')
  })

  test('sans aucun admin, seul le compte le plus ancien le devient', async ({ client, assert }) => {
    const owner = await UserFactory.with('organization').create()
    const other = await UserFactory.merge({ organizationId: owner.organizationId! }).create()

    await client.get('/settings/members').loginAs(other).withInertia()

    const memberships = await rolesIn(owner.organizationId!)
    assert.deepEqual(
      memberships.map((m) => [m.userId, m.role]),
      [
        [owner.id, 'admin'],
        [other.id, 'member'],
      ]
    )
  })

  test('aucune page ne plante pour un compte sans organisation', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    await removeMember(client, admin, member)

    const routes = Object.values(router.toJSON())
      .flat()
      .filter((route) => route.methods.includes('GET') && !/[:*]/.test(route.pattern))
      .map((route) => route.pattern)
      .filter((pattern) => !/^\/?(__|api\/|dev|demo|logout)/.test(pattern))
    assert.isAbove(routes.length, 50)

    const failures: string[] = []
    for (const pattern of routes) {
      const response = await client.get(pattern).loginAs(member).withInertia().redirects(0)
      if (response.status() >= 500) failures.push(`${pattern} → ${response.status()}`)
    }
    assert.deepEqual(failures, [])
  }).timeout(120_000)
})
