import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import AiTokenUsage from '#models/ai_token_usage'
import Notification from '#models/notification'
import type Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import type User from '#models/user'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type {
  AdminActionsPaginated,
  AdminAiUsageOrganizationsPaginated,
  AdminOrganizationDetail,
  PlatformAdminActionType,
} from '#shared/types/admin'
import type { OrgRole } from '#shared/types/organization'
import type { PlanTier } from '#shared/types/plan'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Gestion d'une organisation depuis le back-office (#1140) : transfert de
 * propriété et surcharge temporaire du quota IA. Chaque action est consignée
 * au journal (cible `organization`) ; chaque refus est une `DomainError` qui
 * ne laisse aucune trace.
 */

const flash = (key: string) =>
  i18nManager.locale('en').t(`flash.admin.organizationManagement.${key}`)

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function createOrg(plan: PlanTier = 'pro', attributes: Partial<Organization> = {}) {
  return OrganizationFactory.merge({ name: 'Marina Bleue', plan, ...attributes }).create()
}

async function addMember(
  organizationId: number,
  role: OrgRole,
  attributes: Partial<User> = {}
): Promise<User> {
  const user = await UserFactory.merge({ organizationId, ...attributes }).create()
  await OrganizationMembership.create({ userId: user.id, organizationId, role })
  return user
}

/** Comme `addMember`, rend seulement l'id du compte. */
async function addMemberId(
  organizationId: number,
  role: OrgRole,
  attributes: Partial<User> = {}
): Promise<number> {
  const user = await addMember(organizationId, role, attributes)
  return user.id
}

async function roleOf(organizationId: number, userId: number): Promise<OrgRole> {
  const membership = await OrganizationMembership.query()
    .where('organizationId', organizationId)
    .where('userId', userId)
    .firstOrFail()
  return membership.role
}

interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  organization_id: number | null
  metadata: { before: unknown; after: unknown; userId?: number; expiresAt?: string }
}

async function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'organization_id', 'metadata')
    .orderBy('id', 'asc')
}

async function overrides() {
  return db
    .from('organization_ai_quota_overrides')
    .select('organization_id', 'tokens_per_month', 'expires_at', 'created_by')
}

async function insertOverride(organizationId: number, tokens: number, expiresAt: DateTime) {
  await db.table('organization_ai_quota_overrides').insert({
    organization_id: organizationId,
    tokens_per_month: tokens,
    expires_at: expiresAt.toJSDate(),
    created_by: null,
    created_at: new Date(),
    updated_at: new Date(),
  })
}

const inDays = (days: number) => DateTime.utc().plus({ days }).toFormat('yyyy-MM-dd')

test.group('Admin — gestion d’une organisation : accès (#1140)', (group) => {
  group.each.setup(() => truncateDb())

  const ROUTES: Array<{ method: 'post' | 'put' | 'delete'; path: (id: number) => string }> = [
    { method: 'post', path: (id) => `/admin/organizations/${id}/ownership` },
    { method: 'put', path: (id) => `/admin/organizations/${id}/ai-quota-override` },
    { method: 'delete', path: (id) => `/admin/organizations/${id}/ai-quota-override` },
  ]

  for (const route of ROUTES) {
    test(`${route.method.toUpperCase()} ${route.path(1)} : 404 pour un anonyme et un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const org = await createOrg()
      const member = await addMember(org.id, 'member')
      const orgAdmin = await createAdminUser('enterprise')
      const body = { userId: member.id, tokensPerMonth: 2_000_000, expiresOn: inDays(10) }

      const anonymous = await client[route.method](route.path(org.id)).json(body).redirects(0)
      anonymous.assertStatus(404)
      const asOrgAdmin = await client[route.method](route.path(org.id))
        .json(body)
        .loginAs(orgAdmin)
        .redirects(0)
      asOrgAdmin.assertStatus(404)

      assert.lengthOf(await journal(), 0)
      assert.lengthOf(await overrides(), 0)
      assert.equal(await roleOf(org.id, member.id), 'member')
    })
  }
})

test.group('Admin — transfert de propriété (#1140)', (group) => {
  group.each.setup(() => truncateDb())

  test('un membre devient admin, les admins en place gardent leur rôle', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg()
    const formerOwner = await addMember(org.id, 'admin')
    const heir = await addMember(org.id, 'member', { fullName: 'Léa Héritière' })

    const response = await client
      .post(`/admin/organizations/${org.id}/ownership`)
      .json({ userId: heir.id })
      .header('Accept-Language', 'en')
      .header('referer', `/admin/organizations/${org.id}`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/organizations/${org.id}`)
    assert.equal(response.flashMessages().success, flash('ownershipTransferred'))
    assert.equal(await roleOf(org.id, heir.id), 'admin')
    assert.equal(await roleOf(org.id, formerOwner.id), 'admin')

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'organizationOwnershipTransferred')
    assert.equal(rows[0].target_type, 'organization')
    assert.equal(rows[0].target_id, String(org.id))
    assert.equal(rows[0].organization_id, org.id)
    assert.equal(rows[0].admin_user_id, admin.id)
    assert.deepEqual(rows[0].metadata, { before: 'member', after: 'admin', userId: heir.id })

    // Même règle que le changement de rôle des réglages : le membre et les
    // admins de l'organisation sont notifiés.
    const notified = await Notification.query()
      .where('organizationId', org.id)
      .where('type', 'member.role_changed')
      .select('userId')
    assert.sameMembers(
      notified.map((row) => row.userId),
      [heir.id, formerOwner.id]
    )
  })

  test('un mécanicien est éligible', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg()
    const mechanic = await addMember(org.id, 'mechanic')

    const response = await client
      .post(`/admin/organizations/${org.id}/ownership`)
      .json({ userId: mechanic.id })
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(await roleOf(org.id, mechanic.id), 'admin')
  })

  const REFUSALS: Array<{
    name: string
    setup: (org: Organization) => Promise<{ userId: number; previousRole?: OrgRole }>
    flashKey: string
  }> = [
    {
      name: 'un compte qui n’est pas membre',
      setup: async () => {
        const stranger = await UserFactory.create()
        return { userId: stranger.id }
      },
      flashKey: 'memberNotFound',
    },
    {
      name: 'un membre déjà admin',
      setup: async (org) => ({
        userId: await addMemberId(org.id, 'admin'),
        previousRole: 'admin',
      }),
      flashKey: 'alreadyAdmin',
    },
    {
      name: 'un propriétaire de bateau',
      setup: async (org) => ({
        userId: await addMemberId(org.id, 'boat_owner'),
        previousRole: 'boat_owner',
      }),
      flashKey: 'ineligibleMember',
    },
    {
      name: 'un compte suspendu',
      setup: async (org) => ({
        userId: await addMemberId(org.id, 'member', { suspendedAt: DateTime.now() }),
        previousRole: 'member',
      }),
      flashKey: 'ineligibleMember',
    },
    {
      name: 'un compte anonymisé',
      setup: async (org) => ({
        userId: await addMemberId(org.id, 'member', { anonymizedAt: DateTime.now() }),
        previousRole: 'member',
      }),
      flashKey: 'ineligibleMember',
    },
  ]

  for (const refusal of REFUSALS) {
    test(`refuse ${refusal.name}, sans trace`, async ({ client, assert }) => {
      const admin = await createPlatformAdmin()
      const org = await createOrg()
      const { userId, previousRole } = await refusal.setup(org)

      const response = await client
        .post(`/admin/organizations/${org.id}/ownership`)
        .json({ userId })
        .header('Accept-Language', 'en')
        .header('referer', `/admin/organizations/${org.id}`)
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', `/admin/organizations/${org.id}`)
      assert.equal(response.flashMessages().error, flash(refusal.flashKey))
      assert.lengthOf(await journal(), 0)
      if (previousRole) assert.equal(await roleOf(org.id, userId), previousRole)
    })
  }

  test('refuse une organisation à la suppression programmée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro', { deletionRequestedAt: DateTime.now() })
    const member = await addMember(org.id, 'member')

    const response = await client
      .post(`/admin/organizations/${org.id}/ownership`)
      .json({ userId: member.id })
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.flashMessages().error, flash('pendingDeletion'))
    assert.equal(await roleOf(org.id, member.id), 'member')
    assert.lengthOf(await journal(), 0)
  })

  test('la démo et une organisation absente sont introuvables', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await createOrg('pro', { slug: DEMO_ORG_SLUG })
    const member = await addMember(demo.id, 'member')

    for (const id of [demo.id, 999_999]) {
      const response = await client
        .post(`/admin/organizations/${id}/ownership`)
        .json({ userId: member.id })
        .header('Accept-Language', 'en')
        .loginAs(admin)
        .redirects(0)
      response.assertStatus(302)
      response.assertHeader('location', '/admin/organizations')
      assert.equal(
        response.flashMessages().error,
        i18nManager.locale('en').t('flash.admin.organizationNotFound')
      )
    }
    assert.equal(await roleOf(demo.id, member.id), 'member')
    assert.lengthOf(await journal(), 0)
  })

  test('un `userId` absent est refusé par le validateur', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg()

    const response = await client
      .post(`/admin/organizations/${org.id}/ownership`)
      .json({})
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — surcharge du quota IA (#1140)', (group) => {
  group.each.setup(() => truncateDb())

  test('pose la surcharge jusqu’à la fin du jour choisi et la consigne', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    const expiresOn = inDays(30)

    const response = await client
      .put(`/admin/organizations/${org.id}/ai-quota-override`)
      .json({ tokensPerMonth: 3_000_000, expiresOn })
      .header('Accept-Language', 'en')
      .header('referer', `/admin/organizations/${org.id}`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/organizations/${org.id}`)
    assert.equal(response.flashMessages().success, flash('quotaOverrideSet'))

    const [row] = await overrides()
    assert.equal(Number(row.tokens_per_month), 3_000_000)
    assert.equal(row.created_by, admin.id)
    const expiresAt = DateTime.fromJSDate(row.expires_at).toUTC()
    assert.equal(expiresAt.toFormat('yyyy-MM-dd'), expiresOn)
    assert.equal(expiresAt.toFormat('HH:mm'), '23:59')

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'organizationAiQuotaOverrideSet')
    assert.equal(rows[0].target_type, 'organization')
    assert.equal(rows[0].organization_id, org.id)
    assert.equal(rows[0].metadata.before, null)
    assert.equal(rows[0].metadata.after, 3_000_000)
    assert.equal(
      DateTime.fromISO(rows[0].metadata.expiresAt!).toUTC().toFormat('yyyy-MM-dd'),
      expiresOn
    )
  })

  test('remplace une surcharge en place : une seule ligne, l’ancienne valeur au journal', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    await insertOverride(org.id, 2_000_000, DateTime.now().plus({ days: 5 }))

    const response = await client
      .put(`/admin/organizations/${org.id}/ai-quota-override`)
      .json({ tokensPerMonth: 5_000_000, expiresOn: inDays(60) })
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    const rows = await overrides()
    assert.lengthOf(rows, 1)
    assert.equal(Number(rows[0].tokens_per_month), 5_000_000)
    const [entry] = await journal()
    assert.equal(entry.metadata.before, 2_000_000)
    assert.equal(entry.metadata.after, 5_000_000)
  })

  const INVALID: Array<{ name: string; body: () => object; flashKey: string; plan?: PlanTier }> = [
    {
      name: 'une date passée',
      body: () => ({ tokensPerMonth: 2_000_000, expiresOn: inDays(-1) }),
      flashKey: 'invalidExpiry',
    },
    {
      name: 'une date au-delà de 90 jours',
      body: () => ({ tokensPerMonth: 2_000_000, expiresOn: inDays(91) }),
      flashKey: 'invalidExpiry',
    },
    {
      name: 'une date impossible',
      body: () => ({ tokensPerMonth: 2_000_000, expiresOn: '2027-02-30' }),
      flashKey: 'invalidExpiry',
    },
    {
      name: 'un plafond qui ne dépasse pas celui du plan',
      body: () => ({ tokensPerMonth: 1_000_000, expiresOn: inDays(10) }),
      flashKey: 'invalidTokens',
    },
    {
      name: 'un plan sans plafond (Entreprise, illimité)',
      body: () => ({ tokensPerMonth: 2_000_000, expiresOn: inDays(10) }),
      flashKey: 'quotaNotApplicable',
      plan: 'enterprise',
    },
    {
      name: 'un plan sans IA (Starter)',
      body: () => ({ tokensPerMonth: 2_000_000, expiresOn: inDays(10) }),
      flashKey: 'quotaNotApplicable',
      plan: 'starter',
    },
  ]

  for (const invalid of INVALID) {
    test(`refuse ${invalid.name}, sans trace`, async ({ client, assert }) => {
      const admin = await createPlatformAdmin()
      const org = await createOrg(invalid.plan ?? 'pro')

      const response = await client
        .put(`/admin/organizations/${org.id}/ai-quota-override`)
        .json(invalid.body())
        .header('Accept-Language', 'en')
        .header('referer', `/admin/organizations/${org.id}`)
        .loginAs(admin)
        .redirects(0)

      response.assertStatus(302)
      assert.equal(response.flashMessages().error, flash(invalid.flashKey))
      assert.lengthOf(await overrides(), 0)
      assert.lengthOf(await journal(), 0)
    })
  }

  test('refuse un plafond au-delà du maximum (validateur)', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')

    const response = await client
      .put(`/admin/organizations/${org.id}/ai-quota-override`)
      .json({ tokensPerMonth: 50_000_001, expiresOn: inDays(10) })
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.lengthOf(await overrides(), 0)
    assert.lengthOf(await journal(), 0)
  })

  test('retire la surcharge active avant son terme', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    await insertOverride(org.id, 4_000_000, DateTime.now().plus({ days: 5 }))

    const response = await client
      .delete(`/admin/organizations/${org.id}/ai-quota-override`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.flashMessages().success, flash('quotaOverrideRemoved'))
    assert.lengthOf(await overrides(), 0)
    const [entry] = await journal()
    assert.equal(entry.action, 'organizationAiQuotaOverrideRemoved')
    assert.equal(entry.metadata.before, 4_000_000)
    assert.isNull(entry.metadata.after)
  })

  test('retirer une surcharge expirée est refusé : elle n’a plus d’effet', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    await insertOverride(org.id, 4_000_000, DateTime.now().minus({ minutes: 1 }))

    const response = await client
      .delete(`/admin/organizations/${org.id}/ai-quota-override`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.flashMessages().error, flash('noActiveOverride'))
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — surcharge du quota IA : effet et affichage (#1140)', (group) => {
  group.each.setup(() => truncateDb())

  test('le quota lit la surcharge active avant le plafond du plan', async ({ assert }) => {
    const org = await createOrg('pro')
    const svc = await app.container.make(AiTokenQuotaService)
    await AiTokenUsage.create({
      organizationId: org.id,
      month: svc.currentMonthKey(),
      tokensUsed: 1_000_000,
    })

    assert.equal(await svc.monthlyLimit(org), 1_000_000)
    assert.isFalse(await svc.hasRemainingTokens(org))

    await insertOverride(org.id, 2_000_000, DateTime.now().plus({ days: 1 }))
    assert.equal(await svc.monthlyLimit(org), 2_000_000)
    assert.isTrue(await svc.hasRemainingTokens(org))
    const reservation = await svc.reserveTokens(org)
    assert.isAbove(reservation.amount, 0)
    await reservation.release()
  })

  test('une surcharge expirée est ignorée, sans nettoyage', async ({ assert }) => {
    const org = await createOrg('pro')
    const svc = await app.container.make(AiTokenQuotaService)
    await insertOverride(org.id, 2_000_000, DateTime.now().minus({ seconds: 1 }))

    assert.equal(await svc.monthlyLimit(org), 1_000_000)
    assert.isNull(await svc.activeOverride(org.id))
    assert.lengthOf(await overrides(), 1)
  })

  test('une surcharge ne pose jamais de plafond sur un plan illimité', async ({ assert }) => {
    const org = await createOrg('enterprise')
    const svc = await app.container.make(AiTokenQuotaService)
    await insertOverride(org.id, 2_000_000, DateTime.now().plus({ days: 1 }))

    assert.isNull(await svc.monthlyLimit(org))
  })

  test('la fiche organisation affiche le plafond du plan et la surcharge active', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    const expiresAt = DateTime.now().plus({ days: 3 }).set({ millisecond: 0 })
    await insertOverride(org.id, 2_500_000, expiresAt)

    const response = await client.get(`/admin/organizations/${org.id}`).loginAs(admin).withInertia()

    response.assertStatus(200)
    const detail = response.inertiaProps.organization as AdminOrganizationDetail
    assert.equal(detail.aiQuota.planLimit, 1_000_000)
    assert.equal(detail.aiQuota.override?.tokensPerMonth, 2_500_000)
    assert.equal(
      DateTime.fromISO(detail.aiQuota.override!.expiresAt).toMillis(),
      expiresAt.toMillis()
    )
  })

  test('l’écran Consommation IA affiche la surcharge active et son quota', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const svc = await app.container.make(AiTokenQuotaService)
    const boosted = await createOrg('pro', { name: 'Boostée' })
    const expired = await createOrg('pro', { name: 'Expirée' })
    for (const org of [boosted, expired]) {
      await AiTokenUsage.create({
        organizationId: org.id,
        month: svc.currentMonthKey(),
        tokensUsed: 500_000,
      })
    }
    await insertOverride(boosted.id, 2_000_000, DateTime.now().plus({ days: 3 }))
    await insertOverride(expired.id, 2_000_000, DateTime.now().minus({ days: 1 }))

    const response = await client.get('/admin/ai-usage').loginAs(admin).withInertia()

    response.assertStatus(200)
    const { data } = response.inertiaProps.organizations as AdminAiUsageOrganizationsPaginated
    const byName = new Map(data.map((row) => [row.name, row]))
    assert.equal(byName.get('Boostée')?.quota, 2_000_000)
    assert.equal(byName.get('Boostée')?.quotaShare, 0.25)
    assert.isNotNull(byName.get('Boostée')?.quotaOverrideExpiresAt)
    assert.equal(byName.get('Expirée')?.quota, 1_000_000)
    assert.isNull(byName.get('Expirée')?.quotaOverrideExpiresAt)
  })

  test('le journal libelle la cible par le nom de l’organisation', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await createOrg('pro')
    const member = await addMember(org.id, 'member')
    await client
      .post(`/admin/organizations/${org.id}/ownership`)
      .json({ userId: member.id })
      .loginAs(admin)
      .redirects(0)

    const response = await client.get('/admin/actions').loginAs(admin).withInertia()

    const { data } = response.inertiaProps.actions as AdminActionsPaginated
    assert.lengthOf(data, 1)
    assert.equal(data[0].targetType, 'organization')
    assert.equal(data[0].targetLabel, 'Marina Bleue')
    assert.equal(data[0].metadata.userId, member.id)
  })

  test('la page de facturation du client montre le plafond surchargé', async ({
    client,
    assert,
  }) => {
    const owner = await createAdminUser('pro')
    await insertOverride(owner.organizationId!, 3_000_000, DateTime.now().plus({ days: 3 }))

    const response = await client.get('/settings/billing').loginAs(owner).withInertia()

    response.assertStatus(200)
    const quotaUsage = response.inertiaProps.quotaUsage as { aiTokens: { limit: number | null } }
    assert.equal(quotaUsage.aiTokens.limit, 3_000_000)
  })
})
