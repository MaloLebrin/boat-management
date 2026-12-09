import { test } from '@japa/runner'
import FeatureFlag from '#models/feature_flag'
import FeatureFlagOverride from '#models/feature_flag_override'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import type User from '#models/user'

/**
 * Back-office plateforme `/admin/feature-flags` (#1104) : réservé aux comptes
 * `is_platform_admin`, 404 pour tout autre — anonyme et admin d'organisation
 * compris.
 */

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

test.group('Admin — accès (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  test('un visiteur anonyme reçoit 404 sur /admin/*', async ({ client }) => {
    for (const path of ['/admin', '/admin/feature-flags', '/admin/feature-flags/csvImport']) {
      const response = await client.get(path).redirects(0)
      response.assertStatus(404)
    }
    const write = await client.put('/admin/feature-flags/csvImport').redirects(0)
    write.assertStatus(404)
  })

  test('un admin d’organisation reçoit 404, lecture comme écriture', async ({ client, assert }) => {
    const orgAdmin = await createAdminUser('enterprise')

    const read = await client.get('/admin/feature-flags').loginAs(orgAdmin).redirects(0)
    read.assertStatus(404)
    const write = await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(orgAdmin)
      .form({ enabled: false })
      .redirects(0)
    write.assertStatus(404)
    assert.isNull(await FeatureFlag.find('csvImport'))
  })

  test('un admin plateforme accède à la liste et au détail', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const list = await client.get('/admin/feature-flags').loginAs(admin).withInertia()
    list.assertStatus(200)
    list.assertInertiaComponent('admin/feature_flags/index')
    const flags = list.inertiaProps.flags as { key: string; label: string; globalEnabled: null }[]
    assert.equal(flags[0].key, 'csvImport')
    assert.equal(flags[0].label, 'CSV / Excel import')
    assert.isNull(flags[0].globalEnabled)

    const show = await client.get('/admin/feature-flags/csvImport').loginAs(admin).withInertia()
    show.assertStatus(200)
    show.assertInertiaComponent('admin/feature_flags/show')
  })

  test('un flag inconnu redirige avec un flash', async ({ client }) => {
    const admin = await createPlatformAdmin()

    const response = await client.get('/admin/feature-flags/nope').loginAs(admin).redirects(0)
    response.assertStatus(302)
    response.assertHeader('location', '/admin/feature-flags')
  })
})

test.group('Admin — écritures (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  test('couper puis rouvrir l’état global, tracé par updated_by', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const off = await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: false })
      .redirects(0)
    off.assertStatus(302)
    const row = await FeatureFlag.findOrFail('csvImport')
    assert.isFalse(row.enabled)
    assert.equal(row.updatedBy, admin.id)

    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: true })
      .redirects(0)
    const reopened = await FeatureFlag.findOrFail('csvImport')
    assert.isTrue(reopened.enabled)
  })

  test('poser, lister et retirer une exception d’organisation', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({ name: 'Marina Beta' }).create()

    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: false })
      .redirects(0)
    const stored = await client
      .put('/admin/feature-flags/csvImport/overrides')
      .loginAs(admin)
      .form({ organizationId: org.id, enabled: true })
      .redirects(0)
    stored.assertStatus(302)

    // La coupure globale n'efface pas l'exception : l'écran l'affiche.
    const show = await client
      .get('/admin/feature-flags/csvImport?q=beta')
      .loginAs(admin)
      .withInertia()
    const flag = show.inertiaProps.flag as {
      effectiveEnabled: boolean
      forcedOnCount: number
      overrides: { organizationId: number; organizationName: string; enabled: boolean }[]
    }
    assert.isFalse(flag.effectiveEnabled)
    assert.equal(flag.forcedOnCount, 1)
    assert.equal(flag.overrides[0].organizationName, 'Marina Beta')
    assert.deepEqual(show.inertiaProps.organizationResults, [{ id: org.id, name: 'Marina Beta' }])

    const removed = await client
      .delete(`/admin/feature-flags/csvImport/overrides/${org.id}`)
      .loginAs(admin)
      .redirects(0)
    removed.assertStatus(302)
    assert.isNull(await FeatureFlagOverride.query().where('organizationId', org.id).first())
  })

  test('une valeur invalide ou une organisation absente ne touche à rien', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()

    await client
      .put('/admin/feature-flags/csvImport')
      .loginAs(admin)
      .form({ enabled: 'peut-être' })
      .redirects(0)
    assert.isNull(await FeatureFlag.find('csvImport'))

    await client
      .put('/admin/feature-flags/csvImport/overrides')
      .loginAs(admin)
      .form({ organizationId: 999_999, enabled: true })
      .redirects(0)
    assert.lengthOf(await FeatureFlagOverride.all(), 0)
  })
})

test.group('Admin — is_platform_admin (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  test('le champ ne peut pas être modifié via le profil', async ({ client, assert }) => {
    const user = await UserFactory.create()

    await client
      .put('/settings/profile')
      .loginAs(user)
      .form({ fullName: 'Nouveau Nom', isPlatformAdmin: true })
      .redirects(0)

    await user.refresh()
    assert.equal(user.fullName, 'Nouveau Nom')
    assert.isFalse(user.isPlatformAdmin)
  })

  test('le champ n’est jamais sérialisé', async ({ assert }) => {
    const user = await UserFactory.create()
    user.isPlatformAdmin = true
    await user.save()

    assert.notProperty(user.serialize(), 'isPlatformAdmin')
  })
})
