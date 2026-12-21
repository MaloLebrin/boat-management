import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import MarinaStay from '#models/marina_stay'
import MooringContract from '#models/mooring_contract'
import Mouillage from '#models/mouillage'
import Pontoon from '#models/pontoon'
import Port from '#models/port'
import type User from '#models/user'
import { MouillageFactory } from '#database/factories/mouillage_factory'
import { PontoonFactory } from '#database/factories/pontoon_factory'
import { PortFactory } from '#database/factories/port_factory'
import { SpotFactory } from '#database/factories/spot_factory'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import type { MarinaStayStatus, MooringContractStatus } from '#shared/types/marina'

/**
 * Supprimer un port, un ponton ou un mouillage est refusé tant qu'une escale
 * `expected`/`arrived` ou un contrat actif tient une de ses places (#1181).
 *
 * `marina_stays` et `mooring_contracts` cascadent sur `port_id`/`spot_id` :
 * avant, la suppression effaçait ces réservations — même facturées — sans un
 * mot, puisque seule l'affectation d'un bateau (`boats.spot_id`) était testée.
 * L'historique (escales parties, facturées, annulées ; contrats résiliés) ne
 * bloque pas : il suit la cascade comme avant.
 */

type Level = 'port' | 'pontoon' | 'mouillage'

interface Decor {
  portId: number
  containerId: number
  spotId: number
  url: string
}

async function seedDecor(user: User, level: Level): Promise<Decor> {
  const organizationId = user.organizationId!
  const port = await PortFactory.merge({ organizationId }).create()

  if (level === 'mouillage') {
    const mouillage = await MouillageFactory.merge({ portId: port.id }).create()
    const spot = await SpotFactory.merge({ organizationId, mouillageId: mouillage.id }).create()
    return {
      portId: port.id,
      containerId: mouillage.id,
      spotId: spot.id,
      url: `/ports/${port.id}/mouillages/${mouillage.id}`,
    }
  }

  const pontoon = await PontoonFactory.merge({ portId: port.id }).create()
  const spot = await SpotFactory.merge({ organizationId, pontoonId: pontoon.id }).create()
  return {
    portId: port.id,
    containerId: pontoon.id,
    spotId: spot.id,
    url: level === 'port' ? `/ports/${port.id}` : `/ports/${port.id}/pontoons/${pontoon.id}`,
  }
}

function seedStay(user: User, decor: Decor, status: MarinaStayStatus) {
  return MarinaStay.create({
    organizationId: user.organizationId!,
    portId: decor.portId,
    spotId: decor.spotId,
    visitorName: 'Belle Île',
    arrivalOn: DateTime.fromISO('2026-07-01'),
    departureOn: DateTime.fromISO('2026-07-04'),
    status,
    nightlyRate: 30,
    services: [],
  })
}

function seedContract(user: User, decor: Decor, status: MooringContractStatus) {
  return MooringContract.create({
    organizationId: user.organizationId!,
    portId: decor.portId,
    spotId: decor.spotId,
    startsOn: DateTime.fromISO('2026-07-01'),
    periodicity: 'monthly',
    amount: 450,
    nextInvoiceOn: status === 'active' ? DateTime.fromISO('2026-08-01') : null,
    status,
  })
}

async function stillExists(level: Level, decor: Decor): Promise<boolean> {
  if (level === 'port') return (await Port.find(decor.portId)) !== null
  if (level === 'pontoon') return (await Pontoon.find(decor.containerId)) !== null
  return (await Mouillage.find(decor.containerId)) !== null
}

const CASES: { level: Level; message: string }[] = [
  {
    level: 'port',
    message: 'Cannot delete this port: an active stay or mooring contract holds one of its berths.',
  },
  {
    level: 'pontoon',
    message:
      'Cannot delete this pontoon: an active stay or mooring contract holds one of its berths.',
  },
  {
    level: 'mouillage',
    message:
      'Cannot delete this mooring: an active stay or mooring contract holds one of its berths.',
  },
]

test.group('Ports — supprimer une place réservée par une escale ou un contrat', (group) => {
  group.each.setup(() => truncateDb())

  for (const { level, message } of CASES) {
    for (const status of ['expected', 'arrived'] as const) {
      test(`${level} : refusé avec une escale « ${status} », rien n'est effacé`, async ({
        client,
        assert,
      }) => {
        const user = await createEnterpriseAdminUser()
        const decor = await seedDecor(user, level)
        const stay = await seedStay(user, decor, status)

        const response = await client
          .delete(decor.url)
          .header('referer', `/ports/${decor.portId}`)
          .loginAs(user)
          .redirects(0)

        response.assertStatus(302)
        response.assertHeader('location', `/ports/${decor.portId}`)
        response.assertFlashMessage('error', message)
        assert.isTrue(await stillExists(level, decor))
        assert.isNotNull(await MarinaStay.find(stay.id), "l'escale est conservée")
      })
    }

    test(`${level} : refusé avec un contrat actif, rien n'est effacé`, async ({
      client,
      assert,
    }) => {
      const user = await createEnterpriseAdminUser()
      const decor = await seedDecor(user, level)
      const contract = await seedContract(user, decor, 'active')

      const response = await client
        .delete(decor.url)
        .header('referer', `/ports/${decor.portId}`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertHeader('location', `/ports/${decor.portId}`)
      response.assertFlashMessage('error', message)
      assert.isTrue(await stillExists(level, decor))
      assert.isNotNull(await MooringContract.find(contract.id), 'le contrat est conservé')
    })

    test(`${level} : autorisé quand escales et contrats sont clos ou annulés`, async ({
      client,
      assert,
    }) => {
      const user = await createEnterpriseAdminUser()
      const decor = await seedDecor(user, level)
      for (const status of ['departed', 'invoiced', 'cancelled'] as const) {
        await seedStay(user, decor, status)
      }
      await seedContract(user, decor, 'terminated')

      const response = await client.delete(decor.url).loginAs(user).redirects(0)

      response.assertStatus(302)
      response.assertFlashMissing('error')
      assert.isFalse(await stillExists(level, decor))
    })
  }

  test("une escale active d'un autre ponton du port ne bloque pas ce ponton", async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const decor = await seedDecor(user, 'pontoon')
    const otherPontoon = await PontoonFactory.merge({ portId: decor.portId }).create()
    const otherSpot = await SpotFactory.merge({
      organizationId: user.organizationId!,
      pontoonId: otherPontoon.id,
    }).create()
    await seedStay(user, { ...decor, spotId: otherSpot.id }, 'arrived')

    const response = await client.delete(decor.url).loginAs(user).redirects(0)

    response.assertFlashMissing('error')
    assert.isNull(await Pontoon.find(decor.containerId))
    assert.isNotNull(await Pontoon.find(otherPontoon.id))
  })
})
