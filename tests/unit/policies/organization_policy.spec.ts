import { test } from '@japa/runner'
import { testPolicyMatrix } from '#tests/support/policy_matrix'
import OrganizationPolicy from '#policies/organization_policy'
import type User from '#models/user'
import type { OrgRole } from '#shared/types/organization'

/**
 * Organisation : la frontière admin/membre la plus large du produit — lecture
 * ouverte, configuration et facturation fermées (#690).
 */

testPolicyMatrix('OrganizationPolicy (unit)', () => new OrganizationPolicy(), [
  {
    name: 'viewMembers',
    capability: 'members.view',
    allowedRoles: ['admin', 'member'],
    deniedRoles: ['mechanic', 'boat_owner'],
  },
  {
    name: 'manageMembers',
    capability: 'members.manage',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  {
    name: 'configureAI',
    capability: 'ai.configure',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  {
    name: 'configureBranding',
    capability: 'branding.configure',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  // Renommer l'organisation (#761) : aligné sur `branding.configure`, pas sur
  // `viewMembers` qui ouvre l'écran — la raison sociale part sur les factures
  // émises et les PDF, un member consulte sans réécrire.
  {
    name: 'manageOrganization',
    capability: 'organization.manage',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  // Import CSV en masse (#715) : aligné sur `maintenance.delete`, pas sur
  // `maintenance.create` — un mechanic écrivait tout l'historique sans jamais
  // pouvoir le corriger.
  {
    name: 'runImport',
    capability: 'import.run',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  {
    name: 'viewAuditLog',
    capability: 'audit_log.view',
    allowedRoles: ['admin', 'member'],
    deniedRoles: ['mechanic', 'boat_owner'],
  },
  // Reporting financier de flotte (#887) : marge et revenus de toute la
  // flotte, même périmètre que la carte « Dépenses » réservée à l'admin.
  {
    name: 'viewReports',
    capability: 'reports.view',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  // Jetons de l'API publique (#873) : un jeton lit toute l'organisation.
  {
    name: 'manageApi',
    capability: 'api.manage',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
  // Facturation : personne d'autre que l'admin ne change le plan.
  {
    name: 'manageBilling',
    capability: 'subscription.manage',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
])

/**
 * Onglets organisation des réglages (#1188) : la frontière est le **rôle**, pas
 * une capability — la matrice ci-dessus ne s'applique donc pas. Les trois rôles
 * internes passent (le mechanic garde la facturation, #843), le client externe
 * et le compte sans organisation sont refusés.
 */
function userWithRole(organizationId: number | null, role: OrgRole | null): User {
  return {
    organizationId,
    async getEffectiveRoleInOrg(orgId: number) {
      return orgId === organizationId ? role : null
    },
  } as unknown as User
}

test.group('OrganizationPolicy.accessOrganizationSettings (unit, #1188)', () => {
  for (const role of ['admin', 'member', 'mechanic'] as const) {
    test(`accessOrganizationSettings is granted to ${role}`, async ({ assert }) => {
      const policy = new OrganizationPolicy()
      assert.isTrue(await policy.accessOrganizationSettings(userWithRole(1, role)))
    })
  }

  test('accessOrganizationSettings is denied to boat_owner', async ({ assert }) => {
    const policy = new OrganizationPolicy()
    assert.isFalse(await policy.accessOrganizationSettings(userWithRole(1, 'boat_owner')))
  })

  test('accessOrganizationSettings is denied without organization', async ({ assert }) => {
    const policy = new OrganizationPolicy()
    assert.isFalse(await policy.accessOrganizationSettings(userWithRole(null, null)))
  })
})

/** Copilote (#1333) : même frontière, son prompt porte toute l'organisation. */
test.group('OrganizationPolicy.useAssistant (unit, #1333)', () => {
  for (const role of ['admin', 'member', 'mechanic'] as const) {
    test(`useAssistant is granted to ${role}`, async ({ assert }) => {
      const policy = new OrganizationPolicy()
      assert.isTrue(await policy.useAssistant(userWithRole(1, role)))
    })
  }

  test('useAssistant is denied to boat_owner', async ({ assert }) => {
    const policy = new OrganizationPolicy()
    assert.isFalse(await policy.useAssistant(userWithRole(1, 'boat_owner')))
  })

  test('useAssistant is denied without organization', async ({ assert }) => {
    const policy = new OrganizationPolicy()
    assert.isFalse(await policy.useAssistant(userWithRole(null, null)))
  })
})
