import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import ExcelJS from 'exceljs'
import { truncateDb } from '#tests/utils/db'
import AuditLog from '#models/audit_log'
import Boat from '#models/boat'
import BoatBrand from '#models/boat_brand'
import Client from '#models/client'
import OrganizationMembership from '#models/organization_membership'
import PendingImport from '#models/pending_import'
import type User from '#models/user'
import ImportTemplateService from '#services/import_template_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { ClientFactory } from '#database/factories/client_factory'
import type { BoatImportRow, ClientImportRow } from '#shared/types/csv'
import {
  createAdminUser,
  createEnterpriseAdminUser,
  createMechanicUser,
  createMemberUser,
} from '#tests/functional/helpers'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import BoatImportService from '#services/boat_import_service'
import CsvImportQueueService from '#services/csv_import_queue_service'
import { QuotaExceededError } from '#exceptions/quota_errors'

/**
 * Import de la flotte (#872) depuis `/settings/import` : bateaux (dès
 * Starter, plafond `maxBoats` vérifié avant la confirmation) et clients (CRM).
 * Contrairement à la maintenance et aux dépenses, ces types s'écrivent sur
 * l'organisation : pas de `boatId`.
 */

const BOATS_CSV = `Nom;Marque;Modèle;Année;Longueur;Immatriculation;Port d'attache
Albatros;BENETEAU;Oceanis 40.1;2019;12,1;SM 123456;La Trinité
Mistral;Chantier Inconnu;Proto;2001;9.5;;Lorient
`

const CLIENTS_CSV = `Prénom;Nom;E-mail;Téléphone;Consentement RGPD
Camille;Martin;camille@example.com;06 12 34 56 78;oui
Alex;Durand;;+33 7 00 00 00 01;
`

async function previewFleet(
  client: ApiClient,
  user: User,
  type: 'boats' | 'clients',
  content: string | Buffer,
  filename = `${type}.csv`
) {
  return client
    .post('/settings/import/preview')
    .loginAs(user)
    .fields({ type })
    .file('file', Buffer.isBuffer(content) ? content : Buffer.from(content), {
      filename,
      contentType: filename.endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv',
    })
    .redirects(0)
}

test.group('Import de flotte — bateaux', (group) => {
  group.each.setup(() => truncateDb())

  test('l’aperçu valide les lignes, rapproche la marque du catalogue et ne demande pas de bateau', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await BoatBrand.create({
      slug: 'beneteau',
      name: 'Bénéteau',
      country: 'FR',
      categories: ['sailboat_monohull'],
      aliases: ['Chantiers Bénéteau'],
    })

    const response = await previewFleet(client, user, 'boats', BOATS_CSV)

    response.assertStatus(302)
    response.assertHeader('location', '/settings/import')
    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.equal(pending.type, 'boats')
    assert.isNull(pending.boatId)
    const rows = pending.rows as BoatImportRow[]
    assert.lengthOf(rows, 2)
    assert.deepEqual(rows[0], {
      name: 'Albatros',
      manufacturer: 'Bénéteau',
      model: 'Oceanis 40.1',
      yearBuilt: 2019,
      lengthM: 12.1,
      registrationNumber: 'SM 123456',
      hullIdentificationNumber: null,
      homePort: 'La Trinité',
    })
    // Hors catalogue : la saisie est gardée telle quelle.
    assert.equal(rows[1].manufacturer, 'Chantier Inconnu')
  })

  test('l’aperçu se rend avec le nom du type à la place du bateau', async ({ client }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client
      .post('/settings/import/preview')
      .loginAs(user)
      .withInertia()
      .fields({ type: 'boats' })
      .file('file', Buffer.from(BOATS_CSV), { filename: 'flotte.csv', contentType: 'text/csv' })

    response.assertStatus(200)
    response.assertInertiaPropsContains({
      preview: { type: 'boats', boatId: null, boatName: null, totalRows: 2, validRows: 2 },
    })
  })

  test('une ligne invalide est signalée, une immatriculation déjà prise est un doublon', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await BoatFactory.merge({
      organizationId: user.organizationId!,
      name: 'Existant',
      registrationNumber: 'SM 123456',
    }).create()

    const csv = `name;registration_number;year_built;length_m
Albatros;sm 123456;2019;12
X;;1700;abc
Neuf;;;
neuf;;;
`
    await previewFleet(client, user, 'boats', csv)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    // Albatros : immatriculation déjà dans la flotte (casse ignorée) ; « neuf »
    // répète « Neuf » ; « X » est en erreur (nom trop court, année, longueur).
    assert.deepEqual(
      (pending.rows as BoatImportRow[]).map((row) => row.name),
      ['Neuf']
    )
  })

  test('un bateau d’une autre organisation n’est pas un doublon (cloisonnement)', async ({
    client,
    assert,
  }) => {
    const other = await createEnterpriseAdminUser()
    await BoatFactory.merge({
      organizationId: other.organizationId!,
      name: 'Albatros',
      registrationNumber: 'SM 123456',
    }).create()
    const user = await createEnterpriseAdminUser()

    await previewFleet(client, user, 'boats', BOATS_CSV)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.lengthOf(pending.rows, 2)
  })

  test('confirmer crée les bateaux dans l’organisation et journalise import.run', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const other = await createEnterpriseAdminUser()
    await previewFleet(client, user, 'boats', BOATS_CSV)
    const pending = await PendingImport.findByOrFail('userId', user.id)

    const response = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'boats' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/settings/import')
    const boats = await Boat.query().where('organizationId', user.organizationId!).orderBy('name')
    assert.deepEqual(
      boats.map((boat) => boat.name),
      ['Albatros', 'Mistral']
    )
    assert.lengthOf(await Boat.query().where('organizationId', other.organizationId!), 0)
    assert.isNull(await PendingImport.find(pending.id))

    const audit = await AuditLog.query()
      .where('organizationId', user.organizationId!)
      .where('action', 'import.run')
      .firstOrFail()
    assert.deepEqual(audit.metadata, { type: 'boats', rows: 2 })
  })

  test('starter : l’import est ouvert, mais le plafond de bateaux refuse l’aperçu', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('starter')
    await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const csv = `name\nUn\nDeux\nTrois\n`
    const response = await previewFleet(client, user, 'boats', csv)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      '3 boats in the file, but your plan only allows 1 more (limit 2). Remove rows or upgrade your plan.'
    )
    response.assertFlashMessage('errorAction', '/settings/billing')
    assert.isNull(await PendingImport.findBy('userId', user.id))
  })

  test('starter : un bateau qui tient dans le plafond s’importe', async ({ client, assert }) => {
    const user = await createAdminUser('starter')
    await previewFleet(client, user, 'boats', `name\nPremier\n`)
    const pending = await PendingImport.findByOrFail('userId', user.id)

    await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'boats' })
      .redirects(0)

    assert.lengthOf(await Boat.query().where('organizationId', user.organizationId!), 1)
  })

  test('le plafond se revérifie au confirm si la flotte a grossi entre-temps', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('starter')
    await previewFleet(client, user, 'boats', `name\nUn\nDeux\n`)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'boats' })
      .redirects(0)

    response.assertStatus(302)
    assert.lengthOf(await Boat.query().where('organizationId', user.organizationId!), 1)
    assert.isNotNull(await PendingImport.find(pending.id))
  })

  test('un classeur xlsx est accepté', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Flotte')
    sheet.addRow(['Nom', 'Année', 'Longueur'])
    sheet.addRow(['Albatros', 2019, 12.1])
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

    await previewFleet(client, user, 'boats', buffer, 'flotte.xlsx')

    const pending = await PendingImport.findByOrFail('userId', user.id)
    const [row] = pending.rows as BoatImportRow[]
    assert.equal(row.yearBuilt, 2019)
    assert.equal(row.lengthM, 12.1)
  })

  test('refusé à un membre non admin', async ({ client, assert }) => {
    const admin = await createEnterpriseAdminUser()
    const member = await createMemberUser(admin.organizationId!)

    const response = await previewFleet(client, member, 'boats', BOATS_CSV)

    response.assertStatus(302)
    assert.isNull(await PendingImport.findBy('userId', member.id))
  })

  test('un import de maintenance exige toujours un bateau', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client
      .post('/settings/import/preview')
      .loginAs(user)
      .fields({ type: 'maintenance' })
      .file('file', Buffer.from('date;title;subject\n2026-01-01;Vidange;engine\n'), {
        filename: 'maintenance.csv',
        contentType: 'text/csv',
      })
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await PendingImport.findBy('userId', user.id))
  })
})

test.group('Import de flotte — clients', (group) => {
  group.each.setup(() => truncateDb())

  test('aperçu puis confirmation : clients créés, consentement explicite horodaté', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await previewFleet(client, user, 'clients', CLIENTS_CSV)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.lengthOf(pending.rows as ClientImportRow[], 2)

    await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'clients' })
      .redirects(0)

    const clients = await Client.query()
      .where('organizationId', user.organizationId!)
      .orderBy('firstName')
    assert.deepEqual(
      clients.map((c) => [c.firstName, c.lastName, c.gdprConsentAt !== null]),
      [
        ['Alex', 'Durand', false],
        ['Camille', 'Martin', true],
      ]
    )

    const audit = await AuditLog.query()
      .where('organizationId', user.organizationId!)
      .where('action', 'import.run')
      .firstOrFail()
    assert.deepEqual(audit.metadata, { type: 'clients', rows: 2, withConsent: 1 })
  })

  test('doublons par e-mail ou téléphone, dans l’organisation seulement', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const other = await createEnterpriseAdminUser()
    await ClientFactory.merge({
      organizationId: user.organizationId!,
      email: 'CAMILLE@example.com',
      phone: null,
    }).create()
    await ClientFactory.merge({
      organizationId: other.organizationId!,
      email: null,
      phone: '07 00 00 00 01',
    }).create()

    await previewFleet(client, user, 'clients', CLIENTS_CSV)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    // Camille : e-mail déjà connu (casse ignorée). Alex : son téléphone n'est
    // connu que d'une autre organisation — pas un doublon ici.
    assert.deepEqual(
      (pending.rows as ClientImportRow[]).map((row) => row.firstName),
      ['Alex']
    )
  })

  test('un consentement ambigu ou un e-mail invalide est une erreur de ligne', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const csv = `first_name;last_name;email;gdpr_consent
Camille;Martin;pas-un-email;oui
Alex;Durand;;peut-être
`
    await previewFleet(client, user, 'clients', csv)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.lengthOf(pending.rows, 0)
  })

  test('refusé sans CRM (pro sans module), avec le message du CRM', async ({ client, assert }) => {
    const user = await createAdminUser('pro')

    const response = await previewFleet(client, user, 'clients', CLIENTS_CSV)

    response.assertStatus(302)
    response.assertFlashMessage('errorAction', '/settings/billing')
    assert.isNull(await PendingImport.findBy('userId', user.id))
  })
})

test.group('Import — modèles xlsx', (group) => {
  group.each.setup(() => truncateDb())

  test('chaque modèle FR et EN repasse l’aperçu sans erreur', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const service = new ImportTemplateService()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    for (const locale of ['fr', 'en'] as const) {
      for (const type of ['maintenance', 'expenses', 'boats', 'clients'] as const) {
        await PendingImport.query().where('userId', user.id).delete()
        await Boat.query().whereNot('id', boat.id).delete()
        await Client.query().delete()
        await client
          .post('/settings/import/preview')
          .loginAs(user)
          .fields({ type, boatId: String(boat.id) })
          .file('file', await service.build(type, locale), {
            filename: `${type}.xlsx`,
            contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          })
          .redirects(0)
        const pending = await PendingImport.findByOrFail('userId', user.id)
        assert.lengthOf(pending.rows, 1, `${type}/${locale}`)
      }
    }
  })
})

test.group('Import — téléchargement des modèles', (group) => {
  group.each.setup(() => truncateDb())

  test('le modèle des bateaux est un classeur relisible par l’import', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('starter')

    const response = await client
      .get('/settings/import/template/boats')
      .loginAs(user)
      .header('Accept-Language', 'fr')

    response.assertStatus(200)
    response.assertHeader(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    assert.include(response.header('content-disposition'), 'fleetai-import-boats.xlsx')

    // Le modèle renvoyé tel quel passe l'aperçu : ses en-têtes sont des alias.
    const template = await new ImportTemplateService().build('boats', 'fr')
    const preview = await previewFleet(client, user, 'boats', template, 'modele.xlsx')
    preview.assertStatus(302)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.lengthOf(pending.rows, 1)
  })

  test('les colonnes texte des modèles de flotte sont au format Texte', async ({ assert }) => {
    const service = new ImportTemplateService()
    const load = async (buffer: Buffer) => {
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer)
      return workbook.worksheets[0]
    }

    // Téléphone : sans format Texte, Excel lit 0612345678 comme 612345678.
    const clients = await load(await service.build('clients', 'fr'))
    assert.equal(clients.getColumn(4).numFmt, '@')

    // Bateaux : immatriculation et HIN en texte, l'année reste un nombre.
    const boats = await load(await service.build('boats', 'fr'))
    assert.equal(boats.getColumn(6).numFmt, '@')
    assert.equal(boats.getColumn(7).numFmt, '@')
    assert.notEqual(boats.getColumn(4).numFmt, '@')

    // Dépenses : format Standard inchangé, dates et montants restent des valeurs Excel.
    const expenses = await load(await service.build('expenses', 'fr'))
    assert.notEqual(expenses.getColumn(1).numFmt, '@')
  })

  test('le modèle d’un type fermé par le plan est refusé', async ({ client }) => {
    const user = await createAdminUser('starter')

    const response = await client
      .get('/settings/import/template/clients')
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
  })

  test('un type inconnu ne correspond à aucune route', async ({ client }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client.get('/settings/import/template/unknown').loginAs(user)

    response.assertStatus(404)
  })
})

test.group('Import de flotte — garde-fous de confirmation (revue #872)', (group) => {
  group.each.setup(() => truncateDb())

  test('changer d’organisation entre l’aperçu et la confirmation annule l’import', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const originalOrgId = user.organizationId!
    await previewFleet(client, user, 'boats', BOATS_CSV)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.equal(pending.organizationId, originalOrgId)

    // Le demandeur rejoint une autre organisation, où il est admin aussi :
    // seul le changement d'organisation peut l'arrêter.
    const other = await createEnterpriseAdminUser()
    await OrganizationMembership.create({
      userId: user.id,
      organizationId: other.organizationId!,
      role: 'admin',
    })
    user.organizationId = other.organizationId
    await user.save()

    const response = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'boats' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'You changed organization since the preview: nothing was imported. Run a new preview in your current organization.'
    )
    assert.lengthOf(await Boat.query().where('organizationId', other.organizationId!), 0)
    assert.lengthOf(await Boat.query().where('organizationId', originalOrgId), 0)
    assert.isNull(await PendingImport.find(pending.id))
  })

  test('le job refuse un import dont le demandeur a changé d’organisation', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const originalOrgId = user.organizationId!
    const other = await createEnterpriseAdminUser()
    const pending = await PendingImport.create({
      userId: user.id,
      organizationId: originalOrgId,
      boatId: null,
      type: 'clients',
      rows: [
        {
          firstName: 'Camille',
          lastName: 'Martin',
          email: null,
          phone: null,
          address: null,
          notes: null,
          gdprConsent: false,
        },
      ],
      status: 'queued',
      queuedAt: DateTime.now(),
    })
    user.organizationId = other.organizationId
    await user.save()

    const service = await app.container.make(CsvImportQueueService)
    const error = await service.process(pending.id)

    assert.isNotNull(error)
    assert.lengthOf(await Client.query().where('organizationId', other.organizationId!), 0)
    assert.lengthOf(await Client.query().where('organizationId', originalOrgId), 0)
  })

  test('un nom mis en corbeille entre l’aperçu et la confirmation bloque l’import', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await previewFleet(client, user, 'boats', `name\nAlbatros\n`)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    await BoatFactory.merge({
      organizationId: user.organizationId!,
      name: 'albatros',
      deletedAt: DateTime.now(),
    }).create()

    const response = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'boats' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'A boat in the file now conflicts with your fleet (name or registration already taken, trash included). Nothing was imported: run a new preview.'
    )
    assert.lengthOf(await Boat.query().where('organizationId', user.organizationId!), 0)
  })

  test('le plafond est recompté sous verrou par importRows, même sans pré-contrôle', async ({
    assert,
  }) => {
    const user = await createAdminUser('starter')
    const service = await app.container.make(BoatImportService)
    const row = (name: string) => ({
      name,
      manufacturer: null,
      model: null,
      yearBuilt: null,
      lengthM: null,
      registrationNumber: null,
      hullIdentificationNumber: null,
      homePort: null,
    })

    const error = await service
      .importRows({ organizationId: user.organizationId!, userId: user.id, boatId: null }, [
        row('Un'),
        row('Deux'),
        row('Trois'),
      ])
      .catch((e: unknown) => e)

    assert.instanceOf(error, QuotaExceededError)
    assert.lengthOf(await Boat.query().where('organizationId', user.organizationId!), 0)
  })

  test('un alias du catalogue est reconnu', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    await BoatBrand.create({
      slug: 'beneteau',
      name: 'Bénéteau',
      country: 'FR',
      categories: ['sailboat_monohull'],
      aliases: ['Chantiers Bénéteau'],
    })

    await previewFleet(client, user, 'boats', `name;marque\nAlbatros;CHANTIERS BENETEAU\n`)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.equal((pending.rows as BoatImportRow[])[0].manufacturer, 'Bénéteau')
  })

  test('un mécanicien Starter est refusé par le rôle, sans upsell vers la facturation', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser('starter')
    const mechanic = await createMechanicUser(admin.organizationId!)

    const response = await previewFleet(client, mechanic, 'boats', BOATS_CSV)

    response.assertStatus(302)
    assert.notEqual(response.header('location'), '/settings/billing')
    assert.isNull(await PendingImport.findBy('userId', mechanic.id))
  })
})
