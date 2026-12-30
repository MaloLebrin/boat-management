import { test } from '@japa/runner'
import {
  buildBoatUserMessage,
  buildFleetUserMessage,
  buildSuggestionsCorrectiveMessage,
  buildSystemPrompt,
  parseSuggestionsResponse,
} from '#ai/prompts/suggestions_prompt'
import { OPEN_TASKS_PROMPT_LIMIT } from '#ai/prompts/deadlines'
import type { BoatSuggestionsInput, FleetAnalysisInput } from '#shared/types/ai'

/** Date du jour passée aux builders : un paramètre, jamais un champ de l'input (#1345). */
const TODAY = '2026-06-15'

const FLEET_INPUT: FleetAnalysisInput = {
  boats: [
    {
      name: 'Sun Odyssey 35',
      propulsionType: null,
      enginesCount: 1,
      sailsCount: 2,
      hasRig: true,
      openTasks: 0,
      overdueTasks: 0,
      lowStockParts: [],
      safety: null,
    },
  ],
  urgentMaintenance: [
    {
      boatName: 'Sun Odyssey 35',
      title: 'Oil change',
      kind: 'hours',
      dueAt: null,
      dueEngineHours: 500,
      currentEngineHours: 490,
    },
  ],
  stats: { boats: 1, engines: 1, sails: 2, rigs: 1, urgentMaintenance: 1 },
  safetyCompliance: { checked: 0, compliant: 0, withIssues: 0, withoutZone: 1 },
}

const EMPTY_BOAT_INPUT: BoatSuggestionsInput = {
  boat: {
    id: 1,
    name: 'Sun Odyssey 35',
    type: null,
    propulsionType: null,
    yearBuilt: null,
    manufacturer: null,
    model: null,
    homePort: null,
    navigationCategory: null,
    engines: [],
    sails: [],
    rig: null,
    safetyEquipment: [],
    genericEquipment: [],
  },
  maintenanceTasks: [],
  maintenanceEvents: [],
}

test.group('suggestions_prompt — system prompt (#460)', () => {
  test('the English prompt asks for English suggestions and holds no French', ({ assert }) => {
    const prompt = buildSystemPrompt('en')

    assert.include(prompt, 'Write every suggestion in English')
    assert.notInclude(prompt, 'français')
    assert.notInclude(prompt, 'Tu es')
  })

  test('the French prompt asks for French suggestions', ({ assert }) => {
    const prompt = buildSystemPrompt('fr')

    assert.include(prompt, 'Rédige toutes les suggestions en français')
    assert.include(prompt, 'Tu es un expert en maintenance marine')
  })

  test('both prompts constrain the answer to a JSON object of "text" suggestions', ({ assert }) => {
    for (const locale of ['en', 'fr'] as const) {
      assert.include(buildSystemPrompt(locale), '"text"')
      // Le « JSON mode » de Mistral rend un objet, jamais un tableau nu (#1344).
      assert.include(buildSystemPrompt(locale), '{"suggestions":[{"text":')
    }
  })
})

test.group('suggestions_prompt — fleet user message (#460)', () => {
  test('the English message carries no French label', ({ assert }) => {
    const message = buildFleetUserMessage(FLEET_INPUT, 'en', TODAY)

    assert.include(message, 'Analyze this fleet of boats')
    assert.include(message, 'unknown type')
    assert.include(message, 'engine(s)')
    assert.include(message, 'rig')
    assert.include(message, '490h logged / 500h required')
    assert.notInclude(message, 'moteur')
    assert.notInclude(message, 'inconnu')
    assert.notInclude(message, 'actuelles')
  })

  test('the French message keeps the original wording', ({ assert }) => {
    const message = buildFleetUserMessage(FLEET_INPUT, 'fr', TODAY)

    assert.include(message, 'Analyse cette flotte de bateaux')
    assert.include(message, 'type inconnu')
    assert.include(message, 'moteur(s)')
    assert.include(message, '490h actuelles / 500h requises')
  })

  test('an empty urgent maintenance list is localized', ({ assert }) => {
    const input: FleetAnalysisInput = { ...FLEET_INPUT, urgentMaintenance: [] }

    assert.include(buildFleetUserMessage(input, 'en', TODAY), 'None')
    assert.include(buildFleetUserMessage(input, 'fr', TODAY), 'Aucune')
  })
})

test.group('suggestions_prompt — boat user message (#460)', () => {
  test('empty sections and unknown fields are localized in English', ({ assert }) => {
    const message = buildBoatUserMessage(EMPTY_BOAT_INPUT, 'en', TODAY)

    assert.include(message, 'Analyze this boat')
    assert.include(message, 'unknown year')
    assert.include(message, 'Engines:\nNone')
    assert.include(message, 'Open tasks: 0')
    assert.notInclude(message, 'Aucun')
    assert.notInclude(message, 'inconnue')
    assert.notInclude(message, 'Gréement')
  })

  test('empty sections and unknown fields stay French for a French user', ({ assert }) => {
    const message = buildBoatUserMessage(EMPTY_BOAT_INPUT, 'fr', TODAY)

    assert.include(message, 'Analyse ce bateau')
    assert.include(message, 'année inconnue')
    assert.include(message, 'Moteurs :\nAucun')
    assert.include(message, 'Tâches ouvertes : 0')
  })

  test('safety equipment expiry is labelled in the requested locale', ({ assert }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        safetyEquipment: [
          {
            equipmentType: 'liferaft',
            expiryDate: '2027-01-01',
            effectiveExpiryDate: '2027-01-01',
            status: 'ok',
          },
        ],
      },
    }

    assert.include(buildBoatUserMessage(input, 'en', TODAY), 'expires 2027-01-01')
    assert.include(buildBoatUserMessage(input, 'fr', TODAY), 'expire 2027-01-01')
  })

  test('an undated safety item falls back to its Division 240 effective expiry', ({ assert }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        safetyEquipment: [
          {
            equipmentType: 'flares',
            expiryDate: null,
            effectiveExpiryDate: '2026-06-01',
            status: 'ok',
          },
        ],
      },
    }

    assert.include(buildBoatUserMessage(input, 'en', TODAY), 'expires 2026-06-01')
    assert.include(buildBoatUserMessage(input, 'fr', TODAY), 'expire 2026-06-01')
  })

  test('engine part alerts (wear + low stock) are localized', ({ assert }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        engines: [
          {
            kind: 'outboard',
            fuel: 'essence',
            strokeType: '4_stroke',
            family: 'outboard_petrol',
            hours: 480,
            installHours: 0,
            brand: 'Yamaha',
            model: 'F100',
            partsToReplace: ['Turbine'],
            lowStockParts: ['Filtre à huile'],
          },
        ],
      },
    }

    const en = buildBoatUserMessage(input, 'en', TODAY)
    assert.include(en, 'parts to replace: Turbine')
    assert.include(en, 'low stock: Filtre à huile')

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, 'pièces à remplacer : Turbine')
    assert.include(fr, 'stock bas : Filtre à huile')
  })

  test('engine line includes the stroke suffix when cycle is known', ({ assert }) => {
    const inputWith2T: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        engines: [
          {
            kind: 'outboard',
            fuel: 'essence',
            strokeType: '2_stroke',
            family: 'outboard_2t',
            hours: 100,
            installHours: 0,
            brand: 'Tohatsu',
            model: 'MFS6',
            partsToReplace: [],
            lowStockParts: [],
          },
        ],
      },
    }
    const inputWith4T: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        engines: [
          {
            kind: 'inboard',
            fuel: 'diesel',
            strokeType: null,
            family: 'inboard_diesel_shaft',
            hours: 300,
            installHours: 0,
            brand: 'Yanmar',
            model: '3YM30',
            partsToReplace: [],
            lowStockParts: [],
          },
        ],
      },
    }
    // Hors-bord essence sans cycle ni famille : pas de suffixe.
    const inputNoStroke: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        engines: [
          {
            kind: 'outboard',
            fuel: 'essence',
            strokeType: null,
            family: null,
            hours: 50,
            installHours: 0,
            brand: 'Honda',
            model: 'BF5',
            partsToReplace: [],
            lowStockParts: [],
          },
        ],
      },
    }

    assert.include(buildBoatUserMessage(inputWith2T, 'en', TODAY), 'outboard Tohatsu MFS6 2T')
    assert.include(buildBoatUserMessage(inputWith2T, 'fr', TODAY), 'outboard Tohatsu MFS6 2T')
    // Diesel in-bord sans strokeType saisi → 4T déduit.
    assert.include(buildBoatUserMessage(inputWith4T, 'en', TODAY), 'inboard Yanmar 3YM30 4T')
    assert.include(buildBoatUserMessage(inputWith4T, 'fr', TODAY), 'inboard Yanmar 3YM30 4T')
    // Hors-bord essence sans indice : pas de « 2T » ni « 4T ».
    assert.notInclude(buildBoatUserMessage(inputNoStroke, 'en', TODAY), '2T')
    assert.notInclude(buildBoatUserMessage(inputNoStroke, 'en', TODAY), '4T')
  })

  test('generic equipment is listed with its status and purchase date', ({ assert }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        genericEquipment: [
          {
            category: 'electronics',
            name: 'Traceur',
            brand: 'Garmin',
            status: 'to_check',
            purchasedAt: '2020-05-01',
          },
        ],
      },
    }

    const en = buildBoatUserMessage(input, 'en', TODAY)
    assert.include(en, 'Other equipment:')
    assert.include(en, '- electronics: Traceur Garmin (to_check) — purchased on 2020-05-01')

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, 'Autres équipements :')
    assert.include(fr, '- electronics: Traceur Garmin (to_check) — acheté le 2020-05-01')
  })
})

test.group('suggestions_prompt — parse (#1064)', () => {
  test('garde les suggestions conformes et écarte les autres', async ({ assert }) => {
    const raw =
      'Voici :\n[{"text":"Vidanger"},{"label":"x"},"texte",null,{"text":"Anodes","extra":1}]'
    assert.deepEqual(await parseSuggestionsResponse(raw), [
      { text: 'Vidanger' },
      { text: 'Anodes' },
    ])
  })

  test("lit l'objet { suggestions } demandé au modèle (#1344)", async ({ assert }) => {
    const raw = '{"suggestions":[{"text":" Vidanger "},{"text":""},{"label":"x"}]}'
    assert.deepEqual(await parseSuggestionsResponse(raw), [{ text: 'Vidanger' }])
  })

  test('une sortie sans aucune suggestion exploitable lève (#1344)', async ({ assert }) => {
    for (const raw of [
      'je ne sais pas',
      '',
      '{"text":"pas une liste"}',
      '[]',
      '{"suggestions":"aucune"}',
      '[{"label":"x"}]',
    ]) {
      await assert.rejects(() => parseSuggestionsResponse(raw), /Suggestions response/)
    }
  })

  test('une liste vide déclarée est une réponse valide, pas une sortie illisible (#1345)', async ({
    assert,
  }) => {
    assert.deepEqual(await parseSuggestionsResponse('{"suggestions":[]}'), [])
    assert.deepEqual(await parseSuggestionsResponse('Rien à signaler.\n{ "suggestions": [] }'), [])
    // Des entrées présentes mais toutes non conformes restent une sortie ratée.
    await assert.rejects(
      () => parseSuggestionsResponse('{"suggestions":[{"label":"x"},{"text":""}]}'),
      /Suggestions response/
    )
  })

  test('la relance corrective est rédigée dans la langue du prompt (#1344)', ({ assert }) => {
    assert.include(buildSuggestionsCorrectiveMessage('fr'), 'Réponds uniquement')
    assert.include(buildSuggestionsCorrectiveMessage('en'), 'Reply only')
    for (const locale of ['en', 'fr'] as const) {
      // Rappeler la liste vide ici en ferait une échappatoire (#1345).
      assert.notInclude(buildSuggestionsCorrectiveMessage(locale), '{"suggestions":[]}')
    }
  })
})

test.group('suggestions_prompt — contexte pertinent (#1345)', () => {
  test('le prompt système autorise la liste vide et ne force plus 2 à 5 suggestions', ({
    assert,
  }) => {
    const fr = buildSystemPrompt('fr')
    assert.include(fr, 'au plus 5 suggestions')
    assert.include(fr, '{"suggestions":[]}')
    assert.include(fr, 'déjà couverte par une tâche ouverte')
    assert.include(fr, 'ne les recalcule pas')
    assert.notInclude(fr, 'entre 2 et 5')

    const en = buildSystemPrompt('en')
    assert.include(en, 'at most 5 suggestions')
    assert.include(en, '{"suggestions":[]}')
    assert.include(en, 'already covered by an open task')
    assert.include(en, 'do not recompute them')
    assert.notInclude(en, 'between 2 and 5')
  })

  test("l'exemple du prompt est neutre : aucune opération de maintenance citée", ({ assert }) => {
    for (const locale of ['en', 'fr'] as const) {
      const prompt = buildSystemPrompt(locale).toLowerCase()
      for (const word of ['antifouling', 'vidange', 'oil change', '490h', '13 mois', '13 months']) {
        assert.notInclude(prompt, word)
      }
    }
  })

  test('la date du jour figure dans les trois messages, dans la langue du prompt', ({ assert }) => {
    assert.include(buildBoatUserMessage(EMPTY_BOAT_INPUT, 'fr', TODAY), 'Date du jour : 2026-06-15')
    assert.include(buildBoatUserMessage(EMPTY_BOAT_INPUT, 'en', TODAY), "Today's date: 2026-06-15")
    assert.include(buildFleetUserMessage(FLEET_INPUT, 'fr', TODAY), 'Date du jour : 2026-06-15')
    assert.include(buildFleetUserMessage(FLEET_INPUT, 'en', TODAY), "Today's date: 2026-06-15")
  })

  test('les tâches ouvertes du bateau sont listées avec titre, échéance et marge calculée', ({
    assert,
  }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      maintenanceTasks: [
        {
          title: 'Carénage',
          subject: 'hull',
          dueAt: '2026-06-03',
          status: 'open',
          dueEngineHours: null,
          engineHours: null,
        },
        {
          title: 'Vidange moteur',
          subject: 'engine',
          dueAt: '2026-07-15',
          status: 'open',
          dueEngineHours: 500,
          engineHours: 480,
        },
        {
          title: 'Révision turbo',
          subject: 'engine',
          dueAt: null,
          status: 'open',
          dueEngineHours: 450,
          engineHours: 480.5,
        },
        {
          title: 'Contrôle sans moteur',
          subject: 'engine',
          dueAt: null,
          status: 'open',
          dueEngineHours: 300,
          engineHours: null,
        },
        {
          title: 'Déjà faite',
          subject: 'hull',
          dueAt: '2026-01-01',
          status: 'done',
          dueEngineHours: null,
          engineHours: null,
        },
      ],
    }

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, 'Tâches ouvertes : 4 (déjà planifiées)')
    assert.include(fr, "- Carénage — date d'échéance 2026-06-03 (en retard de 12 j)")
    assert.include(
      fr,
      "- Vidange moteur — date d'échéance 2026-07-15 (dans 30 j), à 500h (reste 20h)"
    )
    assert.include(fr, '- Révision turbo — à 450h (dépassé de 30.5h)')
    // Sans compteur moteur, la donnée brute reste seule : rien à calculer.
    assert.include(fr, '- Contrôle sans moteur — à 300h\n')
    assert.notInclude(fr, 'Déjà faite')

    const en = buildBoatUserMessage(input, 'en', TODAY)
    assert.include(en, 'Open tasks: 4 (already planned)')
    assert.include(en, '- Carénage — due date 2026-06-03 (12 d overdue)')
    assert.include(en, '- Vidange moteur — due date 2026-07-15 (in 30 d), at 500h (20h left)')
    assert.include(en, '- Révision turbo — at 450h (30.5h overdue)')
  })

  test('la liste des tâches ouvertes est plafonnée, le reste est décompté', ({ assert }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      maintenanceTasks: Array.from({ length: OPEN_TASKS_PROMPT_LIMIT + 3 }, (_, index) => ({
        title: `Tâche ${index + 1}`,
        subject: 'hull',
        dueAt: null,
        status: 'open',
        dueEngineHours: null,
        engineHours: null,
      })),
    }

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, `Tâches ouvertes : ${OPEN_TASKS_PROMPT_LIMIT + 3} (déjà planifiées)`)
    assert.include(fr, `- Tâche ${OPEN_TASKS_PROMPT_LIMIT}\n`)
    assert.notInclude(fr, `- Tâche ${OPEN_TASKS_PROMPT_LIMIT + 1}`)
    assert.include(fr, '… et 3 autre(s) tâche(s) ouverte(s)')
    assert.include(buildBoatUserMessage(input, 'en', TODAY), '… and 3 more open task(s)')
  })

  test('une tâche dépassée en heures moteur reste listée derrière 15 tâches datées', ({
    assert,
  }) => {
    const dated = Array.from({ length: OPEN_TASKS_PROMPT_LIMIT }, (_, index) => ({
      title: `Datée ${index + 1}`,
      subject: 'hull',
      dueAt: `2027-01-${String(index + 1).padStart(2, '0')}`,
      status: 'open',
      dueEngineHours: null,
      engineHours: null,
    }))
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      // Ordre de la base : `due_at` croissant, donc sans date en dernier.
      maintenanceTasks: [
        ...dated,
        {
          title: 'Vidange dépassée',
          subject: 'engine',
          dueAt: null,
          status: 'open',
          dueEngineHours: 450,
          engineHours: 480,
        },
      ],
    }

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, '- Vidange dépassée — à 450h (dépassé de 30h)\n- Datée 1 ')
    assert.notInclude(fr, `- Datée ${OPEN_TASKS_PROMPT_LIMIT} `)
    assert.include(fr, '… et 1 autre(s) tâche(s) ouverte(s)')
  })

  test('péremptions et dernières maintenances portent leur écart à la date du jour', ({
    assert,
  }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      boat: {
        ...EMPTY_BOAT_INPUT.boat,
        safetyEquipment: [
          {
            equipmentType: 'flares',
            expiryDate: '2026-03-01',
            effectiveExpiryDate: '2026-03-01',
            status: 'ok',
          },
          {
            equipmentType: 'liferaft',
            expiryDate: null,
            effectiveExpiryDate: '2026-06-15',
            status: 'ok',
          },
        ],
      },
      maintenanceEvents: [{ title: 'Antifouling', subject: 'hull', performedAt: '2025-06-15' }],
    }

    const fr = buildBoatUserMessage(input, 'fr', TODAY)
    assert.include(fr, 'expire 2026-03-01 (en retard de 106 j)')
    assert.include(fr, "expire 2026-06-15 (aujourd'hui)")
    assert.include(fr, '- 2025-06-15 (il y a 365 j) : Antifouling')

    const en = buildBoatUserMessage(input, 'en', TODAY)
    assert.include(en, 'expires 2026-03-01 (106 d overdue)')
    assert.include(en, '- 2025-06-15 (365 d ago): Antifouling')
  })

  test('le même input donne deux messages différents à deux dates : la date est hors input', ({
    assert,
  }) => {
    const input: BoatSuggestionsInput = {
      ...EMPTY_BOAT_INPUT,
      maintenanceTasks: [
        {
          title: 'Carénage',
          subject: 'hull',
          dueAt: '2026-06-20',
          status: 'open',
          dueEngineHours: null,
          engineHours: null,
        },
      ],
    }
    const snapshot = JSON.stringify(input)

    assert.include(buildBoatUserMessage(input, 'fr', '2026-06-15'), '(dans 5 j)')
    assert.include(buildBoatUserMessage(input, 'fr', '2026-06-25'), '(en retard de 5 j)')
    assert.equal(JSON.stringify(input), snapshot)
    assert.notInclude(snapshot, '2026-06-15')
  })

  test('la flotte porte, par bateau, tâches en retard, stock bas et écarts de sécurité', ({
    assert,
  }) => {
    const input: FleetAnalysisInput = {
      ...FLEET_INPUT,
      boats: [
        {
          ...FLEET_INPUT.boats[0],
          openTasks: 4,
          overdueTasks: 2,
          lowStockParts: [
            'Filtre à huile',
            'Turbine',
            'Anode',
            'Courroie',
            'Bougie',
            'Joint',
            'Durite',
          ],
          safety: { blockingCount: 2, warningCount: 1, nextDueDate: '2026-06-27' },
        },
        { ...FLEET_INPUT.boats[0], name: 'Sans souci' },
      ],
      urgentMaintenance: [
        ...FLEET_INPUT.urgentMaintenance,
        {
          boatName: 'Sun Odyssey 35',
          title: 'Carénage',
          kind: 'date',
          dueAt: '2026-06-03',
          dueEngineHours: null,
          currentEngineHours: null,
        },
      ],
      safetyCompliance: { checked: 2, compliant: 1, withIssues: 1, withoutZone: 0 },
    }

    const fr = buildFleetUserMessage(input, 'fr', TODAY)
    assert.include(fr, '4 tâche(s) ouverte(s) dont 2 en retard')
    assert.include(fr, 'stock bas : Filtre à huile, Turbine, Anode, Courroie, Bougie (+2)')
    assert.include(
      fr,
      'sécurité : 2 écart(s) bloquant(s), 1 alerte(s), prochaine échéance 2026-06-27 (dans 12 j)'
    )
    assert.include(
      fr,
      'Conformité sécurité : 2 bateau(x) contrôlé(s), 1 conforme(s), 1 avec écarts'
    )
    assert.include(fr, '490h actuelles / 500h requises (reste 10h)')
    assert.include(fr, "Carénage — date d'échéance 2026-06-03 (en retard de 12 j)")
    // Un bateau sans signal garde sa ligne d'identité, sans suffixe.
    assert.match(fr, /- Sans souci \(type inconnu\) : 1 moteur\(s\), 2 voile\(s\), gréement\n/)

    const en = buildFleetUserMessage(input, 'en', TODAY)
    assert.include(en, '4 open task(s), 2 of them overdue')
    assert.include(en, 'low stock: Filtre à huile, Turbine, Anode, Courroie, Bougie (+2)')
    assert.include(
      en,
      'safety: 2 blocking gap(s), 1 warning(s), next due date 2026-06-27 (in 12 d)'
    )
    assert.include(en, 'Safety compliance: 2 boat(s) checked, 1 compliant, 1 with gaps')
    assert.include(en, '490h logged / 500h required (10h left)')
    assert.notInclude(en, 'écart')
    assert.notInclude(en, 'tâche(s)')
  })
})
