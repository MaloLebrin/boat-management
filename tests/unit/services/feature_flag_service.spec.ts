import { test } from '@japa/runner'
import FeatureFlag from '#models/feature_flag'
import FeatureFlagOverride from '#models/feature_flag_override'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  FeatureFlagOrganizationNotFoundError,
  FeatureFlagOverrideNotFoundError,
  FeatureUnavailableError,
  UnknownFeatureFlagError,
} from '#exceptions/feature_flag_errors'
import { FEATURE_FLAGS } from '#shared/constants/feature_flags'
import { FEATURE_FLAG_KEYS } from '#shared/types/feature_flag'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { truncateDb } from '#tests/utils/db'

/**
 * Résolution des feature flags (#1104) : exception d'organisation > état global
 * > défaut du code. Chaque lecture passe par la base — aucun cache de process.
 */
test.group('FeatureFlagService (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  const service = new FeatureFlagService(new PlatformAdminActionService())

  test('sans rien en base, le défaut déclaré dans le code s’applique', async ({ assert }) => {
    const org = await OrganizationFactory.create()

    assert.equal(
      await service.isEnabled('csvImport', org.id),
      FEATURE_FLAGS.csvImport.defaultEnabled
    )
    assert.equal(await service.isEnabled('csvImport', null), FEATURE_FLAGS.csvImport.defaultEnabled)
  })

  test('l’état global l’emporte sur le défaut', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.create()
    const admin = { userId: user.id, ipAddress: null }

    await service.setGlobal('csvImport', false, admin)
    assert.isFalse(await service.isEnabled('csvImport', org.id))

    await service.setGlobal('csvImport', true, admin)
    assert.isTrue(await service.isEnabled('csvImport', org.id))

    const row = await FeatureFlag.findOrFail('csvImport')
    assert.equal(row.updatedBy, user.id)
  })

  test('une exception « forcé actif » survit à une coupure globale', async ({ assert }) => {
    const beta = await OrganizationFactory.create()
    const other = await OrganizationFactory.create()
    const user = await UserFactory.create()
    const admin = { userId: user.id, ipAddress: null }

    // `tags` (#1163) est aussi actif par défaut : coupé, la liste ne parle que de `csvImport`.
    await service.setGlobal('tags', false, admin)
    await service.setGlobal('csvImport', false, admin)
    await service.setOverride('csvImport', beta.id, true, admin)

    assert.isTrue(await service.isEnabled('csvImport', beta.id))
    assert.isFalse(await service.isEnabled('csvImport', other.id))
    assert.deepEqual(await service.activeKeys(beta.id), ['csvImport'])
    assert.deepEqual(await service.activeKeys(other.id), [])

    const state = await service.getState('csvImport')
    assert.equal(state.globalEnabled, false)
    assert.lengthOf(state.overrides, 1)
    assert.isTrue(state.overrides[0].enabled)
  })

  test('une exception « forcé coupé » l’emporte sur un état global actif', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.create()
    const admin = { userId: user.id, ipAddress: null }

    await service.setGlobal('csvImport', true, admin)
    await service.setOverride('csvImport', org.id, false, admin)

    assert.isFalse(await service.isEnabled('csvImport', org.id))
    await assert.rejects(() => service.assertEnabled('csvImport', org.id), FeatureUnavailableError)
  })

  test('retirer l’exception renvoie sur l’état global, et poser deux fois la remplace', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.create()
    const user = await UserFactory.create()
    const admin = { userId: user.id, ipAddress: null }

    await service.setGlobal('csvImport', false, admin)
    await service.setOverride('csvImport', org.id, true, admin)
    await service.setOverride('csvImport', org.id, false, admin)
    assert.lengthOf(await FeatureFlagOverride.query().where('organizationId', org.id), 1)

    await service.removeOverride('csvImport', org.id, admin)
    assert.isFalse(await service.isEnabled('csvImport', org.id))
  })

  test('les clés inconnues en base sont ignorées', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    await FeatureFlag.create({ flag: 'retiredFlag' as never, enabled: false })
    await FeatureFlagOverride.create({
      flag: 'retiredFlag' as never,
      organizationId: org.id,
      enabled: true,
    })

    assert.deepEqual(
      await service.activeKeys(org.id),
      [...FEATURE_FLAG_KEYS].filter((key) => FEATURE_FLAGS[key].defaultEnabled)
    )
  })

  test('les erreurs métier sont typées', async ({ assert }) => {
    const user = await UserFactory.create()
    const admin = { userId: user.id, ipAddress: null }

    await assert.rejects(() => service.setGlobal('nope', true, admin), UnknownFeatureFlagError)
    await assert.rejects(
      () => service.setOverride('csvImport', 999_999, true, admin),
      FeatureFlagOrganizationNotFoundError
    )
    const org = await OrganizationFactory.create()
    await assert.rejects(
      () => service.removeOverride('csvImport', org.id, admin),
      FeatureFlagOverrideNotFoundError
    )

    await service.setGlobal('csvImport', false, admin)
    try {
      await service.assertEnabled('csvImport', org.id)
      assert.fail('assertEnabled should throw')
    } catch (error) {
      assert.instanceOf(error, FeatureUnavailableError)
    }
  })

  test('la recherche d’organisation traite % et _ comme des caractères littéraux', async ({
    assert,
  }) => {
    await OrganizationFactory.merge({ name: 'Marina Bleue' }).create()
    await OrganizationFactory.merge({ name: 'Port 100%' }).create()

    const byName = await service.searchOrganizations('marina')
    assert.deepEqual(
      byName.map((o) => o.name),
      ['Marina Bleue']
    )
    const byPercent = await service.searchOrganizations('%')
    assert.deepEqual(
      byPercent.map((o) => o.name),
      ['Port 100%']
    )
    assert.deepEqual(await service.searchOrganizations('   '), [])
  })
})
