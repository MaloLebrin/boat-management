import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import AssistantToolsService from '#services/assistant_tools_service'
import { ASSISTANT_NAV_TARGETS } from '#shared/types/assistant'
import OrganizationMembership from '#models/organization_membership'
import { BoatFactory } from '#database/factories/boat_factory'
import BoatReservation from '#models/boat_reservation'
import { DateTime } from 'luxon'
import { defaultFleetReservationsSince } from '#shared/helpers/fleet_reservations_window'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { UserFactory } from '#database/factories/user_factory'
import {
  createAdminUser,
  createCharterAdminUser,
  createMechanicUser,
} from '#tests/functional/helpers'

async function createEnterpriseAdmin() {
  const user = await UserFactory.with('organization', 1, (org) =>
    org.merge({ plan: 'enterprise' })
  ).create()
  await OrganizationMembership.create({
    userId: user.id,
    organizationId: user.organizationId!,
    role: 'admin',
  })
  return user
}

async function makeService() {
  return app.container.make(AssistantToolsService)
}

test.group('Assistant FleetAi — cibles de navigation (#642)', () => {
  test('chaque cible correspond à une route réellement déclarée, chemin compris', ({ assert }) => {
    const routes = router.toJSON()
    const byName = new Map<string, string>()
    for (const domainRoutes of Object.values(routes)) {
      for (const route of domainRoutes) {
        if (route.name) byName.set(route.name, route.pattern)
      }
    }
    for (const [target, { path }] of Object.entries(ASSISTANT_NAV_TARGETS)) {
      const pattern = byName.get(target)
      assert.isDefined(pattern, `route "${target}" absente du routeur`)
      assert.equal(pattern, path, `chemin de "${target}"`)
    }
  })
})

test.group('Assistant FleetAi — registre d’outils (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('un admin Entreprise voit les treize outils', async ({ assert }) => {
    const user = await createEnterpriseAdmin()
    const service = await makeService()

    const definitions = await service.definitionsFor(user)
    const names = definitions.map((d) => d.name)
    assert.sameMembers(names, [
      'list_boats',
      'get_boat',
      'get_engine',
      'list_maintenance',
      'fleet_overview',
      'fleet_financial_report',
      'inventory_status',
      'list_tagged_objects',
      'list_ports',
      'list_operations',
      'list_commercial',
      'search_product_help',
      'get_organization_status',
    ])
  })

  test('un admin Pro sans module ne voit ni l’outil commercial ni les ports', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const service = await makeService()

    const definitions = await service.definitionsFor(user)
    const names = definitions.map((d) => d.name)
    assert.notInclude(names, 'list_commercial')
    // La cartographie de port est réservée au plan Entreprise.
    assert.notInclude(names, 'list_ports')
    assert.include(names, 'get_organization_status')
    // L'inventaire de pièces (#892) est ouvert dès le plan Pro.
    assert.include(names, 'inventory_status')
  })

  test('un admin Entreprise voit l’outil des ports', async ({ assert }) => {
    const user = await createEnterpriseAdmin()
    const service = await makeService()

    const definitions = await service.definitionsFor(user)
    const names = definitions.map((d) => d.name)
    assert.include(names, 'list_ports')
  })

  test('le module charter rend l’outil commercial visible sur un plan Pro', async ({ assert }) => {
    const user = await createCharterAdminUser()
    await user.load('organization')
    const service = await makeService()

    const definitions = await service.definitionsFor(user)
    const names = definitions.map((d) => d.name)
    assert.include(names, 'list_commercial')
  })

  // #1220 : le mechanic lit la facturation (`subscription.view`), pas les autres domaines.
  test('un mechanic n’obtient que la maintenance, l’aide produit et le statut de l’organisation', async ({
    assert,
  }) => {
    const admin = await createAdminUser()
    const mechanic = await createMechanicUser(admin.organizationId!)
    const service = await makeService()

    const definitions = await service.definitionsFor(mechanic)
    const names = definitions.map((d) => d.name)
    assert.sameMembers(names, [
      'list_maintenance',
      'search_product_help',
      'get_organization_status',
    ])
  })

  test('run re-vérifie la garde : un mechanic qui appelle l’outil factures est refusé', async ({
    assert,
  }) => {
    const admin = await createCharterAdminUser()
    const mechanic = await createMechanicUser(admin.organizationId!)
    const service = await makeService()

    const result = JSON.parse(
      await service.run(mechanic, {
        id: 'c1',
        name: 'list_commercial',
        arguments: { kind: 'invoices' },
      })
    ) as { error?: string }
    assert.equal(result.error, 'Not allowed for your role')
  })

  test('list_commercial borne les réservations et remonte le temps avec since (#1069)', async ({
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const old = DateTime.now().minus({ years: 2 })
    await BoatReservation.create({
      boatId: boat.id,
      organizationId: user.organizationId!,
      status: 'confirmed',
      startsAt: old,
      endsAt: old.plus({ days: 7 }),
      clientName: 'Old client',
    })
    const service = await makeService()
    const list = async (args: Record<string, unknown>) =>
      JSON.parse(
        await service.run(user, { id: 'c1', name: 'list_commercial', arguments: args })
      ) as { since: string; total: number }

    const recent = await list({ kind: 'reservations' })
    assert.equal(recent.since, defaultFleetReservationsSince())
    assert.equal(recent.total, 0)

    const since = old.minus({ months: 1 }).toISODate()!
    const history = await list({ kind: 'reservations', since })
    assert.equal(history.since, since)
    assert.equal(history.total, 1)

    // Une borne invalide retombe sur la fenêtre par défaut.
    const invalid = await list({ kind: 'reservations', since: '0000-01-01' })
    assert.equal(invalid.since, defaultFleetReservationsSince())
  })

  test('un nom d’outil inconnu renvoie la liste des noms valides', async ({ assert }) => {
    const user = await createAdminUser()
    const service = await makeService()

    const result = JSON.parse(
      await service.run(user, { id: 'c1', name: 'drop_database', arguments: {} })
    ) as { error?: string; validTools?: string[] }
    assert.include(result.error, 'drop_database')
    assert.include(result.validTools, 'list_boats')
  })

  test('un id de bateau d’une autre organisation ne renvoie jamais de données', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const stranger = await createAdminUser()
    const foreignBoat = await BoatFactory.merge({
      organizationId: stranger.organizationId!,
      name: 'Intrus',
    }).create()
    const service = await makeService()

    const serialized = await service.run(user, {
      id: 'c1',
      name: 'get_boat',
      arguments: { boatId: foreignBoat.id },
    })
    const result = JSON.parse(serialized) as { error?: string }
    assert.isString(result.error)
    assert.notInclude(serialized, 'Intrus')
  })

  test('un id de moteur d’une autre organisation ne renvoie jamais de données', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const stranger = await createAdminUser()
    const foreignBoat = await BoatFactory.merge({
      organizationId: stranger.organizationId!,
    }).create()
    const foreignEngine = await BoatEngineFactory.merge({ boatId: foreignBoat.id }).create()
    const service = await makeService()

    const result = JSON.parse(
      await service.run(user, {
        id: 'c1',
        name: 'get_engine',
        arguments: { engineId: foreignEngine.id },
      })
    ) as { error?: string }
    assert.equal(result.error, 'Engine not found in your fleet')
  })

  test('les arguments string sont coercés (« 22 » vaut 22)', async ({ assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({
      organizationId: user.organizationId!,
      name: 'Pen Duick',
    }).create()
    const service = await makeService()

    const result = JSON.parse(
      await service.run(user, {
        id: 'c1',
        name: 'get_boat',
        arguments: { boatId: String(boat.id) },
      })
    ) as { id?: number; name?: string }
    assert.equal(result.id, boat.id)
    assert.equal(result.name, 'Pen Duick')
  })
})
