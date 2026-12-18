import { test } from '@japa/runner'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import type User from '#models/user'
import type { AdminActionRow } from '#shared/types/admin'
import db from '@adonisjs/lucid/services/db'

/**
 * Journal des actions admin `/admin/actions` (#1127) : les écritures du
 * back-office y laissent une entrée ; seul un admin plateforme le lit, et rien
 * n'en sort côté client.
 */

async function createPlatformAdmin(email?: string): Promise<User> {
  const user = await UserFactory.merge(email ? { email } : {}).create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

test.group('Admin — journal des actions (#1127)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme comme pour un admin d’organisation', async ({ client }) => {
    const anonymous = await client.get('/admin/actions').redirects(0)
    anonymous.assertStatus(404)

    const orgAdmin = await createAdminUser('enterprise')
    const response = await client.get('/admin/actions').loginAs(orgAdmin).redirects(0)
    response.assertStatus(404)
  })

  test('une modification de flag depuis l’écran crée une entrée, IP comprise', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin('ops@example.test')
    const org = await OrganizationFactory.merge({ name: 'Marina Beta' }).create()

    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: false })
      .redirects(0)
    await client
      .put('/admin/feature-flags/csvImport/overrides')
      .loginAs(admin)
      .form({ organizationId: org.id, enabled: true })
      .redirects(0)
    await client
      .delete(`/admin/feature-flags/csvImport/overrides/${org.id}`)
      .loginAs(admin)
      .redirects(0)

    const response = await client.get('/admin/actions').loginAs(admin).withInertia()
    response.assertStatus(200)
    response.assertInertiaComponent('admin/actions/index')

    const actions = response.inertiaProps.actions as { data: AdminActionRow[] }
    assert.deepEqual(
      actions.data.map((row) => [row.action, row.organizationName, row.metadata]),
      [
        ['featureFlagOverrideRemoved', 'Marina Beta', { before: true, after: null }],
        ['featureFlagOverrideSet', 'Marina Beta', { before: null, after: true }],
        ['featureFlagGlobalSet', null, { before: null, after: false }],
      ]
    )
    const [first] = actions.data
    assert.equal(first.targetId, 'csvImport')
    assert.equal(first.targetLabel, 'CSV / Excel import')
    assert.equal(first.adminEmail, 'ops@example.test')
    assert.isString(first.ipAddress)
    assert.deepEqual(response.inertiaProps.admins, [{ id: admin.id, label: 'ops@example.test' }])
    assert.deepEqual(response.inertiaProps.organizations, [{ id: org.id, label: 'Marina Beta' }])
  })

  test('une écriture refusée par la validation ne crée aucune entrée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()

    await client
      .put('/admin/feature-flags/csvImport/overrides')
      .loginAs(admin)
      .form({ organizationId: 999_999, enabled: true })
      .redirects(0)

    const rows = await db.from('platform_admin_actions').count('* as total')
    assert.equal(Number(rows[0].total), 0)
  })

  test('filtres par admin, par action et par organisation', async ({ client, assert }) => {
    const alice = await createPlatformAdmin('alice@example.test')
    const bob = await createPlatformAdmin('bob@example.test')
    const org = await OrganizationFactory.create()

    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(alice)
      .form({ enabled: false })
      .redirects(0)
    await client
      .put('/admin/feature-flags/csvImport/overrides')
      .loginAs(bob)
      .form({ organizationId: org.id, enabled: true })
      .redirects(0)

    async function list(qs: string) {
      const response = await client.get(`/admin/actions?${qs}`).loginAs(alice).withInertia()
      response.assertStatus(200)
      return (response.inertiaProps.actions as { data: AdminActionRow[] }).data
    }

    const byBob = await list(`admin=${bob.id}`)
    assert.deepEqual(
      byBob.map((row) => row.adminEmail),
      ['bob@example.test']
    )
    const globals = await list('action=featureFlagGlobalSet')
    assert.deepEqual(
      globals.map((row) => row.adminEmail),
      ['alice@example.test']
    )
    const onOrg = await list(`organization=${org.id}`)
    assert.deepEqual(
      onOrg.map((row) => row.action),
      ['featureFlagOverrideSet']
    )
    assert.lengthOf(await list('action=nope&admin=abc'), 2)

    const response = await client
      .get(`/admin/actions?admin=${bob.id}&page=4`)
      .loginAs(alice)
      .withInertia()
    assert.deepEqual(response.inertiaProps.filters, {
      admin: bob.id,
      action: '',
      organization: null,
      page: 1,
    })
  })

  test('une action sur un compte affiche son adresse comme cible (#1135)', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin('ops@example.test')
    const target = await UserFactory.merge({ email: 'cible@example.test' }).create()
    await client.post(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)

    const response = await client.get('/admin/actions').loginAs(admin).withInertia()
    const [row] = (response.inertiaProps.actions as { data: AdminActionRow[] }).data
    assert.equal(row.action, 'userSuspended')
    assert.equal(row.targetType, 'user')
    assert.equal(row.targetId, String(target.id))
    assert.equal(row.targetLabel, 'cible@example.test')
    assert.notProperty(row, 'targetUserEmail')
  })

  test('le journal ne sort jamais côté client', async ({ client, assert }) => {
    const admin = await createPlatformAdmin('journal-author@example.test')
    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: false })
      .redirects(0)

    const orgAdmin = await createAdminUser('enterprise')
    const page = await client.get('/dashboard').loginAs(orgAdmin).withInertia()
    page.assertStatus(200)
    // Les libellés `admin.*` partent avec `appT` comme tout namespace d'écran :
    // c'est la donnée du journal qui ne doit pas sortir, pas ses clés de traduction.
    assert.notProperty(page.inertiaProps, 'actions')
    assert.notInclude(JSON.stringify(page.inertiaProps), 'journal-author@example.test')

    const auditLogs = await db.from('audit_logs').count('* as total')
    assert.equal(Number(auditLogs[0].total), 0)
  })
})
