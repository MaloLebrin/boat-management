import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import User from '#models/user'
import AccountService from '#services/account_service'
import PlatformAdminService from '#services/platform_admin_service'
import {
  PlatformAdminIneligibleError,
  PlatformAdminUserNotFoundError,
} from '#exceptions/platform_admin_errors'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_EMAIL } from '#shared/constants/demo'
import { truncateDb } from '#tests/utils/db'

async function isPlatformAdmin(userId: number): Promise<boolean> {
  const found = await User.findOrFail(userId)
  return found.isPlatformAdmin
}

/**
 * Accès au back-office plateforme (#1104) : la commande `admin:grant` est la
 * seule porte d'écriture de `users.is_platform_admin`.
 */
test.group('admin:grant (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  test('accorde puis retire l’accès, sans tenir compte de la casse', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'ops@fleetai.test' }).create()
    const service = await app.container.make(PlatformAdminService)

    await service.setPlatformAdmin('OPS@fleetai.test', true)
    assert.isTrue(await isPlatformAdmin(user.id))

    await service.setPlatformAdmin('ops@fleetai.test', false)
    assert.isFalse(await isPlatformAdmin(user.id))
  })

  test('refuse un compte introuvable, démo ou anonymisé', async ({ assert }) => {
    const service = await app.container.make(PlatformAdminService)
    await UserFactory.merge({ email: DEMO_EMAIL }).create()
    await UserFactory.merge({
      email: 'deleted-user-1@deleted.invalid',
      anonymizedAt: DateTime.now(),
    }).create()

    await assert.rejects(
      () => service.setPlatformAdmin('inconnu@fleetai.test', true),
      PlatformAdminUserNotFoundError
    )
    await assert.rejects(
      () => service.setPlatformAdmin(DEMO_EMAIL, true),
      PlatformAdminIneligibleError
    )
    await assert.rejects(
      () => service.setPlatformAdmin('deleted-user-1@deleted.invalid', true),
      PlatformAdminIneligibleError
    )
    assert.lengthOf(await User.query().where('isPlatformAdmin', true), 0)
  })

  test('la commande accorde, retire avec --revoke et sort en erreur sur un refus', async ({
    assert,
  }) => {
    const user = await UserFactory.merge({ email: 'ops@fleetai.test' }).create()
    const ace = await app.container.make('ace')

    const grant = await ace.exec('admin:grant', ['ops@fleetai.test'])
    assert.equal(grant.exitCode, 0)
    assert.isTrue(await isPlatformAdmin(user.id))

    const revoke = await ace.exec('admin:grant', ['ops@fleetai.test', '--revoke'])
    assert.equal(revoke.exitCode, 0)
    assert.isFalse(await isPlatformAdmin(user.id))

    const unknown = await ace.exec('admin:grant', ['inconnu@fleetai.test'])
    assert.equal(unknown.exitCode, 1)
  })

  test('l’anonymisation remet is_platform_admin à false', async ({ assert }) => {
    const user = await UserFactory.create()
    user.isPlatformAdmin = true
    await user.save()

    const accounts = await app.container.make(AccountService)
    await accounts.anonymize(user)

    assert.isFalse(await isPlatformAdmin(user.id))
  })
})
