import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import AiAnalysis from '#models/ai_analysis'
import AiAssistantConversation from '#models/ai_assistant_conversation'
import BoatEngineDiagnosticCheck from '#models/boat_engine_diagnostic_check'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { mainButton, mainRow } from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Diagnostic IA et assistant', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  test('cocher la checklist de panne puis faire analyser les symptômes', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const calls = swapFakeAiProvider(
      JSON.stringify({
        summary: 'Probable fuel supply issue',
        recommendedSheet: 'fuel',
        causes: ['Closed tank vent', 'Clogged fuel filter'],
        nextStep: 'Check that the primer bulb firms up',
      })
    )
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const engine = await BoatEngineFactory.merge({
      boatId: boat.id,
      kind: 'outboard',
      fuel: 'essence',
      strokeType: '2_stroke',
      family: 'outboard_2t',
      brand: 'Yamaha',
      model: '4AS',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit('/diagnostic')
    await page.waitForLoadState('networkidle')
    const main = page.getByRole('main')
    await main.getByRole('link', { name: /Yamaha 4AS/ }).click()
    await page.waitForURL(`**/engines/${engine.id}/diagnostic`)

    // La case n'a pas de nom accessible : c'est le premier bouton de sa ligne.
    await mainRow(page, 'Flywheel turned by hand').getByRole('button').first().click()
    await main.getByText('1/11', { exact: true }).waitFor()
    const checks = await BoatEngineDiagnosticCheck.query().where('boatEngineId', engine.id)
    assert.lengthOf(checks, 1)

    await main.getByLabel('Symptoms or diagnostic notes').fill('stalls after 30 seconds')
    await mainButton(page, 'Analyze symptoms').click()
    await main.getByText('Probable fuel supply issue').waitFor()
    await main.getByText('Clogged fuel filter').waitFor()
    assert.lengthOf(calls, 1)
    assert.include(calls[0].messages.at(-1)!.content, 'stalls after 30 seconds')
    const analysis = await AiAnalysis.findByOrFail('boatEngineId', engine.id)
    assert.include(analysis.responseText, 'Probable fuel supply issue')

    await main.getByRole('link', { name: 'Fuel supply (culprit #1)', exact: true }).click()
    await page.waitForURL('**/diagnostic/sheets/fuel')
  })

  test('l’assistant répond, propose une tâche et ne la crée qu’après confirmation', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Mistral II' })
    swapFakeAiProvider([
      JSON.stringify({ type: 'answer', message: 'Your fleet has one boat.' }),
      JSON.stringify({
        type: 'propose_action',
        message: 'I can schedule the oil change.',
        action: {
          kind: 'create_task',
          boatId: boat.id,
          subject: 'boat',
          title: 'Assistant oil change',
          notes: null,
          boatEngineId: null,
          dueAt: '2045-04-15',
          dueEngineHours: null,
          recurrenceIntervalMonths: null,
          recurrenceIntervalEngineHours: null,
        },
      }),
    ])
    await browserContext.loginAs(user)

    const page = await visit('/boats')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Open the FleetAi assistant' }).click()
    const panel = page.getByRole('dialog', { name: 'AI copilot for your fleet' })
    await panel.getByRole('textbox').fill('How many boats do I have?')
    await panel.getByRole('button', { name: 'Start the conversation' }).click()
    await panel.getByText('Your fleet has one boat.').waitFor()

    await panel.getByRole('textbox').fill('Schedule the oil change')
    await panel.getByRole('textbox').press('Enter')
    await panel.getByText('Assistant oil change').waitFor()
    assert.lengthOf(await BoatMaintenanceTask.query().where('boatId', boat.id), 0)

    await panel.getByRole('button', { name: 'Create the task' }).click()
    await panel.getByRole('button', { name: 'Create the task' }).waitFor({ state: 'detached' })
    const task = await BoatMaintenanceTask.findByOrFail('boatId', boat.id)
    assert.equal(task.title, 'Assistant oil change')
    assert.equal(task.dueAt?.toISODate(), '2045-04-15')
    const conversation = await AiAssistantConversation.findByOrFail('userId', user.id)
    assert.isNull(conversation.pendingAction)

    // L'état ouvert est gardé en localStorage, que toute la suite partage.
    await panel.getByRole('button', { name: 'Close the assistant' }).click()
    await panel.waitFor({ state: 'detached' })
  })
})
