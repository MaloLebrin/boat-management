import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime, Settings } from 'luxon'
import AiAnalysis from '#models/ai_analysis'
import AiTokenUsage from '#models/ai_token_usage'
import Notification from '#models/notification'
import OrganizationMembership from '#models/organization_membership'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import AiProactiveSuggestionService from '#services/ai_proactive_suggestion_service'
import type { AiModelMessage } from '#shared/types/ai'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import { restoreFakeAiProvider, swapFakeAiProvider, type FakeAiCall } from '#tests/support/fakes'
import { parisDay } from '#utils/paris_day'

/**
 * Fixture standard : org `pro` + admin (locale fr) + bateau + moteur.
 * Chaque test crée son propre lot (suite `integration` = transaction globale,
 * jamais de truncate — cf. tests/bootstrap.ts).
 */
async function createProOrgWithBoat(locale = 'fr') {
  const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
  const admin = await UserFactory.merge({ organizationId: org.id, locale }).create()
  await OrganizationMembership.create({ userId: admin.id, organizationId: org.id, role: 'admin' })
  const boat = await BoatFactory.merge({ organizationId: org.id }).create()
  const engine = await BoatEngineFactory.merge({
    boatId: boat.id,
    kind: 'outboard',
    fuel: 'essence',
    hours: 480,
  }).create()
  return { org, admin, boat, engine }
}

function orgAnalyses(orgId: number) {
  return AiAnalysis.query().where('organizationId', orgId)
}

/** Antidate toutes les analyses de l'org au-delà de la cadence de 7 jours. */
async function backdateAnalyses(orgId: number) {
  await AiAnalysis.query()
    .where('organizationId', orgId)
    .update({ createdAt: DateTime.now().minus({ days: 8 }).toSQL() })
}

test.group('AiProactiveSuggestionService — scheduled generation', (group) => {
  let calls: FakeAiCall[] = []

  group.each.setup(() => {
    calls = swapFakeAiProvider('[{"text":"Suggestion planifiée"}]')
    return () => restoreFakeAiProvider()
  })

  test('a first run creates org-owned analyses (userId NULL) for boat and engine, and notifies admins', async ({
    assert,
  }) => {
    const { org, admin, boat, engine } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()

    const boatAnalysis = await orgAnalyses(org.id)
      .where('kind', 'boat_suggestions')
      .where('boatId', boat.id)
      .firstOrFail()
    assert.isNull(boatAnalysis.userId)
    assert.equal(boatAnalysis.locale, 'fr')
    assert.match(boatAnalysis.contextHash ?? '', /^[0-9a-f]{64}$/)

    const engineAnalysis = await orgAnalyses(org.id)
      .where('kind', 'engine_suggestions')
      .where('boatEngineId', engine.id)
      .firstOrFail()
    assert.isNull(engineAnalysis.userId)
    assert.equal(engineAnalysis.boatId, boat.id)

    const notifications = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'ai.suggestions_ready')
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].actionUrl, `/boats/${boat.id}`)
    assert.include(notifications[0].title, boat.name)
  })

  test("une sortie inexploitable n'enregistre rien, ne compte pas et ne notifie pas (#1344)", async ({
    assert,
  }) => {
    restoreFakeAiProvider()
    calls = swapFakeAiProvider('pas du JSON')
    const { org, admin } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    const result = await svc.run(org.id)

    // Bateau + moteur, chacun avec sa relance corrective.
    assert.lengthOf(calls, 4)
    assert.equal(result.generated, 0)
    assert.equal(result.notified, 0)
    assert.lengthOf(await orgAnalyses(org.id), 0)
    const notifications = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'ai.suggestions_ready')
    assert.lengthOf(notifications, 0)

    // Sans ligne enregistrée, le run suivant retente le scope au lieu de le
    // tenir pour traité.
    restoreFakeAiProvider()
    swapFakeAiProvider('{"suggestions":[{"text":"Suggestion planifiée"}]}')
    // Le service garde le registre résolu à sa construction : on en refait un.
    const retried = await app.container.make(AiProactiveSuggestionService)
    const second = await retried.run(org.id)
    assert.equal(second.generated, 2)
  })

  test('« rien à signaler » : analyse enregistrée et comptée, aucune notification (#1345)', async ({
    assert,
  }) => {
    restoreFakeAiProvider()
    calls = swapFakeAiProvider('{"suggestions":[]}')
    const { org, admin, boat } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    const result = await svc.run(org.id)

    // Bateau + moteur, un seul appel chacun : une liste vide ne se relance pas.
    assert.lengthOf(calls, 2)
    assert.equal(result.generated, 2)
    assert.equal(result.generatedEmpty, 2)
    assert.equal(result.notified, 0)

    const boatAnalysis = await orgAnalyses(org.id)
      .where('kind', 'boat_suggestions')
      .where('boatId', boat.id)
      .firstOrFail()
    assert.deepEqual(JSON.parse(boatAnalysis.responseText), [])
    assert.match(boatAnalysis.contextHash ?? '', /^[0-9a-f]{64}$/)
    const notifications = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'ai.suggestions_ready')
    assert.lengthOf(notifications, 0)

    // Le scope est traité : passé la cadence, un contexte inchangé ne rappelle
    // pas le modèle — contrairement à une sortie illisible, retentée.
    await backdateAnalyses(org.id)
    const second = await svc.run(org.id)
    assert.lengthOf(calls, 2)
    assert.equal(second.generated, 0)
    assert.equal(second.skippedUnchanged, 2)
  })

  test('un bateau sans suggestion ne notifie pas, son moteur qui en a une si (#1345)', async ({
    assert,
  }) => {
    restoreFakeAiProvider()
    // Ordre des scopes : bateau d'abord, puis moteur.
    calls = swapFakeAiProvider([
      '{"suggestions":[]}',
      '{"suggestions":[{"text":"Remplacer la turbine"}]}',
    ])
    const { org, admin } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    const result = await svc.run(org.id)

    assert.equal(result.generated, 2)
    assert.equal(result.generatedEmpty, 1)
    assert.equal(result.notified, 1)
    const notifications = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'ai.suggestions_ready')
    assert.lengthOf(notifications, 1)
    // Le compteur de la notification ne compte que l'analyse qui a un contenu.
    assert.equal(notifications[0].metadata?.count, 1)
  })

  test('an immediate second run regenerates nothing (cadence)', async ({ assert }) => {
    const { org } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()
    const analysesAfterFirst = await orgAnalyses(org.id)
    const callsAfterFirst = calls.length

    await svc.run()

    assert.lengthOf(await orgAnalyses(org.id), analysesAfterFirst.length)
    assert.equal(calls.length, callsAfterFirst)
  })

  test('an old analysis with an unchanged context is not regenerated (contextHash)', async ({
    assert,
  }) => {
    const { org } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()
    const analysesAfterFirst = await orgAnalyses(org.id)

    await backdateAnalyses(org.id)
    await svc.run()

    assert.lengthOf(await orgAnalyses(org.id), analysesAfterFirst.length)
  })

  test('quelques heures moteur de plus ne régénèrent rien (#1346)', async ({ assert }) => {
    const { org, engine } = await createProOrgWithBoat()
    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run(org.id)
    await backdateAnalyses(org.id)

    // 480h → 495h : même tranche de 25h.
    await engine.merge({ hours: 495 }).save()
    const second = await svc.run(org.id)
    assert.equal(second.generated, 0)
    assert.equal(second.skippedUnchanged, 2)

    await engine.merge({ hours: 500 }).save()
    const third = await svc.run(org.id)
    assert.equal(third.generated, 2)
  })

  test('une échéance qui change de palier régénère, à données inchangées (#1346)', async ({
    assert,
    cleanup,
  }) => {
    cleanup(() => {
      Settings.now = () => Date.now()
    })
    restoreFakeAiProvider()
    calls = swapFakeAiProvider('{"suggestions":[]}')
    const { org, boat } = await createProOrgWithBoat()
    // Tâche du bateau seul : l'analyse du moteur, elle, ne doit pas bouger.
    const task = await BoatMaintenanceTaskFactory.merge({
      boatId: boat.id,
      title: 'Carénage',
      status: 'open',
      // Jour de Paris, comme le service : en fin de soirée UTC, c'est déjà demain.
      dueAt: DateTime.fromISO(parisDay()).plus({ days: 60 }),
    }).create()
    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run(org.id)

    const inDays = (days: number) => {
      // À heure de Paris constante : un changement d'heure ne décale pas le jour.
      const target = DateTime.now().setZone('Europe/Paris').plus({ days }).toMillis()
      Settings.now = () => target
    }
    // Dans 50 j d'échéance : toujours « lointaine ».
    inDays(10)
    const far = await svc.run(org.id)
    assert.equal(far.generated, 0)
    assert.equal(far.skippedUnchanged, 2)

    // 25 j plus tard, l'échéance est à 25 j : palier « bientôt ».
    inDays(25)
    const soon = await svc.run(org.id)
    assert.equal(soon.generated, 1)
    assert.equal(soon.skippedUnchanged, 1)

    // En retard (#1345) : même après un « rien à signaler », l'échéance relance.
    inDays(28)
    const overdue = await svc.run(org.id)
    assert.equal(overdue.generated, 1)
    assert.include(calls.at(-1)!.messages.at(-1)!.content, 'en retard de 3 j')

    // Une tâche close ne relance plus rien, passé la mise à jour de l'empreinte.
    await task.merge({ status: 'done' }).save()
    inDays(10)
    await svc.run(org.id)
    inDays(10)
    const last = await svc.run(org.id)
    assert.equal(last.generated, 0)
  })

  test('a data change triggers a regeneration and a deduplicated notification', async ({
    assert,
  }) => {
    const { org, admin, engine } = await createProOrgWithBoat()

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()

    await backdateAnalyses(org.id)
    // Le changement d'usure modifie le contexte moteur ET le contexte bateau
    // (pièces à remplacer) : les deux analyses sont régénérées.
    await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Turbine',
      wearState: 'to_replace',
    }).create()
    await svc.run()

    const engineAnalyses = await orgAnalyses(org.id)
      .where('kind', 'engine_suggestions')
      .where('boatEngineId', engine.id)
    assert.lengthOf(engineAnalyses, 2)

    // La seconde notification tombe dans la fenêtre anti-doublon (6 jours).
    const notifications = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'ai.suggestions_ready')
    assert.lengthOf(notifications, 1)
  })

  test('one analysis per distinct member locale', async ({ assert }) => {
    const { org, boat } = await createProOrgWithBoat('fr')
    const englishMember = await UserFactory.merge({ organizationId: org.id, locale: 'en' }).create()
    await OrganizationMembership.create({
      userId: englishMember.id,
      organizationId: org.id,
      role: 'member',
    })

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()

    const boatAnalyses = await orgAnalyses(org.id)
      .where('kind', 'boat_suggestions')
      .where('boatId', boat.id)
    assert.deepEqual(boatAnalyses.map((analysis) => analysis.locale).sort(), ['en', 'fr'])
  })

  test('a starter org is left untouched', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const user = await UserFactory.merge({ organizationId: org.id }).create()
    await OrganizationMembership.create({ userId: user.id, organizationId: org.id, role: 'admin' })
    await BoatFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()

    assert.lengthOf(await orgAnalyses(org.id), 0)
  })

  test('an org with an exhausted token quota is skipped without failing the run', async ({
    assert,
  }) => {
    const { org } = await createProOrgWithBoat()
    const quotaSvc = await app.container.make(AiTokenQuotaService)
    await AiTokenUsage.create({
      organizationId: org.id,
      month: quotaSvc.currentMonthKey(),
      tokensUsed: 1_000_000,
    })

    const svc = await app.container.make(AiProactiveSuggestionService)
    await svc.run()

    assert.lengthOf(await orgAnalyses(org.id), 0)
  })
})

test.group('AiProactiveSuggestionService — fan-out per organization (#1068)', (group) => {
  let calls: FakeAiCall[] = []

  group.each.setup(() => {
    calls = swapFakeAiProvider('[{"text":"Suggestion planifiée"}]')
    return () => restoreFakeAiProvider()
  })

  test('organizationIds() lists only organizations entitled to AI, demo excluded', async ({
    assert,
  }) => {
    const { org: entitled } = await createProOrgWithBoat()
    const starter = await OrganizationFactory.merge({ plan: 'starter' }).create()

    const svc = await app.container.make(AiProactiveSuggestionService)
    const ids = await svc.organizationIds()

    assert.include(ids, entitled.id)
    assert.notInclude(ids, starter.id)
  })

  test('the daily generation cap is shared by every organization run of the day', async ({
    assert,
    cleanup,
  }) => {
    const { org } = await createProOrgWithBoat()
    // 200 analyses proactives déjà produites aujourd'hui, par d'autres jobs
    // d'organisation : le plafond du jour est atteint.
    const other = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const rows = await AiAnalysis.createMany(
      Array.from({ length: 200 }, () => ({
        organizationId: other.id,
        userId: null,
        kind: 'boat_suggestions',
        locale: 'fr',
        responseText: '[]',
      }))
    )
    // Transaction globale de la suite : ces lignes fausseraient le plafond des
    // tests suivants.
    cleanup(async () => {
      await AiAnalysis.query()
        .whereIn(
          'id',
          rows.map((row) => row.id)
        )
        .delete()
    })

    const svc = await app.container.make(AiProactiveSuggestionService)
    const result = await svc.run(org.id)

    assert.equal(result.generated, 0)
    assert.lengthOf(calls, 0)
    assert.lengthOf(await orgAnalyses(org.id), 0)
  })
})
