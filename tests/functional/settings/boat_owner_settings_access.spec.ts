import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  createAdminUser,
  createBoatOwnerUser,
  createMechanicUser,
  createMemberUser,
} from '#tests/functional/helpers'

/**
 * Réglages et client externe (#1188).
 *
 * Un `boat_owner` n'a aucune capability (`shared/types/permissions.ts`, #845) :
 * il n'a rien à faire sur les onglets « organisation » des réglages. Pourtant
 * `/settings/billing` lui rendait le plan, l'abonnement Stripe et la
 * consommation de l'organisation, et `/settings/import` / `/settings/exports`
 * répondaient aussi 200. Seuls ses réglages personnels (`/settings/me`,
 * `/settings/notifications`) lui restent ouverts.
 *
 * Un refus en lecture le renvoie sur son portail `/owner/boats`, comme les
 * autres pages staff (`boatOwnerPortalRedirect`, #396) ; une écriture garde la
 * réponse Bouncer habituelle (403 en JSON, flash + retour sur un formulaire).
 *
 * L'organisation est en Entreprise : aucune page n'est fermée par le plan, le
 * refus constaté vient donc bien du rôle.
 */
const STAFF_SETTINGS_PAGES = [
  '/settings/org',
  '/settings/members',
  '/settings/billing',
  '/settings/ai',
  '/settings/audit-log',
  '/settings/api',
  '/settings/branding',
  '/settings/import',
  '/settings/import/guide',
  '/settings/import/template/boats',
  '/settings/exports',
  '/settings/tags',
  '/settings/billing/online-payments/return',
]

test.group('Réglages — un boat_owner reste hors des onglets organisation (#1188)', (group) => {
  group.each.setup(() => truncateDb())

  for (const path of STAFF_SETTINGS_PAGES) {
    test(`GET ${path} renvoie un boat_owner sur son portail`, async ({ client }) => {
      const admin = await createAdminUser('enterprise')
      // `/settings/tags` est derrière le flag `tags` : allumé, la page existe
      // pour l'organisation et seul le rôle peut la refuser.
      await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', true, {
        userId: admin.id,
        ipAddress: null,
      })
      const owner = await createBoatOwnerUser(admin.organizationId!)

      const response = await client.get(path).loginAs(owner).withInertia().redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', '/owner/boats')
    })
  }

  // Noms de page littéraux : la garde `inertia_pages_covered` les compte.
  test('GET /settings/me reste ouvert à un boat_owner', async ({ client }) => {
    const admin = await createAdminUser('enterprise')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await client.get('/settings/me').loginAs(owner).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('settings/me')
  })

  test('GET /settings/notifications reste ouvert à un boat_owner', async ({ client }) => {
    const admin = await createAdminUser('enterprise')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await client.get('/settings/notifications').loginAs(owner).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('settings/notifications')
  })

  test('GET /settings/billing ne fuit ni plan ni abonnement ni consommation', async ({
    assert,
    client,
  }) => {
    const admin = await createAdminUser('enterprise')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await client.get('/settings/billing').loginAs(owner).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('owner/boats/index')
    const props = response.inertiaProps ?? {}
    assert.notProperty(props, 'subscription')
    assert.notProperty(props, 'quotaUsage')
    assert.notProperty(props, 'plan')
  })

  test('une écriture des réglages organisation est refusée par Bouncer (403 JSON)', async ({
    client,
  }) => {
    const admin = await createAdminUser('enterprise')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await client
      .patch('/settings/billing/invoice-reminders')
      .loginAs(owner)
      .header('Accept', 'application/json')
      .form({ enabled: true })
      .redirects(0)

    response.assertStatus(403)
  })

  test('les préférences personnelles restent modifiables par un boat_owner', async ({ client }) => {
    const admin = await createAdminUser('enterprise')
    const owner = await createBoatOwnerUser(admin.organizationId!)

    const response = await client
      .put('/settings/theme')
      .loginAs(owner)
      .form({ theme: 'dark' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Appearance updated.')
  })
})

test.group('Réglages — les membres internes gardent leurs onglets (#843, #1188)', (group) => {
  group.each.setup(() => truncateDb())

  for (const { role, create } of [
    { role: 'member', create: createMemberUser },
    { role: 'mechanic', create: createMechanicUser },
  ]) {
    test(`un ${role} ouvre toujours /settings/billing`, async ({ client }) => {
      const admin = await createAdminUser('pro')
      const user = await create(admin.organizationId!)

      const response = await client.get('/settings/billing').loginAs(user).withInertia()

      response.assertStatus(200)
      response.assertInertiaComponent('settings/billing')
    })
  }

  test('un member ouvre toujours /settings/import et /settings/exports', async ({ client }) => {
    const admin = await createAdminUser('pro')
    const member = await createMemberUser(admin.organizationId!)

    const importPage = await client.get('/settings/import').loginAs(member).withInertia()
    importPage.assertStatus(200)
    importPage.assertInertiaComponent('settings/import')

    const exportsPage = await client.get('/settings/exports').loginAs(member).withInertia()
    exportsPage.assertStatus(200)
    exportsPage.assertInertiaComponent('settings/exports')
  })
})
