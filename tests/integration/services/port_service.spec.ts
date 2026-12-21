import { test } from '@japa/runner'
import PortService from '#services/port_service'
import Port from '#models/port'
import { PortNotFoundError, PortHasBoatsError } from '#exceptions/port_errors'
import { UserNotInOrganizationError } from '#exceptions/organization_errors'
import { UserFactory } from '#database/factories/user_factory'
import { PortFactory } from '#database/factories/port_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { PontoonFactory } from '#database/factories/pontoon_factory'
import Spot from '#models/spot'
import MarinaStay from '#models/marina_stay'
import MooringContract from '#models/mooring_contract'
import { MouillageFactory } from '#database/factories/mouillage_factory'
import { SpotFactory } from '#database/factories/spot_factory'
import { DateTime } from 'luxon'

/**
 * Depuis #604 les listes de ports sont fermées hors plan Entreprise : les tests qui
 * exercent `listForUser` / `listWithSpotsForOrg` / `listNamesForOrg` doivent
 * partir d'une organisation au plan `enterprise`, seul plan qui l'inclut.
 */
function enterprisePlanUser() {
  return UserFactory.with('organization', 1, (org) => org.merge({ plan: 'enterprise' })).create()
}

test.group('PortService (unit)', () => {
  // ── createForUser ────────────────────────────────────────────────────────

  test("createForUser crée un port dans l'organisation de l'utilisateur", async ({ assert }) => {
    const user = await UserFactory.with('organization').create()

    const svc = new PortService()
    const port = await svc.createForUser(user, { name: 'Port Vieux' })

    assert.equal(port.name, 'Port Vieux')
    assert.equal(port.organizationId, user.organizationId!)
    assert.isNumber(port.id)
  })

  test('createForUser stocke les champs optionnels', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()

    const svc = new PortService()
    const port = await svc.createForUser(user, {
      name: 'Port Méditerranée',
      city: 'Marseille',
      country: 'France',
      address: '1 quai du port',
      notes: 'Port principal',
    })

    assert.equal(port.city, 'Marseille')
    assert.equal(port.country, 'France')
    assert.equal(port.address, '1 quai du port')
    assert.equal(port.notes, 'Port principal')
  })

  test("createForUser throw UserNotInOrganizationError si l'user n'a pas d'org", async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    // l'utilisateur n'a pas d'organizationId
    user.organizationId = null as unknown as number

    const svc = new PortService()
    await assert.rejects(
      () => svc.createForUser(user, { name: 'Port X' }),
      UserNotInOrganizationError
    )
  })

  // ── getForUserOrFail ─────────────────────────────────────────────────────

  test("getForUserOrFail retourne le port de l'organisation", async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()

    const svc = new PortService()
    const found = await svc.getForUserOrFail(user, port.id)

    assert.equal(found.id, port.id)
    assert.equal(found.name, port.name)
  })

  test("getForUserOrFail throw PortNotFoundError pour un port d'une autre org", async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const otherPort = await PortFactory.with('organization').create()

    const svc = new PortService()
    await assert.rejects(() => svc.getForUserOrFail(user, otherPort.id), PortNotFoundError)
  })

  test("getForUserOrFail throw PortNotFoundError si l'user n'a pas d'org", async ({ assert }) => {
    const user = await UserFactory.create()
    user.organizationId = null as unknown as number

    const svc = new PortService()
    await assert.rejects(() => svc.getForUserOrFail(user, 999), PortNotFoundError)
  })

  test('getForUserOrFail throw PortNotFoundError pour un id inexistant', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()

    const svc = new PortService()
    await assert.rejects(() => svc.getForUserOrFail(user, 999999), PortNotFoundError)
  })

  // ── updateForUser ────────────────────────────────────────────────────────

  test('updateForUser met à jour les champs du port', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()

    const svc = new PortService()
    const updated = await svc.updateForUser(user, port, {
      name: 'Nouveau Nom',
      city: 'Nice',
      country: 'France',
    })

    assert.equal(updated.name, 'Nouveau Nom')
    assert.equal(updated.city, 'Nice')
    assert.equal(updated.country, 'France')

    const persisted = await Port.findOrFail(port.id)
    assert.equal(persisted.name, 'Nouveau Nom')
  })

  test("updateForUser throw PortNotFoundError pour un port d'une autre org", async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const otherPort = await PortFactory.with('organization').create()

    const svc = new PortService()
    await assert.rejects(
      () => svc.updateForUser(user, otherPort, { name: 'Hack' }),
      PortNotFoundError
    )
  })

  // ── deleteForUser ────────────────────────────────────────────────────────

  test('deleteForUser supprime le port vide', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()

    const svc = new PortService()
    await svc.deleteForUser(user, port)

    const found = await Port.find(port.id)
    assert.isNull(found)
  })

  test("deleteForUser throw PortNotFoundError pour un port d'une autre org", async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const otherPort = await PortFactory.with('organization').create()

    const svc = new PortService()
    await assert.rejects(() => svc.deleteForUser(user, otherPort), PortNotFoundError)
  })

  test('deleteForUser throw PortHasBoatsError quand un bateau est amarré via un pontoon', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()
    const pontoon = await PontoonFactory.merge({ portId: port.id }).create()
    const spot = await Spot.create({
      pontoonId: pontoon.id,
      mouillageId: null,
      name: 'A1',
      description: null,
      organizationId: user.organizationId!,
    })
    await BoatFactory.merge({ organizationId: user.organizationId!, spotId: spot.id }).create()

    const svc = new PortService()
    await assert.rejects(() => svc.deleteForUser(user, port), PortHasBoatsError)
  })

  // ── getWithPontoonsAndMouillagesOrFail : hasActiveBooking (#1181) ─────────

  test('chaque place indique si une escale active ou un contrat actif la réserve', async ({
    assert,
  }) => {
    const user = await enterprisePlanUser()
    const organizationId = user.organizationId!
    const port = await PortFactory.merge({ organizationId }).create()
    const pontoon = await PontoonFactory.merge({ portId: port.id }).create()
    const mouillage = await MouillageFactory.merge({ portId: port.id }).create()
    const [stayed, contracted, closed, free] = await Promise.all([
      SpotFactory.merge({ organizationId, pontoonId: pontoon.id, name: 'A1' }).create(),
      SpotFactory.merge({ organizationId, pontoonId: pontoon.id, name: 'A2' }).create(),
      SpotFactory.merge({ organizationId, pontoonId: pontoon.id, name: 'A3' }).create(),
      SpotFactory.merge({ organizationId, mouillageId: mouillage.id, name: 'B1' }).create(),
    ])
    const stay = (spotId: number, status: 'expected' | 'departed' | 'cancelled') =>
      MarinaStay.create({
        organizationId,
        portId: port.id,
        spotId,
        visitorName: 'Belle Île',
        arrivalOn: DateTime.fromISO('2026-07-01'),
        departureOn: DateTime.fromISO('2026-07-04'),
        status,
        nightlyRate: 30,
        services: [],
      })
    const contract = (spotId: number, status: 'active' | 'terminated') =>
      MooringContract.create({
        organizationId,
        portId: port.id,
        spotId,
        startsOn: DateTime.fromISO('2026-07-01'),
        periodicity: 'monthly',
        amount: 450,
        status,
      })
    await stay(stayed!.id, 'expected')
    await contract(contracted!.id, 'active')
    await stay(closed!.id, 'departed')
    await stay(closed!.id, 'cancelled')
    await contract(closed!.id, 'terminated')

    const detail = await new PortService().getWithPontoonsAndMouillagesOrFail(user, port.id)
    const spots = [
      ...detail.pontoons.flatMap((p) => p.spots),
      ...detail.mouillages.flatMap((m) => m.spots),
    ]
    const flag = (id: number) => spots.find((s) => s.id === id)?.hasActiveBooking

    assert.isTrue(flag(stayed!.id), 'escale attendue')
    assert.isTrue(flag(contracted!.id), 'contrat actif')
    assert.isFalse(flag(closed!.id), 'historique seul')
    assert.isFalse(flag(free!.id), 'place libre')
  })

  // ── listForUser ──────────────────────────────────────────────────────────

  test("listForUser retourne uniquement les ports de l'organisation", async ({ assert }) => {
    const user = await enterprisePlanUser()
    await PortFactory.merge({ organizationId: user.organizationId! }).createMany(2)
    // port d'une autre org
    await PortFactory.with('organization').create()

    const svc = new PortService()
    const ports = await svc.listForUser(user)

    assert.lengthOf(ports, 2)
    for (const p of ports) {
      assert.isNumber(p.id)
      assert.isString(p.name)
    }
  })

  test("listForUser retourne un tableau vide si l'user n'a pas d'org", async ({ assert }) => {
    const user = await UserFactory.create()
    user.organizationId = null as unknown as number

    const svc = new PortService()
    const ports = await svc.listForUser(user)

    assert.deepEqual(ports, [])
  })

  test('listForUser retourne les compteurs boatCount et freeSpots', async ({ assert }) => {
    const user = await enterprisePlanUser()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()
    const pontoon = await PontoonFactory.merge({ portId: port.id }).create()
    const spot = await Spot.create({
      pontoonId: pontoon.id,
      mouillageId: null,
      name: 'B1',
      description: null,
      organizationId: user.organizationId!,
    })
    await BoatFactory.merge({ organizationId: user.organizationId!, spotId: spot.id }).create()

    const svc = new PortService()
    const ports = await svc.listForUser(user)
    const found = ports.find((p) => p.id === port.id)

    assert.isDefined(found)
    assert.equal(found!.boatCount, 1)
    assert.equal(found!.totalSpots, 1)
    assert.equal(found!.freeSpots, 0)
  })

  // ── listWithSpotsForOrg ──────────────────────────────────────────────────

  test('listWithSpotsForOrg retourne les ports avec pontoons et mouillages préchargés', async ({
    assert,
  }) => {
    const user = await enterprisePlanUser()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()
    await PontoonFactory.merge({ portId: port.id }).create()

    const svc = new PortService()
    const ports = await svc.listWithSpotsForOrg(user)

    assert.isTrue(ports.length >= 1)
    const found = ports.find((p) => p.id === port.id)
    assert.isDefined(found)
    assert.isArray(found!.pontoons)
    assert.lengthOf(found!.pontoons, 1)
  })

  // ── garde de plan (#604) ─────────────────────────────────────────────────

  test('listForUser retourne un tableau vide sur un plan Starter', async ({ assert }) => {
    const user = await UserFactory.with('organization', 1, (org) =>
      org.merge({ plan: 'starter' })
    ).create()
    await PortFactory.merge({ organizationId: user.organizationId! }).createMany(2)

    const svc = new PortService()

    assert.deepEqual(await svc.listForUser(user), [])
  })

  test('listWithSpotsForOrg retourne un tableau vide sur un plan Starter', async ({ assert }) => {
    const user = await UserFactory.with('organization', 1, (org) =>
      org.merge({ plan: 'starter' })
    ).create()
    const port = await PortFactory.merge({ organizationId: user.organizationId! }).create()
    await PontoonFactory.merge({ portId: port.id }).create()

    const svc = new PortService()

    assert.deepEqual(await svc.listWithSpotsForOrg(user), [])
  })

  test('listNamesForOrg retourne un tableau vide sur un plan Starter', async ({ assert }) => {
    const user = await UserFactory.with('organization', 1, (org) =>
      org.merge({ plan: 'starter' })
    ).create()
    await PortFactory.merge({ organizationId: user.organizationId!, name: 'Concarneau' }).create()

    const svc = new PortService()

    assert.deepEqual(await svc.listNamesForOrg(user), [])
  })

  test('listForUser et listNamesForOrg retournent un tableau vide sur un plan Pro', async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization', 1, (org) =>
      org.merge({ plan: 'pro' })
    ).create()
    await PortFactory.merge({ organizationId: user.organizationId!, name: 'Concarneau' }).create()

    const svc = new PortService()

    assert.deepEqual(await svc.listForUser(user), [])
    assert.deepEqual(await svc.listNamesForOrg(user), [])
  })

  test('listNamesForOrg reste peuplé sur un plan Entreprise', async ({ assert }) => {
    const user = await enterprisePlanUser()
    const port = await PortFactory.merge({
      organizationId: user.organizationId!,
      name: 'Concarneau',
    }).create()

    const svc = new PortService()

    assert.deepEqual(await svc.listNamesForOrg(user), [{ id: port.id, name: 'Concarneau' }])
  })

  test("listWithSpotsForOrg retourne un tableau vide si l'user n'a pas d'org", async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    user.organizationId = null as unknown as number

    const svc = new PortService()
    const ports = await svc.listWithSpotsForOrg(user)

    assert.deepEqual(ports, [])
  })
})
