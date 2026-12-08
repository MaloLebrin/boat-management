import { test } from '@japa/runner'
import {
  compileLlmObject,
  extractLlmJsonArray,
  extractLlmJsonObject,
  llmId,
  llmIsoDate,
  llmLenientEnum,
  llmOptionalAmount,
  llmOptionalText,
  llmText,
  llmTextList,
  toUsableTexts,
  validateLlmOutput,
} from '#ai/llm_output'
import { AiInvalidResponseError } from '#exceptions/ai_errors'

/**
 * Briques de lecture des sorties de modèle (#1064) : extraction du JSON,
 * traduction des erreurs VineJS et sémantique de chaque type de champ.
 */
test.group('llm_output — extraction du JSON', () => {
  test('extrait le premier objet entouré de texte', ({ assert }) => {
    assert.deepEqual(extractLlmJsonObject('Voici : {"a":1} merci', 'Reply'), { a: 1 })
  })

  test('un texte sans JSON, un tableau ou un scalaire ne sont pas un objet', ({ assert }) => {
    assert.throws(() => extractLlmJsonObject('je ne sais pas', 'Reply'), AiInvalidResponseError)
    assert.throws(() => extractLlmJsonObject('[1,2]', 'Reply'), AiInvalidResponseError)
    assert.throws(() => extractLlmJsonObject('42', 'Reply'), AiInvalidResponseError)
  })

  test('des accolades dans le texte qui suit ou précède le JSON ne le cassent pas', ({
    assert,
  }) => {
    assert.deepEqual(
      extractLlmJsonObject('{"type":"answer","message":"OK"} (voir {fiche})', 'Reply'),
      { type: 'answer', message: 'OK' }
    )
    assert.deepEqual(extractLlmJsonObject('Voir {fiche} : {"a":{"b":1}}', 'Reply'), {
      a: { b: 1 },
    })
  })

  test('une accolade dans une chaîne JSON ne ferme pas le bloc', ({ assert }) => {
    assert.deepEqual(extractLlmJsonObject('{"message":"un } et un \\" ici"} fin', 'Reply'), {
      message: 'un } et un " ici',
    })
  })

  test('extrait le premier tableau entouré de texte', ({ assert }) => {
    assert.deepEqual(extractLlmJsonArray('```json\n[{"text":"a"}]\n```', 'List'), [{ text: 'a' }])
    assert.deepEqual(extractLlmJsonArray('Voir [note] : [{"text":"a"}] [fin]', 'List'), [
      { text: 'a' },
    ])
    assert.throws(() => extractLlmJsonArray('{"a":1}', 'List'), AiInvalidResponseError)
  })
})

test.group('llm_output — validation', () => {
  const validator = compileLlmObject({
    message: llmText(),
    id: llmId(),
    notes: llmOptionalText(),
    liters: llmOptionalAmount(),
    at: llmIsoDate(),
    fuel: llmLenientEnum(['diesel', 'petrol'] as const),
  })
  const VALID = { message: '  Bonjour ', id: 3, at: '2026-09-07T14:30' }

  test('rogne les textes et ramène à null les champs optionnels absents', async ({ assert }) => {
    assert.deepEqual(await validator.validate({ ...VALID, notes: '   ', fuel: 'kerosene' }), {
      message: 'Bonjour',
      id: 3,
      notes: null,
      liters: null,
      at: '2026-09-07T14:30',
      fuel: null,
    })
  })

  test('une erreur de schéma devient AiInvalidResponseError et nomme le champ', async ({
    assert,
  }) => {
    try {
      await validateLlmOutput(validator, { ...VALID, id: '3' }, 'Reply')
      assert.fail('la chaîne numérique aurait dû être refusée')
    } catch (error) {
      assert.instanceOf(error, AiInvalidResponseError)
      assert.include((error as Error).message, 'id')
    }
  })

  test('refuse un id non entier, nul ou en chaîne', async ({ assert }) => {
    for (const id of [0, -1, 1.5, '3', null]) {
      await assert.rejects(
        () => validateLlmOutput(validator, { ...VALID, id }, 'Reply'),
        AiInvalidResponseError
      )
    }
  })

  test('refuse une quantité nulle ou négative, accepte une décimale', async ({ assert }) => {
    await assert.rejects(
      () => validateLlmOutput(validator, { ...VALID, liters: 0 }, 'Reply'),
      AiInvalidResponseError
    )
    const { liters } = await validator.validate({ ...VALID, liters: 12.5 })
    assert.equal(liters, 12.5)
  })

  test('refuse une date que Luxon rejette même si Date.parse l accepte', async ({ assert }) => {
    for (const at of ['2026-09-07 14:30', '07/09/2026', '   ']) {
      await assert.rejects(
        () => validateLlmOutput(validator, { ...VALID, at }, 'Reply'),
        AiInvalidResponseError
      )
    }
  })

  test('une liste de textes garde les entrées exploitables et exige au moins une', async ({
    assert,
  }) => {
    const list = compileLlmObject({ causes: llmTextList() })
    const { causes } = await list.validate({ causes: [' a ', null, 3, '', 'b'] })
    assert.deepEqual(toUsableTexts(causes), ['a', 'b'])
    for (const bad of [[], ['  ', null], 'a']) {
      await assert.rejects(
        () => validateLlmOutput(list, { causes: bad }, 'Reply'),
        AiInvalidResponseError
      )
    }
  })
})
