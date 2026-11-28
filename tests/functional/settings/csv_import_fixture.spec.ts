import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import BoatMaintenancePart from '#models/boat_maintenance_part'
import Notification from '#models/notification'
import PendingImport from '#models/pending_import'
import { BoatFactory } from '#database/factories/boat_factory'
import { CSV_IMPORT_ASYNC_THRESHOLD } from '#shared/constants/csv_import'
import type { CsvImportPreviewData } from '#shared/types/csv'
import { truncateDb } from '#tests/utils/db'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'

/**
 * Import d'un **vrai fichier** d'historique d'entretien, de l'upload à la
 * notification (#934).
 *
 * Les autres specs construisent leur CSV en chaîne, ligne identique répétée.
 * `tests/fixtures/csv/maintenance_history_large.csv` ressemble à un export
 * Excel FR : BOM UTF-8, fins de ligne CRLF, en-têtes en casse mixte, accents
 * et apostrophe typographique, coûts `150` / `1234,56` / `89.90`, une note
 * entre guillemets qui contient un `;` et des guillemets doublés, les dix
 * sujets, des légendes moteur et voile. 520 lignes : 514 valides — au-delà de
 * `CSV_IMPORT_ASYNC_THRESHOLD`, donc par le job — et 6 invalides, une par
 * règle de validation.
 *
 * Les chiffres attendus sont figés ici, pas recalculés depuis le fichier :
 * un test qui relit la fixture pour savoir quoi attendre validerait n'importe
 * quel parseur.
 */

const FIXTURE = new URL('../../fixtures/csv/maintenance_history_large.csv', import.meta.url)

const TOTAL_ROWS = 520
const VALID_ROWS = 514
const INVALID_ROWS = 6
/** Lignes valides dont la colonne `cost` est remplie (4 sur 6 du cycle). */
const ROWS_WITH_COST = 343

test.group('Import CSV — fichier réaliste de bout en bout', (group) => {
  group.each.setup(() => truncateDb())

  test('aperçu, confirmation en arrière-plan, données et notification', async ({
    client,
    assert,
  }) => {
    assert.isAbove(VALID_ROWS, CSV_IMPORT_ASYNC_THRESHOLD, 'la fixture doit franchir le seuil')

    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const file = await readFile(FIXTURE)

    // --- Aperçu : chaque ligne est lue et validée, rien n'est écrit.
    const preview = await client
      .post('/settings/import/preview')
      .loginAs(user)
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .file('file', file, { filename: 'historique.csv', contentType: 'text/csv' })
      .redirects(0)

    preview.assertStatus(302)
    const previewData = JSON.parse(
      preview.flashMessages().importPreview as string
    ) as CsvImportPreviewData
    assert.equal(previewData.totalRows, TOTAL_ROWS)
    assert.equal(previewData.validRows, VALID_ROWS)
    assert.equal(previewData.invalidRows, INVALID_ROWS)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)

    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.lengthOf(pending.rows, VALID_ROWS)

    // --- Confirmation : au-delà du seuil, le job joue l'import (file `sync`
    // en test, donc pendant la requête).
    const confirm = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .redirects(0)

    confirm.assertFlashMessage(
      'success',
      `${VALID_ROWS} rows are being imported in the background. You will be notified when it is done.`
    )
    assert.lengthOf(await PendingImport.all(), 0)

    // --- Données : toutes les lignes valides, aucune invalide.
    const events = await BoatMaintenanceEvent.query().where('boatId', boat.id)
    assert.lengthOf(events, VALID_ROWS)
    assert.notExists(events.find((e) => e.title === 'Date impossible'))
    assert.notExists(events.find((e) => e.title === 'Coût illisible'))

    const subjects = new Set(events.map((e) => e.subject))
    assert.sameMembers(
      [...subjects],
      ['boat', 'hull', 'engine', 'sail', 'rig', 'electrical', 'plumbing', 'safety', 'deck', 'other']
    )

    const parts = await BoatMaintenancePart.query().whereIn(
      'maintenanceEventId',
      events.map((e) => e.id)
    )
    assert.lengthOf(parts, ROWS_WITH_COST)

    // Ligne 4 du fichier : moteur, légende, coût à virgule décimale.
    const engineEvent = events.find((e) => e.title === 'Vidange moteur n°3')!
    assert.equal(engineEvent.subject, 'engine')
    assert.equal(engineEvent.engineCaption, 'Hors-bord annexe')
    assert.equal(engineEvent.performedAt.toISODate(), '2024-03-03')
    const enginePart = parts.find((p) => p.maintenanceEventId === engineEvent.id)!
    assert.equal(Number(enginePart.unitPrice), 1234.56)

    // Ligne 5 : voile, coût à point décimal.
    const sailEvent = events.find((e) => e.title === 'Révision voile n°4')!
    assert.equal(sailEvent.sailCaption, 'Grand-voile')
    const sailPart = parts.find((p) => p.maintenanceEventId === sailEvent.id)!
    assert.equal(Number(sailPart.unitPrice), 89.9)

    // Ligne 9 : note entre guillemets, `;` et guillemets doublés conservés.
    const quoted = events.find((e) => e.title === 'Contrôle radeau de survie n°8')!
    assert.equal(quoted.notes, 'Fuite; joint changé et "testé"')

    // Ligne 2 : apostrophe typographique, sans coût donc sans pièce.
    const firstEvent = events.find((e) => e.title === 'Visite annuelle n°1')!
    assert.equal(firstEvent.notes, 'Pièces d’origine, à surveiller')
    assert.notExists(parts.find((p) => p.maintenanceEventId === firstEvent.id))

    // --- Notification de fin au demandeur.
    const notifications = await Notification.query()
      .where('userId', user.id)
      .whereLike('type', 'import.%')
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].type, 'import.completed')
  })
})
