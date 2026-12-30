import { test } from '@japa/runner'
import {
  boatContextHash,
  dueDateTier,
  dueHoursTier,
  engineContextHash,
  fleetContextHash,
  type FingerprintContext,
} from '#ai/prompts/context_fingerprint'
import { OPEN_TASKS_PROMPT_LIMIT } from '#ai/prompts/deadlines'
import type {
  BoatSuggestionsInput,
  EngineSuggestionsInput,
  FleetAnalysisInput,
} from '#shared/types/ai'

/**
 * Empreintes des analyses IA (#1346) : ce qui doit déclencher une nouvelle
 * analyse, et ce qui ne le doit pas.
 */

const TODAY = '2026-06-01'

function on(today: string, over: Partial<FingerprintContext> = {}): FingerprintContext {
  return { today, systemContent: 'consignes', model: null, ...over }
}

type BoatTask = BoatSuggestionsInput['maintenanceTasks'][number]

function boatTask(over: Partial<BoatTask> = {}): BoatTask {
  return {
    title: 'Vidange',
    subject: 'engine',
    dueAt: null,
    status: 'open',
    dueEngineHours: null,
    engineHours: null,
    ...over,
  }
}

function boatInput(mutate: (input: BoatSuggestionsInput) => void = () => {}): BoatSuggestionsInput {
  const input: BoatSuggestionsInput = {
    boat: {
      id: 1,
      name: 'Vaurien',
      type: 'sailboat',
      propulsionType: 'sail',
      yearBuilt: 2010,
      manufacturer: 'Jeanneau',
      model: 'Sun Odyssey',
      homePort: 'La Rochelle',
      navigationCategory: 'A',
      engines: [
        {
          kind: 'outboard',
          fuel: 'essence',
          strokeType: '4_stroke',
          family: 'outboard_4t',
          hours: 480,
          installHours: 0,
          brand: 'Yamaha',
          model: 'F50',
          partsToReplace: [],
          lowStockParts: [],
        },
      ],
      sails: [{ sailType: 'genoa', manufacturedAt: '2015-01-01', status: 'good' }],
      rig: { rigType: 'sloop', status: 'good' },
      safetyEquipment: [
        {
          equipmentType: 'flares',
          expiryDate: null,
          effectiveExpiryDate: '2026-12-01',
          status: 'good',
        },
      ],
      genericEquipment: [],
    },
    maintenanceTasks: [boatTask({ dueAt: '2026-09-01' })],
    maintenanceEvents: [{ title: 'Carénage', subject: 'hull', performedAt: '2026-03-01' }],
  }
  mutate(input)
  return input
}

function engineInput(
  mutate: (input: EngineSuggestionsInput) => void = () => {}
): EngineSuggestionsInput {
  const input: EngineSuggestionsInput = {
    engine: {
      kind: 'outboard',
      fuel: 'essence',
      strokeType: '4_stroke',
      family: 'outboard_4t',
      brand: 'Yamaha',
      model: 'F50',
      powerHp: 50,
      hours: 480,
      installHours: 0,
      manufacturedAt: '2015-01-01',
      status: 'good',
    },
    parts: [
      {
        designation: 'Turbine',
        reference: null,
        wearState: 'good',
        stock: 3,
        minStockAlert: null,
        purchasedAt: null,
      },
    ],
    maintenanceTasks: [
      { title: 'Vidange', subject: 'engine', status: 'open', dueAt: null, dueEngineHours: 600 },
    ],
    maintenanceEvents: [],
    catalogOperations: [{ label: 'Vidange', intervalMonths: 12, intervalEngineHours: 100 }],
  }
  mutate(input)
  return input
}

test.group('Empreinte IA — paliers', () => {
  test('échéance datée : lointaine, bientôt, imminente, dépassée', ({ assert }) => {
    assert.equal(dueDateTier('2026-07-02', TODAY), 'later')
    assert.equal(dueDateTier('2026-07-01', TODAY), 'soon')
    assert.equal(dueDateTier('2026-06-16', TODAY), 'soon')
    assert.equal(dueDateTier('2026-06-15', TODAY), 'imminent')
    assert.equal(dueDateTier(TODAY, TODAY), 'imminent')
    assert.equal(dueDateTier('2026-05-31', TODAY), 'overdue')
    assert.isNull(dueDateTier(null, TODAY))
    assert.isNull(dueDateTier('illisible', TODAY))
  })

  test('échéance en heures moteur', ({ assert }) => {
    assert.equal(dueHoursTier(500, 449), 'later')
    assert.equal(dueHoursTier(500, 450), 'soon')
    assert.equal(dueHoursTier(500, 490), 'imminent')
    assert.equal(dueHoursTier(500, 500), 'overdue')
    assert.isNull(dueHoursTier(500, null))
    assert.isNull(dueHoursTier(null, 500))
  })
})

test.group('Empreinte IA — bateau', () => {
  test('stable d’un jour à l’autre, change quand une échéance franchit un palier', ({ assert }) => {
    const input = boatInput()
    const base = boatContextHash(input, on(TODAY))

    // Tâche au 2026-09-01 : lointaine jusqu'au 1er août inclus.
    assert.equal(boatContextHash(input, on('2026-06-02')), base)
    assert.equal(boatContextHash(input, on('2026-08-01')), base)
    const hashes = ['2026-08-02', '2026-08-25', '2026-09-02'].map((day) =>
      boatContextHash(input, on(day))
    )
    assert.equal(new Set([base, ...hashes]).size, 4)
  })

  test('une péremption de sécurité qui approche change l’empreinte', ({ assert }) => {
    const input = boatInput((i) => (i.maintenanceTasks = []))
    assert.notEqual(
      boatContextHash(input, on('2026-11-15')),
      boatContextHash(input, on('2026-10-15'))
    )
  })

  test('heures moteur : même tranche, même empreinte ; tranche suivante, nouvelle', ({
    assert,
  }) => {
    const at = (hours: number) =>
      boatContextHash(
        boatInput((i) => (i.boat.engines[0].hours = hours)),
        on(TODAY)
      )
    assert.equal(at(475), at(499.9))
    assert.notEqual(at(499.9), at(500))
  })

  test('les champs absents du prompt sont ignorés', ({ assert }) => {
    const base = boatContextHash(boatInput(), on(TODAY))
    const ignored: Array<(input: BoatSuggestionsInput) => void> = [
      (i) => (i.boat.id = 99),
      (i) => (i.boat.engines[0].installHours = 120),
      (i) => (i.boat.sails[0].manufacturedAt = '2020-01-01'),
      (i) => (i.boat.safetyEquipment[0].expiryDate = '2026-01-01'),
      (i) => (i.maintenanceTasks[0].subject = 'hull'),
      (i) => (i.maintenanceEvents[0].subject = 'engine'),
      (i) => i.maintenanceTasks.push(boatTask({ title: 'Faite', status: 'done' })),
    ]
    for (const mutate of ignored) {
      assert.equal(boatContextHash(boatInput(mutate), on(TODAY)), base, mutate.toString())
    }
  })

  test('les champs du prompt comptent', ({ assert }) => {
    const base = boatContextHash(boatInput(), on(TODAY))
    const relevant: Array<(input: BoatSuggestionsInput) => void> = [
      (i) => (i.boat.name = 'Autre'),
      (i) => (i.boat.engines[0].partsToReplace = ['Turbine']),
      (i) => (i.boat.engines[0].lowStockParts = ['Bougie']),
      (i) => (i.boat.sails[0].status = 'worn'),
      (i) => (i.boat.rig = null),
      (i) => (i.boat.safetyEquipment[0].effectiveExpiryDate = '2026-12-02'),
      (i) => (i.maintenanceTasks[0].title = 'Autre tâche'),
      (i) => (i.maintenanceTasks[0].dueAt = '2026-09-02'),
      (i) => (i.maintenanceTasks[0].status = 'done'),
      (i) => (i.maintenanceEvents[0].performedAt = '2026-03-02'),
    ]
    for (const mutate of relevant) {
      assert.notEqual(boatContextHash(boatInput(mutate), on(TODAY)), base, mutate.toString())
    }
  })

  test('au-delà des tâches détaillées, seul leur nombre compte', ({ assert }) => {
    const many = (lastTitle: string, extra = 0) =>
      boatInput((i) => {
        i.maintenanceTasks = Array.from({ length: OPEN_TASKS_PROMPT_LIMIT + 1 + extra }, () =>
          boatTask()
        )
        i.maintenanceTasks.at(-1)!.title = lastTitle
      })
    assert.equal(boatContextHash(many('A'), on(TODAY)), boatContextHash(many('B'), on(TODAY)))
    assert.notEqual(boatContextHash(many('A'), on(TODAY)), boatContextHash(many('A', 1), on(TODAY)))
  })

  test('une tâche dépassée hors des premières de la liste compte : elle est détaillée', ({
    assert,
  }) => {
    const input = (dueEngineHours: number) =>
      boatInput((i) => {
        i.maintenanceTasks = [
          ...Array.from({ length: OPEN_TASKS_PROMPT_LIMIT }, () =>
            boatTask({ dueAt: '2027-06-01' })
          ),
          boatTask({ title: 'Courroie', dueEngineHours, engineHours: 480 }),
        ]
      })
    assert.notEqual(boatContextHash(input(470), on(TODAY)), boatContextHash(input(460), on(TODAY)))
  })

  test("l'ordre des heures restantes ne change rien dans une même tranche", ({ assert }) => {
    const at = (engineHours: number) =>
      boatContextHash(
        boatInput((i) => {
          i.maintenanceTasks = [
            boatTask({ title: 'A', dueEngineHours: 700, engineHours }),
            boatTask({ title: 'B', dueEngineHours: 650, engineHours: 480 }),
          ]
        }),
        on(TODAY)
      )
    // Reste 220 h puis 160 h pour A, face à 170 h pour B : l'ordre du prompt s'inverse.
    assert.equal(at(480), at(540))
  })

  test('consignes et modèle Mistral comptent, pas le modèle BYOK du copilote', ({ assert }) => {
    const input = boatInput()
    const base = boatContextHash(input, on(TODAY))
    assert.notEqual(boatContextHash(input, on(TODAY, { systemContent: 'autres' })), base)
    assert.notEqual(boatContextHash(input, on(TODAY, { model: 'mistral-large-latest' })), base)
    assert.equal(boatContextHash(input, on(TODAY, { model: 'gpt-5' })), base)
  })
})

test.group('Empreinte IA — moteur et flotte', () => {
  test('moteur : tranche d’heures, palier d’échéance, stock sans seuil ignoré', ({ assert }) => {
    const at = (mutate: (input: EngineSuggestionsInput) => void) =>
      engineContextHash(engineInput(mutate), on(TODAY))
    const base = at(() => {})

    assert.equal(
      at((i) => (i.engine.hours = 499)),
      base
    )
    assert.notEqual(
      at((i) => (i.engine.hours = 500)),
      base
    )
    // Sans seuil d'alerte, le stock n'est pas écrit dans le prompt.
    assert.equal(
      at((i) => (i.parts[0].stock = 1)),
      base
    )
    assert.notEqual(
      at((i) => (i.parts[0].minStockAlert = 1)),
      base
    )
    assert.notEqual(
      at((i) => (i.catalogOperations[0].intervalEngineHours = 50)),
      base
    )
  })

  test('échéance en heures franchie à l’intérieur d’une même tranche de compteur', ({ assert }) => {
    const engineAt = (hours: number, dueEngineHours: number | null) =>
      engineContextHash(
        engineInput((i) => {
          i.engine.hours = hours
          i.maintenanceTasks[0].dueEngineHours = dueEngineHours
        }),
        on(TODAY)
      )
    const boatAt = (hours: number, dueEngineHours: number | null) =>
      boatContextHash(
        boatInput((i) => {
          i.boat.engines[0].hours = hours
          i.maintenanceTasks = [boatTask({ dueEngineHours, engineHours: hours })]
        }),
        on(TODAY)
      )

    // Échéance à 610h : bientôt à 560h, imminente à 600h, dépassée à 610h.
    // 559/560 et 609/610 sont dans la même tranche de 25h.
    for (const hashAt of [engineAt, boatAt]) {
      assert.notEqual(hashAt(559, 610), hashAt(560, 610))
      assert.notEqual(hashAt(609, 610), hashAt(610, 610))
      // Témoin : sans échéance en heures, ces mêmes compteurs ne changent rien.
      assert.equal(hashAt(559, null), hashAt(560, null))
      assert.equal(hashAt(609, null), hashAt(610, null))
    }
  })

  test('flotte : heures d’une tâche urgente par palier, retards et échéances comptés', ({
    assert,
  }) => {
    const fleet = (current: number, overdueTasks = 0): FleetAnalysisInput => ({
      boats: [
        {
          name: 'Vaurien',
          propulsionType: 'sail',
          enginesCount: 1,
          sailsCount: 1,
          hasRig: true,
          openTasks: 1,
          overdueTasks,
          lowStockParts: [],
          safety: { blockingCount: 0, warningCount: 1, nextDueDate: '2026-06-20' },
        },
      ],
      urgentMaintenance: [
        {
          boatName: 'Vaurien',
          title: 'Vidange',
          kind: 'hours',
          dueAt: null,
          dueEngineHours: 500,
          currentEngineHours: current,
        },
      ],
      stats: { boats: 1, engines: 1, sails: 1, rigs: 1, urgentMaintenance: 1 },
      safetyCompliance: { checked: 1, compliant: 0, withIssues: 1, withoutZone: 0 },
    })
    const base = fleetContextHash(fleet(492), on(TODAY))

    assert.equal(fleetContextHash(fleet(495), on('2026-06-02')), base)
    assert.notEqual(fleetContextHash(fleet(500), on(TODAY)), base)
    assert.notEqual(fleetContextHash(fleet(492, 1), on(TODAY)), base)
    assert.notEqual(fleetContextHash(fleet(492), on('2026-06-15')), base)
  })
})
