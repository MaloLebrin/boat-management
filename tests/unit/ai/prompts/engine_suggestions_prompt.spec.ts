import { test } from '@japa/runner'
import { OPEN_TASKS_PROMPT_LIMIT } from '#ai/prompts/deadlines'
import { buildEngineSuggestionsUserMessage } from '#ai/prompts/engine_suggestions_prompt'
import type { EngineSuggestionsInput } from '#shared/types/ai'

/** Date du jour passée au builder : un paramètre, jamais un champ de l'input (#1345). */
const TODAY = '2026-09-01'

const EMPTY_INPUT: EngineSuggestionsInput = {
  engine: {
    kind: 'outboard',
    fuel: null,
    strokeType: null,
    family: null,
    brand: null,
    model: null,
    powerHp: null,
    hours: null,
    installHours: null,
    manufacturedAt: null,
    status: 'active',
  },
  parts: [],
  maintenanceTasks: [],
  maintenanceEvents: [],
  catalogOperations: [],
}

const FULL_INPUT: EngineSuggestionsInput = {
  engine: {
    kind: 'outboard',
    fuel: 'essence',
    strokeType: '4_stroke',
    family: 'outboard_petrol',
    brand: 'Yamaha',
    model: 'F100',
    powerHp: 100,
    hours: 480,
    installHours: 30,
    manufacturedAt: '2019-03-01',
    status: 'active',
  },
  parts: [
    {
      designation: 'Turbine',
      reference: 'YAM-123',
      wearState: 'to_replace',
      stock: 0,
      minStockAlert: 1,
      purchasedAt: '2023-04-15',
    },
  ],
  maintenanceTasks: [
    {
      title: 'Vidange',
      subject: 'engine',
      status: 'open',
      dueAt: '2026-10-01',
      dueEngineHours: 500,
    },
    { title: 'Tâche faite', subject: 'engine', status: 'done', dueAt: null, dueEngineHours: null },
  ],
  maintenanceEvents: [
    { title: 'Changement bougies', subject: 'engine', performedAt: '2026-05-12' },
  ],
  catalogOperations: [{ label: 'Oil change', intervalMonths: 12, intervalEngineHours: 100 }],
}

test.group('engine_suggestions_prompt — user message', () => {
  test('the English message carries engine identity, hours and every section', ({ assert }) => {
    const message = buildEngineSuggestionsUserMessage(FULL_INPUT, 'en', TODAY)

    assert.include(message, 'Analyze this boat engine')
    assert.include(message, 'outboard Yamaha F100')
    assert.include(message, '100hp')
    assert.include(message, '480h (450h since installation)')
    assert.include(message, 'Turbine (YAM-123)')
    assert.include(message, 'wear: to_replace')
    assert.include(message, 'stock 0 (threshold 1)')
    assert.include(message, 'purchased on 2023-04-15')
    assert.include(message, 'Vidange — due 2026-10-01 (in 30 d), at 500h (20h left)')
    assert.include(message, '2026-05-12 (112 d ago): Changement bougies')
    assert.include(message, "Today's date: 2026-09-01")
    assert.include(message, 'Oil change: every 12 months / every 100h')
    assert.notInclude(message, 'usure')
    assert.notInclude(message, 'Analyse ce moteur')
  })

  test('the French message localizes every label', ({ assert }) => {
    const message = buildEngineSuggestionsUserMessage(FULL_INPUT, 'fr', TODAY)

    assert.include(message, 'Analyse ce moteur de bateau')
    assert.include(message, '100ch')
    assert.include(message, "480h (450h depuis l'installation)")
    assert.include(message, 'usure : to_replace')
    assert.include(message, 'stock 0 (seuil 1)')
    assert.include(message, 'achetée le 2023-04-15')
    assert.include(message, 'Vidange — échéance 2026-10-01 (dans 30 j), à 500h (reste 20h)')
    assert.include(message, '2026-05-12 (il y a 112 j) : Changement bougies')
    assert.include(message, 'Date du jour : 2026-09-01')
    assert.include(message, 'Oil change : tous les 12 mois / toutes les 100h')
  })

  test('engine line includes stroke suffix when cycle is known', ({ assert }) => {
    // FULL_INPUT : strokeType '4_stroke' saisi → suffixe « 4T »
    const en = buildEngineSuggestionsUserMessage(FULL_INPUT, 'en', TODAY)
    const fr = buildEngineSuggestionsUserMessage(FULL_INPUT, 'fr', TODAY)
    assert.include(en, 'outboard Yamaha F100 4T')
    assert.include(fr, 'outboard Yamaha F100 4T')

    // Moteur diesel in-bord : cycle déduit de la famille sans strokeType.
    const dieselInput: EngineSuggestionsInput = {
      ...EMPTY_INPUT,
      engine: {
        ...EMPTY_INPUT.engine,
        kind: 'inboard',
        fuel: 'diesel',
        strokeType: null,
        family: 'inboard_diesel_shaft',
        brand: 'Volvo',
        model: 'D2-40',
      },
    }
    assert.include(
      buildEngineSuggestionsUserMessage(dieselInput, 'en', TODAY),
      'inboard Volvo D2-40 4T'
    )

    // Hors-bord essence sans indice : pas de suffixe.
    const noStrokeInput: EngineSuggestionsInput = {
      ...EMPTY_INPUT,
      engine: {
        ...EMPTY_INPUT.engine,
        kind: 'outboard',
        fuel: 'essence',
        strokeType: null,
        family: null,
        brand: 'Honda',
        model: 'BF5',
      },
    }
    const noStrokeMsg = buildEngineSuggestionsUserMessage(noStrokeInput, 'en', TODAY)
    assert.notInclude(noStrokeMsg, '2T')
    assert.notInclude(noStrokeMsg, '4T')
  })

  test('the engine date is an installation date, not a manufacturing one (#1251)', ({ assert }) => {
    const en = buildEngineSuggestionsUserMessage(FULL_INPUT, 'en', TODAY)
    assert.include(en, '100hp, installed on 2019-03-01')
    assert.notInclude(en, 'manufactured')

    const fr = buildEngineSuggestionsUserMessage(FULL_INPUT, 'fr', TODAY)
    assert.include(fr, '100ch, installé le 2019-03-01')
    assert.notInclude(fr, 'fabriqué')
  })

  test('closed tasks are excluded from the open-tasks section', ({ assert }) => {
    const message = buildEngineSuggestionsUserMessage(FULL_INPUT, 'en', TODAY)

    assert.notInclude(message, 'Tâche faite')
  })

  test('empty lists are localized', ({ assert }) => {
    const en = buildEngineSuggestionsUserMessage(EMPTY_INPUT, 'en', TODAY)
    assert.include(en, 'Parts:\nNone')
    assert.include(en, 'Open maintenance tasks (already planned):\nNone')
    assert.include(en, 'unknown hours')
    assert.notInclude(en, 'Aucune')

    const fr = buildEngineSuggestionsUserMessage(EMPTY_INPUT, 'fr', TODAY)
    assert.include(fr, 'Pièces :\nAucune')
    assert.include(fr, 'heures inconnues')
  })

  test('une échéance dépassée est annoncée comme telle, en jours et en heures (#1345)', ({
    assert,
  }) => {
    const input: EngineSuggestionsInput = {
      ...FULL_INPUT,
      engine: { ...FULL_INPUT.engine, hours: 512.5 },
    }

    const fr = buildEngineSuggestionsUserMessage(input, 'fr', '2026-10-11')
    assert.include(
      fr,
      'Vidange — échéance 2026-10-01 (en retard de 10 j), à 500h (dépassé de 12.5h)'
    )

    const en = buildEngineSuggestionsUserMessage(input, 'en', '2026-10-11')
    assert.include(en, 'Vidange — due 2026-10-01 (10 d overdue), at 500h (12.5h overdue)')
  })

  test("sans compteur moteur, aucune marge en heures n'est inventée (#1345)", ({ assert }) => {
    const input: EngineSuggestionsInput = {
      ...FULL_INPUT,
      engine: { ...FULL_INPUT.engine, hours: null },
    }

    assert.include(
      buildEngineSuggestionsUserMessage(input, 'fr', TODAY),
      'Vidange — échéance 2026-10-01 (dans 30 j), à 500h\n'
    )
  })
})

test.group('engine_suggestions_prompt — plafond des tâches ouvertes (#1345)', () => {
  test('les plus urgentes sont détaillées, le reste est décompté', ({ assert }) => {
    const input: EngineSuggestionsInput = {
      ...FULL_INPUT,
      maintenanceTasks: [
        ...Array.from({ length: OPEN_TASKS_PROMPT_LIMIT + 1 }, (_, index) => ({
          title: `Libre ${index + 1}`,
          subject: 'engine',
          status: 'open',
          dueAt: null,
          dueEngineHours: null,
        })),
        {
          title: 'Turbine',
          subject: 'engine',
          status: 'open',
          dueAt: null,
          dueEngineHours: 470,
        },
      ],
    }

    const fr = buildEngineSuggestionsUserMessage(input, 'fr', TODAY)
    assert.include(fr, '- Turbine — à 470h (dépassé de 10h)\n- Libre 1\n')
    assert.notInclude(fr, `- Libre ${OPEN_TASKS_PROMPT_LIMIT}\n`)
    assert.include(fr, '… et 2 autre(s) tâche(s) ouverte(s)')
    assert.include(
      buildEngineSuggestionsUserMessage(input, 'en', TODAY),
      '… and 2 more open task(s)'
    )
  })
})
