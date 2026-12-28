import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import SessionMiddleware from '@adonisjs/session/session_middleware'
import { errors as shieldErrors } from '@adonisjs/shield'
import ShieldMiddleware from '@adonisjs/shield/shield_middleware'
import { DateTime } from 'luxon'
import NotificationPreferenceService from '#services/notification_preference_service'
import type { NotificationPreferencesProps } from '#shared/types/notification'
import { createAdminUser, createBoatOwnerUser } from '#tests/functional/helpers'

/** Désinscription des conseils et relances (#1318) : lien signé et réglages. */

const MATRIX = Object.fromEntries(
  ['fleet', 'rental', 'billing', 'team', 'ai'].map((family) => [
    family,
    { inApp: true, push: true, email: false },
  ])
)

async function preferences() {
  return app.container.make(NotificationPreferenceService)
}

async function pathFor(userId: number) {
  const service = await preferences()
  return `/emails/lifecycle/unsubscribe/${service.lifecycleUnsubscribeToken(userId)}`
}

test.group('Lifecycle emails unsubscribe (#1318)', () => {
  test('the signed link asks first, then unsubscribes on POST', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const path = await pathFor(admin.id)

    // Sans session : le lien vient d'une boîte de réception.
    const page = await client.get(path).withInertia()
    page.assertStatus(200)
    page.assertInertiaComponent('notifications/lifecycle_unsubscribe')
    assert.isFalse(page.inertiaProps.done as boolean)
    await admin.refresh()
    assert.isTrue(admin.lifecycleEmails)

    const confirmed = await client.post(path).withInertia()
    confirmed.assertStatus(200)
    assert.isTrue(confirmed.inertiaProps.done as boolean)
    await admin.refresh()
    assert.isFalse(admin.lifecycleEmails)
    // Les rapports de flotte gardent leur réglage.
    assert.isNull(admin.weeklyDigestEmail)
  })

  test('a mail client posts the one-click form and gets a 200, without redirect', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const path = await pathFor(admin.id)

    const response = await client.post(path).form({ 'List-Unsubscribe': 'One-Click' }).redirects(0)

    response.assertStatus(200)
    await admin.refresh()
    assert.isFalse(admin.lifecycleEmails)
  })

  test('a tampered token, or one signed for another email, is refused', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const path = await pathFor(admin.id)
    const service = await preferences()
    const refused = [
      `${path.slice(0, -4)}XXXX`,
      `/emails/lifecycle/unsubscribe/${service.unsubscribeToken(admin.id, 'fleet')}`,
      `/emails/lifecycle/unsubscribe/${service.fleetDigestUnsubscribeToken(admin.id, 'weekly')}`,
    ]
    for (const url of refused) {
      const shown = await client.get(url)
      shown.assertStatus(404)
      const posted = await client.post(url)
      posted.assertStatus(404)
    }

    const token = service.lifecycleUnsubscribeToken(admin.id)
    const crossed = await client.post(`/reports/digest/unsubscribe/${token}`)
    crossed.assertStatus(404)

    await admin.refresh()
    assert.isTrue(admin.lifecycleEmails)
  })

  test('an anonymized account has nothing left to unsubscribe', async ({ client }) => {
    const admin = await createAdminUser()
    const path = await pathFor(admin.id)
    await admin.merge({ anonymizedAt: DateTime.now() }).save()
    const response = await client.post(path)
    response.assertStatus(404)
  })

  test('the setting is served to every role and saved; absent, it is untouched', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const page = await client.get('/settings/notifications').loginAs(owner).withInertia()
    const props = page.inertiaProps.preferences as NotificationPreferencesProps
    assert.isTrue(props.lifecycleEmails)

    const save = (extra: object) =>
      client
        .put('/settings/notifications/preferences')
        .json({
          families: MATRIX,
          quietHours: false,
          emailDigest: false,
          timezone: 'Europe/Paris',
          ...extra,
        })
        .loginAs(owner)
        .withInertia()
        .redirects(0)

    const saved = await save({ lifecycleEmails: false })
    saved.assertStatus(303)
    await owner.refresh()
    assert.isFalse(owner.lifecycleEmails)

    await save({})
    await owner.refresh()
    assert.isFalse(owner.lifecycleEmails)

    await save({ lifecycleEmails: true })
    await owner.refresh()
    assert.isTrue(owner.lifecycleEmails)
  })
})

/**
 * `start/kernel.ts` retire Shield du pipeline en test : on rejoue le vrai
 * middleware sur le motif réel de la route, sans jeton CSRF ni session.
 */
test.group('Email unsubscribe — CSRF (#1318, #1317)', () => {
  async function postWithoutCsrf(routeName: string) {
    const route = Object.values(router.toJSON())
      .flat()
      .find((candidate) => candidate.name === routeName)
    if (!route) throw new Error(`Route ${routeName} introuvable`)

    const ctx = await testUtils.createHttpContext()
    ctx.request.request.method = 'POST'
    ctx.request.request.url = route.pattern
    ctx.route = { pattern: route.pattern } as typeof ctx.route
    const session = await app.container.make(SessionMiddleware)
    const shield = await app.container.make(ShieldMiddleware)
    let reached = false
    await session.handle(ctx, () =>
      shield.handle(ctx, async () => {
        reached = true
      })
    )
    return reached
  }

  test('only the signed unsubscribe POSTs are exempted (#1318, #1317, #1314)', async ({
    assert,
  }) => {
    for (const name of [
      'emails.lifecycle.unsubscribe.confirm',
      'reports.digest.unsubscribe.confirm',
      'notifications.unsubscribe.confirm',
      'simulator.unsubscribe.confirm',
    ]) {
      assert.isTrue(await postWithoutCsrf(name), name)
    }
    await assert.rejects(
      () => postWithoutCsrf('notifications.markAllAsRead'),
      shieldErrors.E_BAD_CSRF_TOKEN
    )
  })
})
