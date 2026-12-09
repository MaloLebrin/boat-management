import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Organization from '#models/organization'
import type User from '#models/user'
import ApiTokenService from '#services/api_token_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { ClientFactory } from '#database/factories/client_factory'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { truncateDb } from '#tests/utils/db'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { API_RATE_LIMIT_PER_MINUTE } from '#shared/constants/public_api'
import { API_TOKEN_SCOPES, type ApiTokenScope } from '#shared/types/public_api'

/**
 * API publique v1 (#873) : jeton d'organisation en `Authorization: Bearer`,
 * plan Entreprise, portées, isolation entre organisations, pagination,
 * `ETag` et limitation de débit.
 */

async function issueToken(
  user: User,
  scopes: readonly ApiTokenScope[] = API_TOKEN_SCOPES,
  expiresInDays: number | null = null
): Promise<string> {
  const service = await app.container.make(ApiTokenService)
  const organization = await Organization.findOrFail(user.organizationId)
  const created = await service.create(organization, user, {
    name: 'Intégration',
    scopes: [...scopes],
    expiresInDays,
  })
  return created.secret
}

async function enterpriseWithToken(scopes?: readonly ApiTokenScope[]) {
  const user = await createEnterpriseAdminUser()
  const token = await issueToken(user, scopes)
  return { user, token, organizationId: user.organizationId! }
}

test.group('API v1 — authentification par jeton (#873)', (group) => {
  group.each.setup(() => truncateDb())

  test('sans jeton : 401 JSON avec WWW-Authenticate', async ({ client }) => {
    const response = await client.get('/api/v1/boats')
    response.assertStatus(401)
    response.assertBodyContains({ error: 'unauthorized' })
    response.assertHeader('www-authenticate', 'Bearer realm="api"')
  })

  test('jeton inconnu ou mal formé : 401', async ({ client }) => {
    await enterpriseWithToken()
    for (const header of ['Bearer fai_bogus.secret', 'Basic abc', 'Bearer ']) {
      const response = await client.get('/api/v1/boats').header('Authorization', header)
      response.assertStatus(401)
    }
  })

  test('un jeton valide lit la flotte et pose last_used_at', async ({ client, assert }) => {
    const { token, organizationId } = await enterpriseWithToken()
    await BoatFactory.merge({ organizationId, name: 'Albatros' }).create()

    const response = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)

    response.assertStatus(200)
    const body = response.body()
    assert.lengthOf(body.data, 1)
    assert.equal(body.data[0].name, 'Albatros')
    assert.isNull(body.nextCursor)
    const row = await db.from('auth_access_tokens').first()
    assert.isNotNull(row.last_used_at)
  })

  test('un secret faux sur un identifiant valide ne touche pas last_used_at', async ({
    client,
    assert,
  }) => {
    const { token } = await enterpriseWithToken()
    const [identifier] = token.split('.')

    const response = await client
      .get('/api/v1/boats')
      .header('Authorization', `Bearer ${identifier}.faux-secret`)

    response.assertStatus(401)
    const row = await db.from('auth_access_tokens').first()
    assert.isNull(row.last_used_at)
  })

  test('un jeton révoqué est refusé', async ({ client }) => {
    const { user, token } = await enterpriseWithToken()
    const service = await app.container.make(ApiTokenService)
    const organization = await Organization.findOrFail(user.organizationId)
    const [row] = await service.listForOrganization(organization.id)
    await service.revoke(organization, user, row.id)

    const response = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    response.assertStatus(401)
  })

  test('un jeton expiré est refusé', async ({ client }) => {
    const { token } = await enterpriseWithToken()
    await db
      .from('auth_access_tokens')
      .update({ expires_at: DateTime.now().minus({ minutes: 1 }).toJSDate() })

    const response = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    response.assertStatus(401)
  })

  test('une organisation passée sous Entreprise est refusée (403 plan_not_allowed)', async ({
    client,
  }) => {
    const { token, organizationId } = await enterpriseWithToken()
    await Organization.query().where('id', organizationId).update({ plan: 'pro' })

    const response = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    response.assertStatus(403)
    response.assertBodyContains({ error: 'plan_not_allowed' })
  })

  test('une portée manquante répond 403 insufficient_scope', async ({ client }) => {
    const { token } = await enterpriseWithToken(['read:boats'])

    const ok = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    ok.assertStatus(200)

    for (const path of ['/api/v1/invoices', '/api/v1/clients', '/api/v1/reservations']) {
      const response = await client.get(path).header('Authorization', `Bearer ${token}`)
      response.assertStatus(403)
      response.assertBodyContains({ error: 'insufficient_scope' })
    }
  })
})

test.group('API v1 — isolation entre organisations (#873)', (group) => {
  group.each.setup(() => truncateDb())

  test('les listes ne contiennent que les données de l’organisation du jeton', async ({
    client,
    assert,
  }) => {
    const { token, organizationId } = await enterpriseWithToken()
    const other = await createEnterpriseAdminUser()
    const otherOrgId = other.organizationId!

    const ownBoat = await BoatFactory.merge({ organizationId }).create()
    const otherBoat = await BoatFactory.merge({ organizationId: otherOrgId }).create()
    await BoatReservationFactory.merge({ organizationId, boatId: ownBoat.id }).create()
    await BoatReservationFactory.merge({
      organizationId: otherOrgId,
      boatId: otherBoat.id,
    }).create()
    const ownClient = await ClientFactory.merge({ organizationId }).create()
    const otherClient = await ClientFactory.merge({ organizationId: otherOrgId }).create()
    await InvoiceFactory.merge({ organizationId, clientId: ownClient.id }).create()
    await InvoiceFactory.merge({ organizationId: otherOrgId, clientId: otherClient.id }).create()

    for (const path of [
      '/api/v1/boats',
      '/api/v1/reservations',
      '/api/v1/clients',
      '/api/v1/invoices',
    ]) {
      const response = await client.get(path).header('Authorization', `Bearer ${token}`)
      response.assertStatus(200)
      const data = response.body().data as Array<Record<string, unknown>>
      assert.isAbove(data.length, 0, path)
      for (const item of data) {
        if ('organizationId' in item) assert.equal(item.organizationId, organizationId, path)
      }
    }

    const boats = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    assert.deepEqual(
      (boats.body().data as Array<{ id: number }>).map((b) => b.id),
      [ownBoat.id]
    )
    const invoices = await client.get('/api/v1/invoices').header('Authorization', `Bearer ${token}`)
    assert.lengthOf(invoices.body().data, 1)
    const clients = await client.get('/api/v1/clients').header('Authorization', `Bearer ${token}`)
    assert.deepEqual(
      (clients.body().data as Array<{ id: number }>).map((c) => c.id),
      [ownClient.id]
    )
  })

  test('un bateau d’une autre organisation répond 404, comme un id inexistant', async ({
    client,
  }) => {
    const { token } = await enterpriseWithToken()
    const other = await createEnterpriseAdminUser()
    const foreign = await BoatFactory.merge({ organizationId: other.organizationId! }).create()
    await BoatMaintenanceTaskFactory.merge({ boatId: foreign.id }).create()

    for (const path of [
      `/api/v1/boats/${foreign.id}`,
      `/api/v1/boats/${foreign.id}/maintenance-tasks`,
      '/api/v1/boats/999999',
    ]) {
      const response = await client.get(path).header('Authorization', `Bearer ${token}`)
      response.assertStatus(404)
      response.assertBodyContains({ error: 'not_found' })
    }
  })
})

test.group('API v1 — ressources, pagination, ETag, débit (#873)', (group) => {
  group.each.setup(() => truncateDb())

  test('fiche bateau et tâches d’entretien', async ({ client, assert }) => {
    const { token, organizationId } = await enterpriseWithToken()
    const boat = await BoatFactory.merge({ organizationId, name: 'Mistral' }).create()
    await boat.refresh()
    await BoatMaintenanceTaskFactory.merge({ boatId: boat.id, title: 'Vidange' }).create()

    const show = await client
      .get(`/api/v1/boats/${boat.id}`)
      .header('Authorization', `Bearer ${token}`)
    show.assertStatus(200)
    assert.equal(show.body().data.name, 'Mistral')
    assert.equal(show.body().data.status, boat.status)

    const tasks = await client
      .get(`/api/v1/boats/${boat.id}/maintenance-tasks`)
      .header('Authorization', `Bearer ${token}`)
    tasks.assertStatus(200)
    assert.equal(tasks.body().data[0].title, 'Vidange')
    assert.equal(tasks.body().data[0].boatId, boat.id)
  })

  test('pagination par curseur : chaque bateau servi une fois', async ({ client, assert }) => {
    const { token, organizationId } = await enterpriseWithToken()
    const boats = await BoatFactory.merge({ organizationId }).createMany(5)

    const seen: number[] = []
    let cursor: string | null = null
    let pages = 0
    do {
      const qs: Record<string, string> = { limit: '2' }
      if (cursor) qs.cursor = cursor
      const response = await client
        .get('/api/v1/boats')
        .qs(qs)
        .header('Authorization', `Bearer ${token}`)
      response.assertStatus(200)
      seen.push(...(response.body().data as Array<{ id: number }>).map((b) => b.id))
      cursor = response.body().nextCursor
      pages++
    } while (cursor && pages < 10)

    assert.equal(pages, 3)
    assert.deepEqual(
      seen,
      boats.map((b) => b.id).sort((a, b) => a - b)
    )
  })

  test('un curseur illisible répond 422 au lieu de repartir de la première page', async ({
    client,
  }) => {
    const { token, organizationId } = await enterpriseWithToken()
    await BoatFactory.merge({ organizationId }).create()

    const response = await client
      .get('/api/v1/boats')
      .qs({ cursor: '%%%tronqué' })
      .header('Authorization', `Bearer ${token}`)

    response.assertStatus(422)
    response.assertBodyContains({ error: 'validation' })
  })

  test('les réservations d’un bateau à la corbeille ne sont plus servies', async ({
    client,
    assert,
  }) => {
    const { token, organizationId } = await enterpriseWithToken()
    const kept = await BoatFactory.merge({ organizationId, name: 'Gardé' }).create()
    const trashed = await BoatFactory.merge({ organizationId }).create()
    await BoatReservationFactory.merge({ organizationId, boatId: kept.id }).create()
    await BoatReservationFactory.merge({ organizationId, boatId: trashed.id }).create()
    await db.from('boats').where('id', trashed.id).update({ deleted_at: new Date() })

    const response = await client
      .get('/api/v1/reservations')
      .header('Authorization', `Bearer ${token}`)

    response.assertStatus(200)
    const data = response.body().data as Array<{ boatId: number; boatName: string }>
    assert.deepEqual(
      data.map((r) => r.boatId),
      [kept.id]
    )
    assert.equal(data[0].boatName, 'Gardé')
  })

  test('ETag : If-None-Match identique répond 304', async ({ client, assert }) => {
    const { token, organizationId } = await enterpriseWithToken()
    await BoatFactory.merge({ organizationId }).create()

    const first = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    const etag = first.header('etag') ?? ''
    assert.isNotEmpty(etag)

    const second = await client
      .get('/api/v1/boats')
      .header('Authorization', `Bearer ${token}`)
      .header('If-None-Match', etag)
    second.assertStatus(304)
  })

  test('en-têtes X-RateLimit par jeton', async ({ client, assert }) => {
    const { token } = await enterpriseWithToken()

    const first = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)
    const second = await client.get('/api/v1/boats').header('Authorization', `Bearer ${token}`)

    assert.equal(first.header('x-ratelimit-limit'), String(API_RATE_LIMIT_PER_MINUTE))
    assert.equal(
      Number(second.header('x-ratelimit-remaining')),
      Number(first.header('x-ratelimit-remaining')) - 1
    )
  })
})
