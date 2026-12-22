import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import type { PermissionsSharedProps } from '#shared/types/permissions'
import {
  createAdminUser,
  createMechanicUser,
  seedActiveSubscription,
} from '#tests/functional/helpers'

/**
 * Facturation en lecture pour le mécanicien (#1220, option A de #843).
 *
 * `/settings/billing` est ouvert aux rôles internes (`STAFF_ROLES`, #1188),
 * mais l'onglet des réglages suivait `subscription.view`, que le mechanic
 * n'avait pas : la page n'était joignable qu'en tapant l'URL. Le mechanic
 * porte désormais `subscription.view` — jamais `subscription.manage` : tous
 * les formulaires de la page restent en lecture seule.
 *
 * Les refus d'écriture (checkout, portail, modules, add-on) pour le mechanic
 * sont joués route par route, Stripe espionné, dans
 * `tests/functional/billing/billing_authorization.spec.ts`.
 */
interface BillingPageProps {
  permissions: PermissionsSharedProps
  onlinePayments: { canManage: boolean }
  invoiceReminders: { canManage: boolean }
  accounting: { canManage: boolean }
}

test.group('Réglages — le mechanic lit la facturation (#1220)', (group) => {
  group.each.setup(() => truncateDb())

  test('GET /settings/billing : page rendue, subscription.view sans subscription.manage', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await seedActiveSubscription(admin.organizationId!)
    const mechanic = await createMechanicUser(admin.organizationId!)

    const response = await client.get('/settings/billing').loginAs(mechanic).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('settings/billing')
    const props = response.inertiaProps as BillingPageProps
    assert.equal(props.permissions.role, 'mechanic')
    // L'onglet « Facturation » de `SettingsShell` s'affiche sur cette capability.
    assert.include(props.permissions.capabilities, 'subscription.view')
    // Les CTA (portail, checkout, modules) s'affichent sur celle-ci : absente.
    assert.notInclude(props.permissions.capabilities, 'subscription.manage')
    assert.isFalse(props.onlinePayments.canManage)
    assert.isFalse(props.invoiceReminders.canManage)
    assert.isFalse(props.accounting.canManage)
  })
})
