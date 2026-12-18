import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import Organization from '#models/organization'
import ApiTokenService from '#services/api_token_service'
import { ApiTokenLimitReachedError } from '#exceptions/api_errors'
import AuditLog from '#models/audit_log'
import { truncateDb } from '#tests/utils/db'
import {
  createAdminUser,
  createEnterpriseAdminUser,
  createMemberUser,
} from '#tests/functional/helpers'
import { API_MAX_TOKENS_PER_ORGANIZATION } from '#shared/constants/public_api'

/**
 * Jetons de l'API publique (`/settings/api`, #873) : admin d'une organisation
 * Entreprise, secret montré une seule fois, révocation limitée à son
 * organisation, journal d'audit.
 */

const STORE = '/settings/api/tokens'

function createPayload(overrides: Record<string, unknown> = {}) {
  return { name: 'Logiciel de port', scopes: ['read:boats'], expiresIn: '90', ...overrides }
}

test.group('Settings — jetons de l’API publique (#873)', (group) => {
  group.each.setup(() => truncateDb())

  test('la page rend settings/api pour un admin Entreprise', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()

    const page = await client.get('/settings/api').loginAs(admin).withInertia()

    page.assertStatus(200)
    page.assertInertiaComponent('settings/api')
    assert.deepEqual(page.inertiaProps.tokens, [])
    assert.isNull(page.inertiaProps.createdToken)
  })

  test('un plan Pro est renvoyé vers l’abonnement et ne crée rien', async ({ client, assert }) => {
    const admin = await createAdminUser('pro')

    const page = await client.get('/settings/api').loginAs(admin).redirects(0)
    page.assertStatus(302)
    page.assertHeader('location', '/settings/billing')

    const store = await client.post(STORE).loginAs(admin).json(createPayload()).redirects(0)
    store.assertStatus(302)
    store.assertFlashMessage('error', 'The public API is available on the Enterprise plan only.')
    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), 0)
  })

  test('un membre (non admin) est refusé', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()
    const member = await createMemberUser(admin.organizationId!)

    const page = await client.get('/settings/api').loginAs(member).redirects(0)
    assert.notEqual(page.status(), 200)

    const store = await client.post(STORE).loginAs(member).json(createPayload()).redirects(0)
    assert.notEqual(store.status(), 200)
    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), 0)
  })

  test('création : secret affiché une fois, hash seul en base, audit', async ({
    client,
    assert,
  }) => {
    const admin = await createEnterpriseAdminUser()

    const store = await client.post(STORE).loginAs(admin).json(createPayload()).redirects(0)
    store.assertStatus(302)
    store.assertFlashMessage('success', 'API token created.')

    const page = await client
      .get('/settings/api')
      .loginAs(admin)
      .withInertia()
      .withFlashMessages(store.flashMessages() ?? {})
    const created = page.inertiaProps.createdToken as { name: string; secret: string }
    assert.equal(created.name, 'Logiciel de port')
    assert.match(created.secret, /^fai_/)

    const tokens = page.inertiaProps.tokens as Array<Record<string, unknown>>
    assert.lengthOf(tokens, 1)
    assert.deepEqual(tokens[0].scopes, ['read:boats'])
    assert.isNotNull(tokens[0].expiresAt)
    assert.notProperty(tokens[0], 'secret')

    const row = await db.from('auth_access_tokens').first()
    assert.equal(row.tokenable_id, admin.organizationId)
    assert.equal(row.created_by_user_id, admin.id)
    assert.notInclude(row.hash, created.secret)

    // Rechargement sans flash : le secret a disparu.
    const reload = await client.get('/settings/api').loginAs(admin).withInertia()
    assert.isNull(reload.inertiaProps.createdToken)

    const audit = await AuditLog.query().where('action', 'api_token.create').firstOrFail()
    assert.equal(audit.organizationId, admin.organizationId)
  })

  test('validation : portée inconnue et nom vide refusés', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()

    for (const payload of [
      createPayload({ scopes: ['write:everything'] }),
      createPayload({ scopes: [] }),
      createPayload({ name: '' }),
      createPayload({ expiresIn: '7' }),
    ]) {
      const response = await client.post(STORE).loginAs(admin).json(payload).redirects(0)
      response.assertStatus(302)
    }
    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), 0)
  })

  test('révocation : supprime le jeton et trace l’audit', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()
    await client.post(STORE).loginAs(admin).json(createPayload())
    const row = await db.from('auth_access_tokens').firstOrFail()

    const response = await client.delete(`${STORE}/${row.id}`).loginAs(admin).redirects(0)
    response.assertStatus(302)
    response.assertFlashMessage('success', 'API token revoked.')

    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), 0)
    await AuditLog.query().where('action', 'api_token.revoke').firstOrFail()
  })

  test('révoquer le jeton d’une autre organisation : 404 métier, jeton intact', async ({
    client,
    assert,
  }) => {
    const owner = await createEnterpriseAdminUser()
    const attacker = await createEnterpriseAdminUser()
    await client.post(STORE).loginAs(owner).json(createPayload())
    const row = await db.from('auth_access_tokens').firstOrFail()

    const response = await client.delete(`${STORE}/${row.id}`).loginAs(attacker).redirects(0)
    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'This API token does not exist or has already been revoked.'
    )

    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), 1)
  })

  test('plafond de jetons actifs par organisation', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()
    const organization = await Organization.findOrFail(admin.organizationId)
    const service = await app.container.make(ApiTokenService)
    // Plafond rempli par le service, pas par 20 requêtes HTTP : sur un runner
    // lent, la boucle HTTP dépassait le timeout de 30 s et le TRUNCATE du test
    // suivant entrait en deadlock avec la dernière requête encore en vol.
    for (let i = 0; i < API_MAX_TOKENS_PER_ORGANIZATION; i++) {
      await service.create(organization, admin, {
        name: `jeton ${i}`,
        scopes: ['read:boats'],
        expiresInDays: 90,
      })
    }

    const response = await client.post(STORE).loginAs(admin).json(createPayload()).redirects(0)
    response.assertFlashMessage(
      'error',
      'Maximum number of active tokens reached: revoke one to create a new one.'
    )
    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), API_MAX_TOKENS_PER_ORGANIZATION)
  })

  test('deux créations simultanées au plafond n’en laissent passer qu’une', async ({ assert }) => {
    const admin = await createEnterpriseAdminUser()
    const organization = await Organization.findOrFail(admin.organizationId)
    const service = await app.container.make(ApiTokenService)
    const input = { name: 'jeton', scopes: ['read:boats' as const], expiresInDays: null }
    for (let i = 0; i < API_MAX_TOKENS_PER_ORGANIZATION - 1; i++) {
      await service.create(organization, admin, input)
    }

    const results = await Promise.allSettled([
      service.create(organization, admin, input),
      service.create(organization, admin, input),
    ])

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    const rejected = results.find((r) => r.status === 'rejected')
    assert.instanceOf(rejected?.reason, ApiTokenLimitReachedError)
    const rows = await db.from('auth_access_tokens').count('* as total').first()
    assert.equal(Number(rows.total), API_MAX_TOKENS_PER_ORGANIZATION)
  })
})
