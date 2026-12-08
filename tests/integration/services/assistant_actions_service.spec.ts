import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { Bouncer } from '@adonisjs/bouncer'
import * as abilities from '#abilities/main'
import { policies } from '#generated/policies'
import BoatFuelLog from '#models/boat_fuel_log'
import BoatIncident from '#models/boat_incident'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import BoatReservation from '#models/boat_reservation'
import Client from '#models/client'
import NavigationLog from '#models/navigation_log'
import type Boat from '#models/boat'
import User from '#models/user'
import AssistantActionsService from '#services/assistant_actions_service'
import OrganizationModuleService from '#services/organization_module_service'
import { AiInvalidResponseError } from '#exceptions/ai_errors'
import {
  AssistantActionEntityGoneError,
  AssistantActionNotAllowedError,
  AssistantActionNotExecutableError,
} from '#exceptions/assistant_errors'
import { BoatNotFoundError } from '#exceptions/boat_errors'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { ClientFactory } from '#database/factories/client_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { createAdminUser, createBoatOwnerUser, createMechanicUser } from '#tests/functional/helpers'
import type {
  AssistantActionKind,
  AssistantFleetRoster,
  AssistantPendingAction,
  AssistantProposedAction,
} from '#shared/types/assistant'

/**
 * `AssistantActionsService`, testé en direct (#1070) : c'est la seule porte
 * par laquelle une proposition de l'IA devient une écriture. Trois verrous y
 * vivent — le kind proposé doit être permis (rôle + plan), chaque id doit
 * sortir du roster de l'organisation ou d'une requête bornée, et l'exécution
 * revérifie le plan. Ces cas les attaquent un par un, sans passer par le chat.
 */

const ALWAYS_KINDS: AssistantActionKind[] = [
  'create_task',
  'add_engine_hours',
  'start_trip',
  'close_trip',
  'log_fuel',
  'report_incident',
  'set_part_stock',
]

const CONTEXT = { tzOffsetMinutes: 120 }

async function fleet(user: User) {
  const boat = await BoatFactory.merge({
    organizationId: user.organizationId!,
    name: 'Mistral II',
  }).create()
  const engine = await BoatEngineFactory.merge({
    boatId: boat.id,
    kind: 'outboard',
    brand: 'Yamaha',
    model: '4AS',
    hours: 120,
  }).create()
  const roster: AssistantFleetRoster = {
    boats: [{ id: boat.id, name: boat.name, engines: [{ id: engine.id, label: 'Yamaha 4AS' }] }],
    truncated: false,
  }
  return { boat, engine, roster }
}

async function grant(user: User, module: 'charter' | 'crm_invoicing') {
  await new OrganizationModuleService().grantModule(user.organizationId!, module, {
    source: 'subscription',
  })
}

function service() {
  return app.container.make(AssistantActionsService)
}

function taskProposal(boatId: number, overrides: Partial<AssistantProposedAction> = {}) {
  return {
    kind: 'create_task',
    boatId,
    subject: 'engine',
    title: 'Vidange',
    notes: null,
    boatEngineId: null,
    dueAt: '2027-04-01',
    dueEngineHours: null,
    recurrenceIntervalMonths: null,
    recurrenceIntervalEngineHours: null,
    ...overrides,
  } as AssistantProposedAction
}

function bouncerFor(user: User) {
  return new Bouncer(() => user, abilities, policies) as unknown as Parameters<
    AssistantActionsService['authorizeConfirm']
  >[0]
}

test.group('AssistantActionsService — kinds proposables', () => {
  test('rôle et plan : admin Pro sans module, puis avec Location et CRM', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const actions = await service()

    assert.sameMembers(await actions.allowedKindsFor(admin), ALWAYS_KINDS)

    await grant(admin, 'charter')
    await grant(admin, 'crm_invoicing')
    const refreshed = await User.findOrFail(admin.id)
    assert.sameMembers(await actions.allowedKindsFor(refreshed), [
      ...ALWAYS_KINDS,
      'create_reservation',
      'create_client',
    ])
  })

  test('un mécanicien ne propose que des tâches, un propriétaire rien', async ({ assert }) => {
    const admin = await createAdminUser('enterprise')
    const mechanic = await createMechanicUser(admin.organizationId!)
    const owner = await createBoatOwnerUser(admin.organizationId!)
    const actions = await service()

    assert.deepEqual(await actions.allowedKindsFor(mechanic), ['create_task'])
    assert.deepEqual(await actions.allowedKindsFor(owner), [])
  })
})

test.group('AssistantActionsService — validation des propositions', () => {
  test('un kind non proposé à l’utilisateur est une réponse invalide', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const { roster } = await fleet(admin)
    const actions = await service()

    await assert.rejects(
      () =>
        actions.validateProposal(
          admin,
          {
            kind: 'create_client',
            firstName: 'Ada',
            lastName: 'Lovelace',
            email: null,
            phone: null,
            notes: null,
          },
          roster,
          CONTEXT
        ),
      AiInvalidResponseError
    )
  })

  test('ids hors roster : bateau d’une autre organisation, moteur d’un autre bateau', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat, roster } = await fleet(admin)
    const stranger = await createAdminUser('pro')
    const { boat: foreignBoat, engine: foreignEngine } = await fleet(stranger)
    const actions = await service()

    await assert.rejects(
      () => actions.validateProposal(admin, taskProposal(foreignBoat.id), roster, CONTEXT),
      AiInvalidResponseError
    )
    for (const proposal of [
      taskProposal(boat.id, { boatEngineId: foreignEngine.id }),
      {
        kind: 'add_engine_hours',
        boatId: boat.id,
        engineId: foreignEngine.id,
        incrementBy: 3,
      } as const,
      {
        kind: 'set_part_stock',
        boatId: boat.id,
        engineId: foreignEngine.id,
        partId: 1,
        newStock: 4,
      } as const,
    ] as AssistantProposedAction[]) {
      await assert.rejects(
        () => actions.validateProposal(admin, proposal, roster, CONTEXT),
        AiInvalidResponseError
      )
    }
  })

  test('une pièce d’un autre moteur, un client d’une autre organisation : refusés', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    await grant(admin, 'charter')
    const { boat, engine, roster } = await fleet(admin)
    const stranger = await createAdminUser('pro')
    const { engine: foreignEngine } = await fleet(stranger)
    const foreignPart = await BoatEnginePartFactory.merge({
      boatEngineId: foreignEngine.id,
    }).create()
    const foreignClient = await ClientFactory.merge({
      organizationId: stranger.organizationId!,
    }).create()
    const actions = await service()

    await assert.rejects(
      () =>
        actions.validateProposal(
          admin,
          {
            kind: 'set_part_stock',
            boatId: boat.id,
            engineId: engine.id,
            partId: foreignPart.id,
            newStock: 2,
          },
          roster,
          CONTEXT
        ),
      AiInvalidResponseError
    )
    await assert.rejects(
      () =>
        actions.validateProposal(
          admin,
          {
            kind: 'create_reservation',
            boatId: boat.id,
            startsAt: '2027-05-01T09:00',
            endsAt: '2027-05-03T18:00',
            clientId: foreignClient.id,
            clientName: 'Intrus',
            clientEmail: null,
            clientPhone: null,
            reservationType: null,
            notes: null,
          },
          roster,
          CONTEXT
        ),
      AiInvalidResponseError
    )
  })

  test('échéance moteur : sujet `engine`, moteur désigné, au-delà du compteur', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat, engine, roster } = await fleet(admin)
    const actions = await service()

    for (const overrides of [
      { subject: 'hull', boatEngineId: engine.id, dueEngineHours: 200 },
      { boatEngineId: null, dueEngineHours: 200 },
      { boatEngineId: engine.id, dueEngineHours: 120 },
    ] as Array<Partial<AssistantProposedAction>>) {
      await assert.rejects(
        () => actions.validateProposal(admin, taskProposal(boat.id, overrides), roster, CONTEXT),
        AiInvalidResponseError
      )
    }

    const pending = await actions.validateProposal(
      admin,
      taskProposal(boat.id, { boatEngineId: engine.id, dueEngineHours: 200 }),
      roster,
      CONTEXT
    )
    assert.containSubset(pending, {
      kind: 'create_task',
      boatName: 'Mistral II',
      engineLabel: 'Yamaha 4AS',
      dueEngineHours: 200,
    })
  })

  test('dénormalisation : compteur actuel, ancien stock, sortie ouverte, fuseau', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat, engine, roster } = await fleet(admin)
    const part = await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Filtre à huile',
      stock: 3,
    }).create()
    const actions = await service()

    const hours = await actions.validateProposal(
      admin,
      { kind: 'add_engine_hours', boatId: boat.id, engineId: engine.id, incrementBy: 4 },
      roster,
      CONTEXT
    )
    assert.containSubset(hours, { currentHours: 120, engineLabel: 'Yamaha 4AS' })

    const stock = await actions.validateProposal(
      admin,
      {
        kind: 'set_part_stock',
        boatId: boat.id,
        engineId: engine.id,
        partId: part.id,
        newStock: 1,
      },
      roster,
      CONTEXT
    )
    assert.containSubset(stock, { designation: 'Filtre à huile', oldStock: 3, newStock: 1 })

    const closeTrip = {
      kind: 'close_trip',
      boatId: boat.id,
      arrivedAt: '2027-04-01T18:00',
      arrivalPortName: 'Lorient',
      distanceNm: 12,
      engineHoursEnd: null,
      boatEngineId: null,
      fuelConsumedLiters: null,
      notes: null,
    } as const
    await assert.rejects(
      () => actions.validateProposal(admin, closeTrip, roster, CONTEXT),
      AssistantActionNotExecutableError
    )
    const trip = await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
    }).create()
    const pending = await actions.validateProposal(admin, closeTrip, roster, CONTEXT)
    assert.containSubset(pending, { logId: trip.id, tzOffsetMinutes: 120 })
  })
})

test.group('AssistantActionsService — confirmation', () => {
  test('le bateau est rechargé dans l’organisation de l’utilisateur', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const { boat } = await fleet(admin)
    const stranger = await createAdminUser('pro')
    const actions = await service()
    const pending = { ...taskProposal(boat.id), boatName: boat.name, engineLabel: null }

    const resolved = await actions.resolveBoat(admin, pending as AssistantPendingAction)
    assert.equal(resolved?.id, boat.id)
    await assert.rejects(
      () => actions.resolveBoat(stranger, pending as AssistantPendingAction),
      BoatNotFoundError
    )
    assert.isNull(
      await actions.resolveBoat(admin, {
        kind: 'create_client',
        firstName: 'A',
        lastName: 'B',
        email: null,
        phone: null,
        notes: null,
      })
    )
  })

  test('le Bouncer s’applique au kind : un mécanicien ne déclare pas de plein', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat } = await fleet(admin)
    const mechanic = await createMechanicUser(admin.organizationId!)
    const actions = await service()
    const fuel = {
      kind: 'log_fuel',
      boatId: boat.id,
      boatName: boat.name,
      engineLabel: null,
      fueledAt: '2027-04-01',
      quantityLiters: 40,
      pricePerLiter: null,
      totalCost: null,
      boatEngineId: null,
      fuelType: null,
      supplier: null,
      notes: null,
    } as AssistantPendingAction

    await actions.authorizeConfirm(bouncerFor(admin), fuel, boat)
    await assert.rejects(() => actions.authorizeConfirm(bouncerFor(mechanic), fuel, boat))
  })
})

test.group('AssistantActionsService — exécution', () => {
  async function run(user: User, boat: Boat | null, pending: AssistantPendingAction) {
    const actions = await service()
    // Comme la confirmation réelle : le bateau est rechargé (moteurs préchargés)
    // dans l'organisation de l'utilisateur, jamais pris tel quel.
    const resolved = boat === null ? null : await actions.resolveBoat(user, pending)
    return actions.execute(user, resolved, pending)
  }

  test('create_task crée la tâche et rend la carte historique', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const { boat } = await fleet(admin)

    const outcome = await run(admin, boat, {
      ...taskProposal(boat.id),
      boatName: boat.name,
      engineLabel: null,
    } as AssistantPendingAction)

    const task = await BoatMaintenanceTask.findOrFail(outcome.entityId)
    assert.equal(task.boatId, boat.id)
    assert.equal(task.title, 'Vidange')
    assert.equal(outcome.auditAction, 'maintenance_task.create')
    assert.equal(outcome.card.kind, 'task_created')
  })

  test('add_engine_hours, log_fuel, report_incident, start_trip puis close_trip', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat, engine } = await fleet(admin)
    const common = { boatId: boat.id, boatName: boat.name }

    await run(admin, boat, {
      kind: 'add_engine_hours',
      ...common,
      engineId: engine.id,
      engineLabel: 'Yamaha 4AS',
      incrementBy: 4,
      currentHours: 120,
    })
    await engine.refresh()
    assert.equal(engine.hours, 124)

    const fuel = await run(admin, boat, {
      kind: 'log_fuel',
      ...common,
      engineLabel: null,
      fueledAt: '2027-04-01',
      quantityLiters: 40,
      pricePerLiter: null,
      totalCost: null,
      boatEngineId: null,
      fuelType: null,
      supplier: null,
      notes: null,
    })
    const fuelLog = await BoatFuelLog.findOrFail(fuel.entityId)
    assert.equal(fuelLog.boatId, boat.id)

    const incident = await run(admin, boat, {
      kind: 'report_incident',
      ...common,
      engineLabel: null,
      tzOffsetMinutes: 120,
      occurredAt: '2027-04-01T10:00',
      incidentType: 'other',
      location: 'Glénan',
      description: 'Bout dans l’hélice',
      boatEngineId: null,
    } as AssistantPendingAction)
    const reported = await BoatIncident.findOrFail(incident.entityId)
    assert.equal(reported.boatId, boat.id)

    const started = await run(admin, boat, {
      kind: 'start_trip',
      ...common,
      tzOffsetMinutes: 120,
      departedAt: '2027-04-01T08:00',
      departurePortName: 'Concarneau',
      engineHoursStart: null,
      crewCount: 2,
      notes: null,
    })
    const closed = await run(admin, boat, {
      kind: 'close_trip',
      ...common,
      logId: started.entityId!,
      departedAt: '',
      engineLabel: null,
      tzOffsetMinutes: 120,
      arrivedAt: '2027-04-01T18:00',
      arrivalPortName: 'Lorient',
      distanceNm: 12,
      engineHoursEnd: null,
      boatEngineId: null,
      fuelConsumedLiters: null,
      notes: null,
    })
    const log = await NavigationLog.findOrFail(closed.entityId)
    assert.equal(log.id, started.entityId)
    assert.equal(log.status, 'completed')
  })

  test('close_trip refuse de clôturer une autre sortie que celle de la proposition', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat } = await fleet(admin)
    const current = await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
    }).create()

    await assert.rejects(
      () =>
        run(admin, boat, {
          kind: 'close_trip',
          boatId: boat.id,
          boatName: boat.name,
          logId: current.id + 1000,
          departedAt: '',
          engineLabel: null,
          tzOffsetMinutes: null,
          arrivedAt: '2027-04-01T18:00',
          arrivalPortName: null,
          distanceNm: null,
          engineHoursEnd: null,
          boatEngineId: null,
          fuelConsumedLiters: null,
          notes: null,
        }),
      AssistantActionEntityGoneError
    )
    await current.refresh()
    assert.equal(current.status, 'in_progress')
  })

  test('set_part_stock ne change que le stock ; pièce disparue : refus', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const { boat, engine } = await fleet(admin)
    const part = await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Filtre à huile',
      reference: 'REF-42',
      stock: 3,
      minStockAlert: 2,
      supplier: 'Accastillage Diffusion',
      wearState: 'worn',
    }).create()
    const pending = {
      kind: 'set_part_stock',
      boatId: boat.id,
      boatName: boat.name,
      engineId: engine.id,
      engineLabel: 'Yamaha 4AS',
      partId: part.id,
      designation: 'Filtre à huile',
      reference: 'REF-42',
      oldStock: 3,
      newStock: 7,
    } as const

    await run(admin, boat, pending)
    await part.refresh()
    assert.equal(part.stock, 7)
    assert.equal(part.reference, 'REF-42')
    assert.equal(part.minStockAlert, 2)
    assert.equal(part.supplier, 'Accastillage Diffusion')
    assert.equal(part.wearState, 'worn')

    await part.delete()
    await assert.rejects(() => run(admin, boat, pending), AssistantActionEntityGoneError)
  })

  test('le plan est revérifié : module retiré entre proposition et clic, rien n’est écrit', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const before = await Client.query().where('organizationId', admin.organizationId!)

    await assert.rejects(
      () =>
        run(admin, null, {
          kind: 'create_client',
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: null,
          phone: null,
          notes: null,
        }),
      AssistantActionNotAllowedError
    )
    assert.lengthOf(
      await Client.query().where('organizationId', admin.organizationId!),
      before.length
    )
  })

  test('avec les modules : create_client et create_reservation écrivent dans l’organisation', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    await grant(admin, 'charter')
    await grant(admin, 'crm_invoicing')
    const { boat } = await fleet(admin)

    const client = await run(admin, null, {
      kind: 'create_client',
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: null,
      notes: null,
    })
    const createdClient = await Client.findOrFail(client.entityId)
    assert.equal(createdClient.organizationId, admin.organizationId)

    const reservation = await run(admin, boat, {
      kind: 'create_reservation',
      boatId: boat.id,
      boatName: boat.name,
      tzOffsetMinutes: 120,
      startsAt: '2027-05-01T09:00',
      endsAt: '2027-05-03T18:00',
      clientId: client.entityId,
      clientName: 'Ada Lovelace',
      clientEmail: null,
      clientPhone: null,
      reservationType: null,
      notes: null,
    } as AssistantPendingAction)
    const created = await BoatReservation.findOrFail(reservation.entityId)
    assert.equal(created.boatId, boat.id)
    assert.equal(created.organizationId, admin.organizationId)
    assert.isNull(created.totalPrice, 'le prix ne vient jamais de l’IA')
  })

  test('un moteur hors bateau à l’exécution est refusé par le service métier', async ({
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    const { boat } = await fleet(admin)
    const stranger = await createAdminUser('pro')
    const { engine: foreignEngine } = await fleet(stranger)

    await assert.rejects(() =>
      run(admin, boat, {
        kind: 'add_engine_hours',
        boatId: boat.id,
        boatName: boat.name,
        engineId: foreignEngine.id,
        engineLabel: 'Intrus',
        incrementBy: 50,
        currentHours: 120,
      })
    )
    await foreignEngine.refresh()
    assert.equal(foreignEngine.hours, 120)
  })

  test('aucune écriture de pièce si la proposition visait un autre moteur', async ({ assert }) => {
    const admin = await createAdminUser('pro')
    const { boat, engine } = await fleet(admin)
    const otherEngine = await BoatEngineFactory.merge({ boatId: boat.id, hours: 10 }).create()
    const part = await BoatEnginePartFactory.merge({
      boatEngineId: otherEngine.id,
      stock: 5,
    }).create()

    await assert.rejects(
      () =>
        run(admin, boat, {
          kind: 'set_part_stock',
          boatId: boat.id,
          boatName: boat.name,
          engineId: engine.id,
          engineLabel: 'Yamaha 4AS',
          partId: part.id,
          designation: part.designation,
          reference: part.reference,
          oldStock: 5,
          newStock: 0,
        }),
      AssistantActionEntityGoneError
    )
    await part.refresh()
    assert.equal(part.stock, 5)
  })
})
