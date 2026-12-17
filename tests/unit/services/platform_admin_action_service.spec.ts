import { test } from '@japa/runner'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { FeatureFlagOverrideNotFoundError } from '#exceptions/feature_flag_errors'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import type { PlatformAdminActor } from '#shared/types/admin'
import { truncateDb } from '#tests/utils/db'
import db from '@adonisjs/lucid/services/db'

/**
 * Journal des actions admin (#1127) : `record()` et son appel par les
 * écritures du back-office, dans la même transaction que l'écriture.
 */
test.group('PlatformAdminActionService (#1127)', (group) => {
  group.each.setup(() => truncateDb())

  const journal = new PlatformAdminActionService()
  const flags = new FeatureFlagService(journal)

  async function actor(ipAddress: string | null = '203.0.113.9'): Promise<PlatformAdminActor> {
    const user = await UserFactory.create()
    return { userId: user.id, ipAddress }
  }

  function allEntries() {
    return journal.search({ admin: null, action: '', organization: null, page: 1 })
  }

  test('record() consigne auteur, action, cible, organisation, avant/après et IP', async ({
    assert,
  }) => {
    const admin = await actor()
    const org = await OrganizationFactory.create()

    await journal.record(admin, {
      action: 'featureFlagOverrideSet',
      targetType: 'featureFlag',
      targetId: 'csvImport',
      organizationId: org.id,
      metadata: { before: null, after: true },
    })

    const { records, meta } = await allEntries()
    assert.equal(meta.total, 1)
    assert.containsSubset(records[0], {
      action: 'featureFlagOverrideSet',
      targetType: 'featureFlag',
      targetId: 'csvImport',
      adminUserId: admin.userId,
      organizationId: org.id,
      organizationName: org.name,
      metadata: { before: null, after: true },
      ipAddress: '203.0.113.9',
    })
    assert.isString(records[0].adminEmail)
    assert.isNotEmpty(records[0].createdAt)
  })

  test('chaque écriture de flag laisse une entrée avec la valeur avant/après', async ({
    assert,
  }) => {
    const admin = await actor()
    const org = await OrganizationFactory.create()

    await flags.setGlobal('csvImport', false, admin)
    await flags.setGlobal('csvImport', true, admin)
    await flags.setOverride('csvImport', org.id, false, admin)
    await flags.setOverride('csvImport', org.id, true, admin)
    await flags.removeOverride('csvImport', org.id, admin)

    const { records } = await allEntries()
    assert.deepEqual(
      records.map((record) => [record.action, record.organizationId, record.metadata]),
      [
        ['featureFlagOverrideRemoved', org.id, { before: true, after: null }],
        ['featureFlagOverrideSet', org.id, { before: false, after: true }],
        ['featureFlagOverrideSet', org.id, { before: null, after: false }],
        ['featureFlagGlobalSet', null, { before: false, after: true }],
        ['featureFlagGlobalSet', null, { before: null, after: false }],
      ]
    )
  })

  test('une écriture refusée ne laisse aucune entrée', async ({ assert }) => {
    const admin = await actor()
    const org = await OrganizationFactory.create()

    await assert.rejects(
      () => flags.removeOverride('csvImport', org.id, admin),
      FeatureFlagOverrideNotFoundError
    )
    await assert.rejects(() => flags.setGlobal('nope', true, admin))

    const { meta } = await allEntries()
    assert.equal(meta.total, 0)
  })

  test('filtres par admin, par action et par organisation', async ({ assert }) => {
    const alice = await actor()
    const bob = await actor(null)
    const org = await OrganizationFactory.create()
    const other = await OrganizationFactory.create()

    await flags.setGlobal('csvImport', false, alice)
    await flags.setOverride('csvImport', org.id, true, alice)
    await flags.setOverride('csvImport', other.id, true, bob)

    const base = { admin: null, action: '' as const, organization: null, page: 1 }
    const byBob = await journal.search({ ...base, admin: bob.userId })
    assert.deepEqual(
      byBob.records.map((record) => record.organizationId),
      [other.id]
    )
    assert.isNull(byBob.records[0].ipAddress)

    const globals = await journal.search({ ...base, action: 'featureFlagGlobalSet' })
    assert.deepEqual(
      globals.records.map((record) => record.adminUserId),
      [alice.userId]
    )

    const onOrg = await journal.search({ ...base, organization: org.id })
    assert.deepEqual(
      onOrg.records.map((record) => record.action),
      ['featureFlagOverrideSet']
    )
  })

  test('une page au-delà de la dernière rend la dernière', async ({ assert }) => {
    const admin = await actor()
    await flags.setGlobal('csvImport', false, admin)

    const page = await journal.search({ admin: null, action: '', organization: null, page: 9 })
    assert.equal(page.meta.currentPage, 1)
    assert.lengthOf(page.records, 1)
  })

  test('l’entrée survit à la suppression de l’organisation et de l’auteur', async ({ assert }) => {
    const admin = await actor()
    const org = await OrganizationFactory.create()
    await flags.setOverride('csvImport', org.id, true, admin)

    await db.from('feature_flag_overrides').where('organization_id', org.id).delete()
    await db.from('organizations').where('id', org.id).delete()
    await db.from('users').where('id', admin.userId).delete()

    const { records } = await allEntries()
    assert.lengthOf(records, 1)
    assert.equal(records[0].organizationId, org.id)
    assert.isNull(records[0].organizationName)
    assert.isNull(records[0].adminEmail)
    assert.deepEqual(await journal.organizationOptions(), [{ id: org.id, label: `#${org.id}` }])
    assert.deepEqual(await journal.adminOptions(), [
      { id: admin.userId, label: `#${admin.userId}` },
    ])
  })

  test('normalizeFilters ignore les valeurs inconnues ou invalides', ({ assert }) => {
    assert.deepEqual(
      journal.normalizeFilters({ admin: '-3', action: 'drop', organization: 'abc', page: '0' }),
      { admin: null, action: '', organization: null, page: 1 }
    )
    assert.deepEqual(
      journal.normalizeFilters({
        admin: '7',
        action: 'featureFlagOverrideRemoved',
        organization: '42',
        page: '2',
      }),
      { admin: 7, action: 'featureFlagOverrideRemoved', organization: 42, page: 2 }
    )
  })
})
