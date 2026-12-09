import { test } from '@japa/runner'
import QuotaService from '#services/quota_service'
import OrganizationModuleService from '#services/organization_module_service'
import { QuotaExceededError } from '#exceptions/quota_errors'
import { PortsUnavailableForPrivateProfileError } from '#exceptions/port_errors'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationMembershipFactory } from '#database/factories/organization_membership_factory'
import app from '@adonisjs/core/services/app'
import Organization from '#models/organization'

test.group('QuotaService (unit)', () => {
  // ── canAddBoat ───────────────────────────────────────────────────────────

  test('canAddBoat retourne true quand sous la limite du plan', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    // starter: maxBoats = 2, on crée 1 bateau → sous la limite
    await BoatFactory.merge({ organizationId: org.id }).create()

    const svc = await app.container.make(QuotaService)
    const result = await svc.canAddBoat(org)

    assert.isTrue(result)
  })

  test('canAddBoat retourne false quand la limite est atteinte', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    // starter: maxBoats = 2, on crée 2 bateaux → limite atteinte
    await BoatFactory.merge({ organizationId: org.id }).createMany(2)

    const svc = await app.container.make(QuotaService)
    const result = await svc.canAddBoat(org)

    assert.isFalse(result)
  })

  test('canAddBoat retourne true sans limite pour le plan enterprise', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).create()
    await BoatFactory.merge({ organizationId: org.id }).createMany(50)

    const svc = await app.container.make(QuotaService)
    const result = await svc.canAddBoat(org)

    assert.isTrue(result)
  })

  // ── assertCanAddBoat ─────────────────────────────────────────────────────

  test('assertCanAddBoat ne throw pas quand sous la limite', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()

    const svc = await app.container.make(QuotaService)
    await assert.doesNotReject(() => svc.assertCanAddBoat(org))
  })

  test('assertCanAddBoat throw QuotaExceededError quand limite atteinte', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    // starter: maxBoats = 2
    await BoatFactory.merge({ organizationId: org.id }).createMany(2)

    const svc = await app.container.make(QuotaService)
    await assert.rejects(() => svc.assertCanAddBoat(org), QuotaExceededError)
  })

  test('assertCanAddBoat QuotaExceededError a la bonne feature et upgradeTo', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    await BoatFactory.merge({ organizationId: org.id }).createMany(2)

    const svc = await app.container.make(QuotaService)
    let error: QuotaExceededError | undefined
    try {
      await svc.assertCanAddBoat(org)
    } catch (err) {
      error = err as QuotaExceededError
    }

    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error!.feature, 'boats')
    assert.equal(error!.upgradeTo, 'pro')
  })

  test('extra_boats add-on lifts the boat quota beyond the Pro plan', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()
    // Pro = 8 bateaux ; on en crée 8 → limite du plan atteinte.
    await BoatFactory.merge({ organizationId: org.id }).createMany(8)

    const svc = await app.container.make(QuotaService)
    assert.isFalse(await svc.canAddBoat(org))

    // Ajout de 2 bateaux supplémentaires (add-on) → quota effectif = 10.
    const moduleSvc = await app.container.make(OrganizationModuleService)
    await moduleSvc.setAddonQuantity(org.id, 'extra_boats', 2, { source: 'granted' })

    assert.isTrue(await svc.canAddBoat(org))
    await assert.doesNotReject(() => svc.assertCanAddBoat(org))
  })

  // ── canAddMember ─────────────────────────────────────────────────────────

  test('canAddMember retourne true quand sous la limite du plan', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    // starter: maxMembers = 1, aucun membre → sous la limite

    const svc = await app.container.make(QuotaService)
    const result = await svc.canAddMember(org)

    assert.isTrue(result)
  })

  test('canAddMember retourne false quand la limite est atteinte', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const user = await UserFactory.with('organization').create()
    // starter: maxMembers = 1, on crée 1 membership → limite atteinte
    await OrganizationMembershipFactory.merge({
      organizationId: org.id,
      userId: user.id,
    }).create()

    const svc = await app.container.make(QuotaService)
    const result = await svc.canAddMember(org)

    assert.isFalse(result)
  })

  // ── assertCanAddMember ───────────────────────────────────────────────────

  test('assertCanAddMember ne throw pas quand sous la limite', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()

    const svc = await app.container.make(QuotaService)
    await assert.doesNotReject(() => svc.assertCanAddMember(org))
  })

  test('assertCanAddMember throw QuotaExceededError quand limite atteinte', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const user = await UserFactory.with('organization').create()
    // starter: maxMembers = 1
    await OrganizationMembershipFactory.merge({
      organizationId: org.id,
      userId: user.id,
    }).create()

    const svc = await app.container.make(QuotaService)
    await assert.rejects(() => svc.assertCanAddMember(org), QuotaExceededError)
  })

  test('assertCanAddMember QuotaExceededError a la bonne feature', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const user = await UserFactory.with('organization').create()
    await OrganizationMembershipFactory.merge({
      organizationId: org.id,
      userId: user.id,
    }).create()

    const svc = await app.container.make(QuotaService)
    let error: QuotaExceededError | undefined
    try {
      await svc.assertCanAddMember(org)
    } catch (err) {
      error = err as QuotaExceededError
    }

    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error!.feature, 'members')
    assert.equal(error!.upgradeTo, 'pro')
  })

  // ── assertCanUseAI ───────────────────────────────────────────────────────

  test('assertCanUseAI throw pour le plan starter', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    assert.throws(() => svc.assertCanUseAI(org), QuotaExceededError)
  })

  test('assertCanUseAI ne throw pas pour le plan pro', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).make()

    const svc = await app.container.make(QuotaService)
    assert.doesNotThrow(() => svc.assertCanUseAI(org))
  })

  test('assertCanUseAI ne throw pas pour le plan enterprise', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).make()

    const svc = await app.container.make(QuotaService)
    assert.doesNotThrow(() => svc.assertCanUseAI(org))
  })

  // ── assertCanExport ──────────────────────────────────────────────────────

  test('assertCanExport throw pour le plan starter', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    assert.throws(() => svc.assertCanExport(org), QuotaExceededError)
  })

  test('assertCanExport ne throw pas pour le plan pro', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).make()

    const svc = await app.container.make(QuotaService)
    assert.doesNotThrow(() => svc.assertCanExport(org))
  })

  test('assertCanExport QuotaExceededError a la bonne feature', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    let error: QuotaExceededError | undefined
    try {
      svc.assertCanExport(org)
    } catch (err) {
      error = err as QuotaExceededError
    }

    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error!.feature, 'export')
    assert.equal(error!.upgradeTo, 'pro')
  })

  // ── canImport / assertCanImport (#715, #872) ─────────────────────────────

  // Un palier par type (`CSV_IMPORT_PLAN_FLAGS`) : l'historique d'entretien en
  // Entreprise, les dépenses dès Pro, la flotte dès Starter, les clients avec
  // le CRM. Sans type, `canImport` dit « au moins un ». Lu sur les quotas
  // effectifs : les organisations sont persistées pour leurs modules.
  test('importableTypes suit le plan : flotte en starter, + dépenses en pro, tout en enterprise', async ({
    assert,
  }) => {
    const svc = await app.container.make(QuotaService)

    assert.deepEqual(
      await svc.importableTypes(await OrganizationFactory.merge({ plan: 'starter' }).create()),
      ['boats']
    )
    assert.deepEqual(
      await svc.importableTypes(await OrganizationFactory.merge({ plan: 'pro' }).create()),
      ['expenses', 'boats']
    )
    assert.deepEqual(
      await svc.importableTypes(await OrganizationFactory.merge({ plan: 'enterprise' }).create()),
      ['maintenance', 'expenses', 'boats', 'clients']
    )
  })

  test("le module crm_invoicing ouvre l'import de clients à un Pro", async ({ assert }) => {
    const svc = await app.container.make(QuotaService)
    const modules = await app.container.make(OrganizationModuleService)
    const pro = await OrganizationFactory.merge({ plan: 'pro' }).create()

    assert.isFalse(await svc.canImport(pro, 'clients'))
    await modules.grantModule(pro.id, 'crm_invoicing')
    const reloaded = await Organization.findOrFail(pro.id)
    assert.isTrue(await svc.canImport(reloaded, 'clients'))
  })

  test('canImport sans type est vrai dès starter (import de la flotte)', async ({ assert }) => {
    const svc = await app.container.make(QuotaService)

    assert.isTrue(
      await svc.canImport(await OrganizationFactory.merge({ plan: 'starter' }).create())
    )
    assert.isTrue(await svc.canImport(await OrganizationFactory.merge({ plan: 'pro' }).create()))
    assert.isTrue(
      await svc.canImport(await OrganizationFactory.merge({ plan: 'enterprise' }).create())
    )
  })

  test('canImport par type : maintenance en enterprise seul, expenses dès pro', async ({
    assert,
  }) => {
    const svc = await app.container.make(QuotaService)
    const starter = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const pro = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const enterprise = await OrganizationFactory.merge({ plan: 'enterprise' }).create()

    assert.isFalse(await svc.canImport(starter, 'maintenance'))
    assert.isFalse(await svc.canImport(pro, 'maintenance'))
    assert.isTrue(await svc.canImport(enterprise, 'maintenance'))

    assert.isFalse(await svc.canImport(starter, 'expenses'))
    assert.isTrue(await svc.canImport(pro, 'expenses'))
    assert.isTrue(await svc.canImport(enterprise, 'expenses'))

    assert.isTrue(await svc.canImport(starter, 'boats'))
    assert.isFalse(await svc.canImport(starter, 'clients'))
  })

  test("assertCanImport('maintenance') throw en pro, avec l'upsell vers enterprise", async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()

    const svc = await app.container.make(QuotaService)
    const error = await svc.assertCanImport(org, 'maintenance').catch((e: unknown) => e)

    assert.instanceOf(error, QuotaExceededError)
    assert.equal((error as QuotaExceededError).feature, 'import')
    assert.equal((error as QuotaExceededError).upgradeTo, 'enterprise')
    await svc.assertCanImport(org, 'expenses')
    await svc.assertCanImport(org)
  })

  test("assertCanImport('expenses') throw en starter avec la feature dédiée, upsell vers pro", async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()

    const svc = await app.container.make(QuotaService)
    const error = await svc.assertCanImport(org, 'expenses').catch((e: unknown) => e)

    assert.instanceOf(error, QuotaExceededError)
    assert.equal((error as QuotaExceededError).feature, 'import_expenses')
    assert.equal((error as QuotaExceededError).upgradeTo, 'pro')
  })

  test("assertCanImport('clients') throw sans CRM avec la feature clients", async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).create()

    const svc = await app.container.make(QuotaService)
    const error = await svc.assertCanImport(org, 'clients').catch((e: unknown) => e)

    assert.instanceOf(error, QuotaExceededError)
    assert.equal((error as QuotaExceededError).feature, 'clients')
  })

  test('assertCanImport passe en enterprise', async () => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).create()

    const svc = await app.container.make(QuotaService)
    await svc.assertCanImport(org)
  })

  // ── boatImportOverflow / assertCanAddBoats (#872) ────────────────────────

  test('boatImportOverflow donne la place restante quand le fichier dépasse le plafond', async ({
    assert,
  }) => {
    const svc = await app.container.make(QuotaService)
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    await BoatFactory.merge({ organizationId: org.id }).create()

    assert.isNull(await svc.boatImportOverflow(org, 1))
    assert.deepEqual(await svc.boatImportOverflow(org, 3), { limit: 2, current: 1, remaining: 1 })

    const error = await svc.assertCanAddBoats(org, 2).catch((e: unknown) => e)
    assert.instanceOf(error, QuotaExceededError)
    assert.equal((error as QuotaExceededError).feature, 'boats')
  })

  test('assertCanAddBoats rend le compte réel d’une organisation déjà au-delà du plafond', async ({
    assert,
  }) => {
    const svc = await app.container.make(QuotaService)
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    await BoatFactory.merge({ organizationId: org.id }).createMany(4)

    const error = (await svc
      .assertCanAddBoats(org, 1)
      .catch((e: unknown) => e)) as QuotaExceededError
    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error.current, 4)
    assert.equal(error.limit, 2)
    assert.isTrue(error.alreadyOverLimit)
  })

  test('boatImportOverflow ne borne rien en enterprise', async ({ assert }) => {
    const svc = await app.container.make(QuotaService)
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).create()
    assert.isNull(await svc.boatImportOverflow(org, 5000))
  })

  // ── canManagePorts / assertCanManagePorts (#604) ─────────────────────────

  test('canManagePorts retourne false pour le plan starter', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    assert.isFalse(svc.canManagePorts(org))
  })

  test('canManagePorts retourne false pour le plan pro', async ({ assert }) => {
    const pro = await OrganizationFactory.merge({ plan: 'pro' }).make()

    const svc = await app.container.make(QuotaService)
    assert.isFalse(svc.canManagePorts(pro))
  })

  test('canManagePorts retourne true pour le plan enterprise', async ({ assert }) => {
    const enterprise = await OrganizationFactory.merge({ plan: 'enterprise' }).make()

    const svc = await app.container.make(QuotaService)
    assert.isTrue(svc.canManagePorts(enterprise))
  })

  test('assertCanManagePorts throw pour le plan starter', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    assert.throws(() => svc.assertCanManagePorts(org), QuotaExceededError)
  })

  test('assertCanManagePorts throw pour le plan pro avec un upsell Entreprise', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro' }).make()

    const svc = await app.container.make(QuotaService)
    let error: QuotaExceededError | undefined
    try {
      svc.assertCanManagePorts(org)
    } catch (err) {
      error = err as QuotaExceededError
    }

    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error!.feature, 'ports')
    assert.equal(error!.upgradeTo, 'enterprise')
  })

  test('assertCanManagePorts ne throw pas pour le plan enterprise', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise' }).make()

    const svc = await app.container.make(QuotaService)
    assert.doesNotThrow(() => svc.assertCanManagePorts(org))
  })

  test('assertCanManagePorts QuotaExceededError a la bonne feature', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter' }).make()

    const svc = await app.container.make(QuotaService)
    let error: QuotaExceededError | undefined
    try {
      svc.assertCanManagePorts(org)
    } catch (err) {
      error = err as QuotaExceededError
    }

    assert.instanceOf(error, QuotaExceededError)
    assert.equal(error!.feature, 'ports')
    assert.equal(error!.upgradeTo, 'pro')
  })

  // ── garde de profil : organisation « particulier » ────────────────────────

  test('canManagePorts retourne false pour un profil particulier, quel que soit le plan', async ({
    assert,
  }) => {
    const pro = await OrganizationFactory.merge({ plan: 'pro', type: 'private' }).make()
    const enterprise = await OrganizationFactory.merge({
      plan: 'enterprise',
      type: 'private',
    }).make()

    const svc = await app.container.make(QuotaService)
    assert.isFalse(svc.canManagePorts(pro))
    assert.isFalse(svc.canManagePorts(enterprise))
  })

  test('canManagePorts reste true pour un profil professionnel ou non renseigné', async ({
    assert,
  }) => {
    const marina = await OrganizationFactory.merge({ plan: 'enterprise', type: 'marina' }).make()
    const undeclared = await OrganizationFactory.merge({ plan: 'enterprise', type: null }).make()

    const svc = await app.container.make(QuotaService)
    assert.isTrue(svc.canManagePorts(marina))
    assert.isTrue(svc.canManagePorts(undeclared))
  })

  test('assertCanManagePorts distingue le refus de profil du refus de plan', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro', type: 'private' }).make()

    const svc = await app.container.make(QuotaService)
    let error: unknown
    try {
      svc.assertCanManagePorts(org)
    } catch (err) {
      error = err
    }

    // L'upsell de `QuotaExceededError` mentirait : aucun plan n'ouvre les ports
    // à un particulier.
    assert.instanceOf(error, PortsUnavailableForPrivateProfileError)
    assert.notInstanceOf(error, QuotaExceededError)
  })

  test('assertCanManagePorts privilégie le refus de profil même en plan starter', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'starter', type: 'private' }).make()

    const svc = await app.container.make(QuotaService)
    assert.throws(() => svc.assertCanManagePorts(org), PortsUnavailableForPrivateProfileError)
  })

  test('assertCanManagePorts ne throw pas pour un plan enterprise au profil marina', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.merge({ plan: 'enterprise', type: 'marina' }).make()

    const svc = await app.container.make(QuotaService)
    assert.doesNotThrow(() => svc.assertCanManagePorts(org))
  })

  test('getEffectiveQuotas coupe les ports pour un profil particulier', async ({ assert }) => {
    const org = await OrganizationFactory.merge({ plan: 'pro', type: 'private' }).create()

    const svc = await app.container.make(OrganizationModuleService)
    const quotas = await svc.getEffectiveQuotas(org)

    assert.isFalse(quotas.canManagePorts)
    // Les autres capacités du plan restent celles du tier.
    assert.isTrue(quotas.canUseAI)
    assert.isTrue(quotas.canExport)
  })
})
