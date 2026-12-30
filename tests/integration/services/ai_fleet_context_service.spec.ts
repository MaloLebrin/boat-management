import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import AiFleetContextService from '#services/ai_fleet_context_service'
import AiSuggestionContextService from '#services/ai_suggestion_context_service'
import { computeContextHash } from '#utils/context_hash'
import { parisDay } from '#utils/paris_day'

const TODAY = parisDay()

async function createOrgUser() {
  const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
  const user = await UserFactory.merge({ organizationId: org.id }).create()
  return { org, user }
}

test.group('AiFleetContextService — contexte de flotte enrichi (#1345)', () => {
  test('chaque bateau porte ses tâches ouvertes, ses retards et son stock bas', async ({
    assert,
  }) => {
    const { org, user } = await createOrgUser()
    const busy = await BoatFactory.merge({ organizationId: org.id, name: 'Chargé' }).create()
    const quiet = await BoatFactory.merge({ organizationId: org.id, name: 'Tranquille' }).create()
    const engine = await BoatEngineFactory.merge({ boatId: busy.id, hours: 480 }).create()

    // Retard par la date, retard par les heures moteur, tâche à venir, tâche faite.
    await BoatMaintenanceTaskFactory.merge({ boatId: busy.id }).apply('overdue').create()
    await BoatMaintenanceTaskFactory.merge({
      boatId: busy.id,
      boatEngineId: engine.id,
      subject: 'engine',
      dueAt: null,
      dueEngineHours: 450,
    }).create()
    await BoatMaintenanceTaskFactory.merge({
      boatId: busy.id,
      boatEngineId: engine.id,
      subject: 'engine',
      dueAt: null,
      dueEngineHours: 600,
    }).create()
    await BoatMaintenanceTaskFactory.merge({ boatId: busy.id }).apply('done').create()

    await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Filtre à huile',
      stock: 0,
      minStockAlert: 1,
    }).create()
    await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Bougie',
      stock: 4,
      minStockAlert: 1,
    }).create()

    const svc = await app.container.make(AiFleetContextService)
    const input = await svc.buildFleetInput(user, TODAY)

    const busyRow = input.boats.find((boat) => boat.name === 'Chargé')!
    assert.equal(busyRow.openTasks, 3)
    assert.equal(busyRow.overdueTasks, 2)
    assert.deepEqual(busyRow.lowStockParts, ['Filtre à huile'])
    assert.equal(busyRow.enginesCount, 1)

    const quietRow = input.boats.find((boat) => boat.name === 'Tranquille')!
    assert.equal(quietRow.openTasks, 0)
    assert.equal(quietRow.overdueTasks, 0)
    assert.deepEqual(quietRow.lowStockParts, [])
    assert.isNull(quietRow.safety)

    assert.equal(input.stats.boats, 2)
    assert.isTrue(quiet.id > 0)
  })

  test('la conformité sécurité est résumée en flotte et détaillée par bateau en écart', async ({
    assert,
  }) => {
    const { org, user } = await createOrgUser()
    // Zone côtière sans aucun équipement : des exigences manquent forcément.
    await BoatFactory.merge({
      organizationId: org.id,
      name: 'Côtier nu',
      armamentZone: 'coastal',
      maxPersons: 4,
    }).create()
    await BoatFactory.merge({
      organizationId: org.id,
      name: 'Sans zone',
      armamentZone: null,
    }).create()

    const svc = await app.container.make(AiFleetContextService)
    const input = await svc.buildFleetInput(user, TODAY)

    assert.deepEqual(input.safetyCompliance, {
      checked: 1,
      compliant: 0,
      withIssues: 1,
      withoutZone: 1,
    })
    const bare = input.boats.find((boat) => boat.name === 'Côtier nu')!
    assert.isAbove(bare.safety!.blockingCount, 0)
    // Zone non renseignée : aucun contrôle, donc aucun écart inventé.
    assert.isNull(input.boats.find((boat) => boat.name === 'Sans zone')!.safety)
  })

  test("les bateaux d'une autre organisation n'entrent pas dans le contexte", async ({
    assert,
  }) => {
    const { org, user } = await createOrgUser()
    await BoatFactory.merge({ organizationId: org.id, name: 'Le mien' }).create()
    const other = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const foreign = await BoatFactory.merge({ organizationId: other.id, name: 'Étranger' }).create()
    await BoatMaintenanceTaskFactory.merge({ boatId: foreign.id }).apply('overdue').create()

    const svc = await app.container.make(AiFleetContextService)
    const input = await svc.buildFleetInput(user, TODAY)

    assert.deepEqual(
      input.boats.map((boat) => boat.name),
      ['Le mien']
    )
    assert.equal(input.boats[0].overdueTasks, 0)
  })

  test('une flotte vide donne un contexte vide, sans requête sur une liste vide', async ({
    assert,
  }) => {
    const { user } = await createOrgUser()

    const svc = await app.container.make(AiFleetContextService)
    const input = await svc.buildFleetInput(user, TODAY)

    assert.deepEqual(input.boats, [])
    assert.deepEqual(input.urgentMaintenance, [])
    assert.deepEqual(input.safetyCompliance, {
      checked: 0,
      compliant: 0,
      withIssues: 0,
      withoutZone: 0,
    })
  })
})

test.group('AiSuggestionContextService — tâches ouvertes du bateau (#1345)', () => {
  test('chaque tâche porte son échéance en heures et le compteur du moteur visé', async ({
    assert,
  }) => {
    const { org } = await createOrgUser()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id, hours: 480 }).create()
    await BoatMaintenanceTaskFactory.merge({
      boatId: boat.id,
      boatEngineId: engine.id,
      subject: 'engine',
      title: 'Vidange',
      dueAt: null,
      dueEngineHours: 500,
    }).create()
    await BoatMaintenanceTaskFactory.merge({ boatId: boat.id, title: 'Carénage' }).create()

    const input = await new AiSuggestionContextService().buildBoatInput(boat.id)

    const oilChange = input.maintenanceTasks.find((task) => task.title === 'Vidange')!
    assert.equal(oilChange.dueEngineHours, 500)
    assert.equal(oilChange.engineHours, 480)
    const hull = input.maintenanceTasks.find((task) => task.title === 'Carénage')!
    assert.isNull(hull.dueEngineHours)
    assert.isNull(hull.engineHours)
    assert.match(hull.dueAt ?? '', /^\d{4}-\d{2}-\d{2}$/)
  })

  test("l'input ne contient pas la date du jour et se reconstruit à l'identique", async ({
    assert,
  }) => {
    const { org } = await createOrgUser()
    const boat = await BoatFactory.merge({ organizationId: org.id }).create()
    // Échéance lointaine : la date du jour ne peut pas s'y trouver par hasard.
    await BoatMaintenanceTaskFactory.merge({
      boatId: boat.id,
      dueAt: DateTime.now().startOf('day').plus({ days: 90 }),
    }).create()

    const svc = new AiSuggestionContextService()
    const first = await svc.buildBoatInput(boat.id)
    const second = await svc.buildBoatInput(boat.id)

    assert.notInclude(JSON.stringify(first), TODAY)
    assert.equal(computeContextHash(first), computeContextHash(second))
  })
})
