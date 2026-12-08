import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import AccountService from '#services/account_service'
import BoatHullService from '#services/boat_hull_service'
import NavigationLogService from '#services/navigation_log_service'
import OrganizationService from '#services/organization_service'
import PendingImportService from '#services/pending_import_service'
import UserService from '#services/user_service'
import Organization from '#models/organization'
import PendingImport from '#models/pending_import'
import User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import type { ExpenseImportRow } from '#shared/types/csv'

/**
 * Méthodes de service qui reprennent les accès ORM sortis des controllers
 * (#1066). Les controllers eux-mêmes sont couverts par les tests fonctionnels
 * existants ; ici, on vérifie chaque méthode isolément.
 */

const EXPENSE_ROW: ExpenseImportRow = {
  date: '2026-05-01',
  label: 'Antifouling',
  amount: 120,
  category: 'maintenance',
  description: null,
}

test.group('OrganizationService — écritures des réglages (#1066)', () => {
  test("loadForUser renvoie l'organisation et la laisse chargée sur l'utilisateur", async ({
    assert,
  }) => {
    const user = await UserFactory.with('organization').create()
    const fresh = await User.findOrFail(user.id)

    const org = await new OrganizationService().loadForUser(fresh)

    assert.equal(org.id, user.organizationId)
    assert.strictEqual(fresh.organization, org)
  })

  test('updateDetails renomme et change la devise', async ({ assert }) => {
    const org = await OrganizationFactory.create()

    await new OrganizationService().updateDetails(org, { name: 'Marina du Sud', currency: 'USD' })

    const found = await Organization.findOrFail(org.id)
    assert.equal(found.name, 'Marina du Sud')
    assert.equal(found.currency, 'USD')
  })

  test('updateDetails sans devise garde la devise en place (#627)', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ currency: 'GBP' }).create()

    await new OrganizationService().updateDetails(org, { name: 'Renommée' })

    const found = await Organization.findOrFail(org.id)
    assert.equal(found.name, 'Renommée')
    assert.equal(found.currency, 'GBP')
  })

  test('updateAiSettings écrit le prompt et le modèle, null les réinitialise', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.create()
    const svc = new OrganizationService()

    await svc.updateAiSettings(org, {
      aiSystemPrompt: 'Réponds en marin.',
      aiModelOverride: 'mistral-large-latest',
    })
    let found = await Organization.findOrFail(org.id)
    assert.equal(found.aiSystemPrompt, 'Réponds en marin.')
    assert.equal(found.aiModelOverride, 'mistral-large-latest')

    await svc.updateAiSettings(org, { aiSystemPrompt: null, aiModelOverride: null })
    found = await Organization.findOrFail(org.id)
    assert.isNull(found.aiSystemPrompt)
    assert.isNull(found.aiModelOverride)
  })
})

test.group('AccountService — préférences (#1066)', () => {
  test("updatePreferences n'écrit que les clés présentes", async ({ assert }) => {
    const user = await UserFactory.with('organization')
      .merge({ fullName: 'Jeanne Marin', locale: 'fr', theme: 'light' })
      .create()
    const svc = await app.container.make(AccountService)

    await svc.updatePreferences(user, { theme: 'dark' })

    const found = await User.findOrFail(user.id)
    assert.equal(found.theme, 'dark')
    assert.equal(found.locale, 'fr')
    assert.equal(found.fullName, 'Jeanne Marin')
  })

  test('updatePreferences écrit nom, langue et thème ensemble', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const svc = await app.container.make(AccountService)

    await svc.updatePreferences(user, { fullName: null, locale: 'en', theme: 'system' })

    const found = await User.findOrFail(user.id)
    assert.isNull(found.fullName)
    assert.equal(found.locale, 'en')
    assert.equal(found.theme, 'system')
  })

  test('verifyPassword accepte le bon mot de passe et refuse un autre', async ({ assert }) => {
    // Mot de passe de la fabrique : `Password123!`.
    const user = await UserFactory.with('organization').create()
    const svc = await app.container.make(AccountService)

    assert.isTrue(await svc.verifyPassword(user, 'Password123!'))
    assert.isFalse(await svc.verifyPassword(user, 'mauvais-mot-de-passe'))
  })
})

test.group('UserService — lectures sorties des controllers (#1066)', () => {
  test('find renvoie le compte, ou null pour un identifiant inconnu', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const svc = await app.container.make(UserService)

    const found = await svc.find(user.id)
    assert.equal(found?.id, user.id)
    assert.isNull(await svc.find(user.id + 100_000))
  })

  test('findOrganizationAccountByEmail normalise l’e-mail et ignore un compte sans organisation', async ({
    assert,
  }) => {
    const member = await UserFactory.with('organization').create()
    const orphan = await UserFactory.merge({ organizationId: null }).create()
    const svc = await app.container.make(UserService)

    const found = await svc.findOrganizationAccountByEmail(`  ${member.email.toUpperCase()}  `)
    assert.equal(found?.id, member.id)
    assert.equal(found?.organizationId, member.organizationId)
    assert.equal(found?.email, member.email)

    assert.isNull(await svc.findOrganizationAccountByEmail(orphan.email))
    assert.isNull(await svc.findOrganizationAccountByEmail('inconnu@example.com'))
  })

  test('recordLogin horodate la dernière connexion', async ({ assert }) => {
    const user = await UserFactory.with('organization').merge({ lastLoginAt: null }).create()
    const svc = await app.container.make(UserService)
    const before = DateTime.now().minus({ seconds: 1 })

    await svc.recordLogin(user)

    const found = await User.findOrFail(user.id)
    assert.isNotNull(found.lastLoginAt)
    assert.isTrue(found.lastLoginAt! >= before)
  })
})

test.group('PendingImportService — attentes d’import CSV (#1066)', () => {
  async function setup() {
    const user = await UserFactory.with('organization').create()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    return { user, boat, svc: new PendingImportService() }
  }

  test("replaceForUser remplace l'attente précédente de l'utilisateur", async ({ assert }) => {
    const { user, boat, svc } = await setup()

    const first = await svc.replaceForUser({
      userId: user.id,
      boatId: boat.id,
      type: 'expenses',
      rows: [EXPENSE_ROW],
    })
    const second = await svc.replaceForUser({
      userId: user.id,
      boatId: boat.id,
      type: 'expenses',
      rows: [EXPENSE_ROW, EXPENSE_ROW],
    })

    const rows = await PendingImport.query().where('userId', user.id)
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].id, second.id)
    assert.notEqual(first.id, second.id)
    assert.equal(rows[0].status, 'awaiting_confirmation')
    assert.lengthOf(rows[0].rows, 2)
  })

  test("findForUser et findOwned ne renvoient que l'attente de l'utilisateur", async ({
    assert,
  }) => {
    const { user, boat, svc } = await setup()
    const other = await UserFactory.merge({ organizationId: user.organizationId }).create()

    assert.isNull(await svc.findForUser(user.id))

    const pending = await svc.replaceForUser({
      userId: user.id,
      boatId: boat.id,
      type: 'expenses',
      rows: [EXPENSE_ROW],
    })

    const mine = await svc.findForUser(user.id)
    const owned = await svc.findOwned(pending.id, user.id)
    assert.equal(mine?.id, pending.id)
    assert.equal(owned?.id, pending.id)
    // Un identifiant recopié ne prouve pas la propriété.
    assert.isNull(await svc.findOwned(pending.id, other.id))
    assert.isNull(await svc.findForUser(other.id))
  })

  test("discard et clearForUser suppriment l'attente", async ({ assert }) => {
    const { user, boat, svc } = await setup()
    const input = {
      userId: user.id,
      boatId: boat.id,
      type: 'expenses' as const,
      rows: [EXPENSE_ROW],
    }

    const pending = await svc.replaceForUser(input)
    await svc.discard(pending)
    assert.isNull(await svc.findForUser(user.id))

    await svc.replaceForUser(input)
    await svc.clearForUser(user.id)
    assert.isNull(await svc.findForUser(user.id))

    // Sans attente, `clearForUser` ne lève rien.
    await svc.clearForUser(user.id)
  })
})

test.group('BoatHullService — chargements sortis des controllers (#1066)', () => {
  test('getWithEnginesForOrganizationOrFail précharge les moteurs et refuse une autre organisation', async ({
    assert,
  }) => {
    const boat = await BoatFactory.with('organization').create()
    await BoatEngineFactory.merge({ boatId: boat.id }).createMany(2)
    const other = await OrganizationFactory.create()
    const svc = await app.container.make(BoatHullService)

    const found = await svc.getWithEnginesForOrganizationOrFail(boat.id, boat.organizationId)
    assert.equal(found.id, boat.id)
    assert.lengthOf(found.engines, 2)

    await assert.rejects(() => svc.getWithEnginesForOrganizationOrFail(boat.id, other.id))
  })

  test('loadEnginesWithParts charge les moteurs et leurs pièces', async ({ assert }) => {
    const boat = await BoatFactory.with('organization').create()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
    await BoatEnginePartFactory.merge({ boatEngineId: engine.id }).createMany(3)
    const svc = await app.container.make(BoatHullService)

    await svc.loadEnginesWithParts(boat)

    assert.lengthOf(boat.engines, 1)
    assert.lengthOf(boat.engines[0].parts, 3)
  })

  test('loadSafetyAndGenericEquipment charge sécurité et équipement générique', async ({
    assert,
  }) => {
    const boat = await BoatFactory.with('organization').create()
    await BoatSafetyEquipmentFactory.merge({ boatId: boat.id }).createMany(2)
    await BoatGenericEquipmentFactory.merge({ boatId: boat.id }).create()
    const svc = await app.container.make(BoatHullService)

    await svc.loadSafetyAndGenericEquipment(boat)

    assert.lengthOf(boat.safetyEquipment, 2)
    assert.lengthOf(boat.genericEquipment, 1)
  })
})

test.group('NavigationLogService.crewWithRoles (#1066)', () => {
  test('renvoie chaque équipier avec le rôle du pivot', async ({ assert }) => {
    const boat = await BoatFactory.with('organization').create()
    const log = await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
    }).create()
    const skipper = await CrewMemberFactory.merge({ organizationId: boat.organizationId }).create()
    const crew = await CrewMemberFactory.merge({ organizationId: boat.organizationId }).create()
    await log.related('crew').attach({
      [skipper.id]: { role: 'skipper' },
      [crew.id]: { role: 'crew' },
    })

    const rows = await new NavigationLogService().crewWithRoles(log)

    const byId = new Map(rows.map((row) => [row.member.id, row.role]))
    assert.equal(byId.get(skipper.id), 'skipper')
    assert.equal(byId.get(crew.id), 'crew')
  })
})
