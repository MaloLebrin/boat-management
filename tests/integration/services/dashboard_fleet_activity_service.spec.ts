import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import DashboardFleetActivityService from '#services/dashboard_fleet_activity_service'
import EngineListService from '#services/engine_list_service'
import FeatureFlagService from '#services/feature_flag_service'
import ObjectTagService from '#services/object_tag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import TagService from '#services/tag_service'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { BoatIncidentFactory } from '#database/factories/boat_incident_factory'
import { BoatFuelLogFactory } from '#database/factories/boat_fuel_log_factory'
import { BoatDocumentFactory } from '#database/factories/boat_document_factory'
import BoatTrashService from '#services/boat_trash_service'
import app from '@adonisjs/core/services/app'

function service() {
  const flags = new FeatureFlagService(new PlatformAdminActionService())
  const objectTags = new ObjectTagService(new TagService(), flags)
  return new DashboardFleetActivityService(new EngineListService(objectTags))
}

test.group('DashboardFleetActivityService (#832)', () => {
  test('lists in-progress trips of the organization only, oldest first, with the exact total', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const orgId = user.organizationId!
    const boats = await BoatFactory.merge({ organizationId: orgId }).createMany(7)
    for (const [i, boat] of boats.entries()) {
      await NavigationLogFactory.merge({
        boatId: boat.id,
        organizationId: orgId,
        departedAt: DateTime.now().minus({ hours: 10 - i }),
        departurePortName: i === 0 ? 'Brest' : null,
        crewCount: i === 0 ? 4 : null,
      }).create()
    }
    // Terminée : hors liste
    await NavigationLogFactory.merge({
      boatId: boats[0]!.id,
      organizationId: orgId,
      status: 'completed',
      arrivedAt: DateTime.now(),
    }).create()
    // Autre organisation
    const other = await UserFactory.with('organization').create()
    const otherBoat = await BoatFactory.merge({ organizationId: other.organizationId! }).create()
    await NavigationLogFactory.merge({
      boatId: otherBoat.id,
      organizationId: other.organizationId!,
    }).create()

    const trips = await service().getActiveTrips(user)

    assert.equal(trips.total, 7)
    assert.equal(trips.items.length, 5)
    assert.equal(trips.items[0]!.boatName, boats[0]!.name)
    assert.equal(trips.items[0]!.departurePortName, 'Brest')
    assert.equal(trips.items[0]!.crewCount, 4)
    assert.isTrue(trips.items[0]!.departedAt < trips.items[1]!.departedAt)
  })

  test('fleet status derives in-port boats from the at-sea count and counts engines in maintenance', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const boats = await BoatFactory.merge({ organizationId: user.organizationId! }).createMany(3)
    await BoatEngineFactory.merge({ boatId: boats[0]!.id, status: 'in_maintenance' }).create()
    await BoatEngineFactory.merge({ boatId: boats[1]!.id }).create()

    const status = await service().getFleetStatus(
      boats.map((b) => b.id),
      1
    )
    assert.deepEqual(status, { total: 3, atSea: 1, inPort: 2, enginesInMaintenance: 1 })

    const empty = await service().getFleetStatus([], 0)
    assert.deepEqual(empty, { total: 0, atSea: 0, inPort: 0, enginesInMaintenance: 0 })
  })

  test('the pulse counts completed trips (with distance) and done tasks inside the 30-day window', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const orgId = user.organizationId!
    const boat = await BoatFactory.merge({ organizationId: orgId }).create()
    const now = DateTime.now()

    const completed = (daysAgo: number, nm: string | null) =>
      NavigationLogFactory.merge({
        boatId: boat.id,
        organizationId: orgId,
        status: 'completed',
        departedAt: now.minus({ days: daysAgo, hours: 4 }),
        arrivedAt: now.minus({ days: daysAgo }),
        distanceNm: nm,
      }).create()
    await completed(1, '12.5')
    await completed(29, '7')
    await completed(29, null)
    await completed(31, '100') // hors fenêtre
    await NavigationLogFactory.merge({ boatId: boat.id, organizationId: orgId }).create() // en cours

    const done = (daysAgo: number) =>
      BoatMaintenanceTaskFactory.merge({
        boatId: boat.id,
        status: 'done',
        doneAt: now.startOf('day').minus({ days: daysAgo }),
      }).create()
    await done(0)
    await done(29)
    await done(31) // hors fenêtre
    await BoatMaintenanceTaskFactory.merge({ boatId: boat.id }).create() // ouverte

    const pulse = await service().getPulse(user, [boat.id], now)

    assert.equal(pulse.windowDays, 30)
    assert.equal(pulse.tripsCompleted, 3)
    assert.equal(pulse.distanceNm, 19.5)
    assert.equal(pulse.tasksDone, 2)
  })

  test('returns zeros without organization or boats', async ({ assert }) => {
    const orphan = await UserFactory.merge({ organizationId: null }).create()
    const svc = service()
    assert.deepEqual(await svc.getActiveTrips(orphan), { items: [], total: 0 })
    const pulse = await svc.getPulse(orphan, [])
    assert.equal(pulse.tripsCompleted, 0)
    assert.equal(pulse.tasksDone, 0)
  })

  test('recent activity merges five sources, newest first, capped and never null', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const orgId = user.organizationId!
    const boat = await BoatFactory.merge({ organizationId: orgId }).create()
    const now = DateTime.now()

    await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: orgId,
      status: 'completed',
      departedAt: now.minus({ hours: 6 }),
      arrivedAt: now.minus({ hours: 1 }),
      departurePortName: 'Brest',
      arrivalPortName: 'Camaret',
      distanceNm: '18.5',
    }).create()
    await NavigationLogFactory.merge({ boatId: boat.id, organizationId: orgId }).create() // en cours : exclue
    await BoatMaintenanceTaskFactory.merge({
      boatId: boat.id,
      status: 'done',
      doneAt: now.startOf('day').minus({ days: 2 }),
    }).create()
    await BoatIncidentFactory.merge({ boatId: boat.id, organizationId: orgId }).create()
    await BoatFuelLogFactory.merge({
      boatId: boat.id,
      organizationId: orgId,
      quantityLiters: '40.000',
      totalCost: '80.00',
    }).create()
    await BoatDocumentFactory.merge({ boatId: boat.id, organizationId: orgId }).createMany(2)

    const svc = service()
    const items = await svc.getRecentActivity(user, [boat.id])

    // 1 sortie + 1 tâche + 1 incident + 1 plein + 2 documents : tout tient sous le plafond
    assert.equal(items.length, 6)
    assert.sameMembers(Array.from(new Set(items.map((i) => i.kind))), [
      'trip_completed',
      'task_done',
      'incident_reported',
      'fuel_logged',
      'document_added',
    ])
    for (let i = 1; i < items.length; i++) {
      assert.isTrue(
        items[i - 1]!.occurredAt >= items[i]!.occurredAt,
        'trié du plus récent au plus ancien'
      )
    }
    // Documents, incident et plein viennent d'être créés : plus récents que la sortie (J-1 h) et la tâche (J-2)
    assert.equal(items.at(-1)!.kind, 'task_done')
    const trip = items.find((i) => i.kind === 'trip_completed')!
    assert.equal(trip.kind === 'trip_completed' ? trip.distanceNm : null, 18.5)
    assert.equal(trip.href, `/boats/${boat.id}/navigation`)

    // Le plafond s'applique après fusion
    const capped = await svc.getRecentActivity(user, [boat.id], 3)
    assert.equal(capped.length, 3)
    assert.isFalse(capped.some((i) => i.kind === 'task_done'))

    const orphan = await UserFactory.merge({ organizationId: null }).create()
    assert.deepEqual(await svc.getRecentActivity(orphan, []), [])
  })

  test('the fuel summary aggregates the 30-day window, compares it to the previous one and names the top boat', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const orgId = user.organizationId!
    const [first, second] = await BoatFactory.merge({ organizationId: orgId }).createMany(2)
    const now = DateTime.now()
    const log = (boatId: number, daysAgo: number, liters: string, cost: string | null) =>
      BoatFuelLogFactory.merge({
        boatId,
        organizationId: orgId,
        fueledAt: now.minus({ days: daysAgo }),
        quantityLiters: liters,
        totalCost: cost,
      }).create()

    // Fenêtre courante : 40 L à 80 € et 60 L sans coût (ignoré pour le prix moyen).
    await log(first!.id, 5, '40.000', '80.00')
    await log(second!.id, 20, '60.000', null)
    // Fenêtre précédente : 50 L à 100 €.
    await log(first!.id, 45, '50.000', '100.00')
    // Trop ancien : hors des deux fenêtres.
    await log(first!.id, 70, '999.000', '1.00')
    // Autre organisation.
    const other = await UserFactory.with('organization').create()
    const otherBoat = await BoatFactory.merge({ organizationId: other.organizationId! }).create()
    await BoatFuelLogFactory.merge({
      boatId: otherBoat.id,
      organizationId: other.organizationId!,
      fueledAt: now.minus({ days: 1 }),
      quantityLiters: '500.000',
    }).create()

    const summary = await service().getFuelSummary(user, [first!.id, second!.id], now)

    assert.equal(summary.windowDays, 30)
    assert.equal(summary.liters, 100)
    assert.equal(summary.cost, 80)
    assert.equal(summary.avgPricePerLiter, 2)
    assert.equal(summary.fillUps, 2)
    assert.deepEqual(summary.previous, { liters: 50, cost: 100 })
    assert.deepEqual(summary.topBoat, { boatId: second!.id, boatName: second!.name, liters: 60 })

    // Sans plein sur la fenêtre précédente : pas de comparaison.
    const recent = await service().getFuelSummary(user, [second!.id], now)
    assert.isNull(recent.previous)
    assert.isNull(recent.avgPricePerLiter)

    const orphan = await UserFactory.create()
    const empty = await service().getFuelSummary(orphan, [])
    assert.equal(empty.fillUps, 0)
    assert.isNull(empty.topBoat)
  })

  test('a trashed boat leaves the active trips, the pulse and the activity feed (#1059)', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const orgId = user.organizationId!
    const live = await BoatFactory.merge({ organizationId: orgId }).create()
    const trashed = await BoatFactory.merge({ organizationId: orgId }).create()
    const base = { boatId: trashed.id, organizationId: orgId }

    await NavigationLogFactory.merge(base).create()
    await NavigationLogFactory.merge({
      ...base,
      status: 'completed',
      departedAt: DateTime.now().minus({ days: 2 }),
      arrivedAt: DateTime.now().minus({ days: 1 }),
      distanceNm: '12.5',
    }).create()
    await BoatIncidentFactory.merge(base).create()
    await BoatFuelLogFactory.merge(base).create()
    await BoatDocumentFactory.merge(base).create()

    const trash = await app.container.make(BoatTrashService)
    await trash.trash(user, trashed)

    const trips = await service().getActiveTrips(user)
    assert.deepEqual(trips, { items: [], total: 0 })

    // Le tableau de bord passe les bateaux vivants (le bateau en corbeille n'y est plus).
    const pulse = await service().getPulse(user, [live.id])
    assert.equal(pulse.tripsCompleted, 0)
    assert.equal(pulse.distanceNm, 0)

    const activity = await service().getRecentActivity(user, [live.id])
    assert.deepEqual(activity, [])
  })
})
