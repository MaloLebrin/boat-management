import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatDocument from '#models/boat_document'
import Media from '#models/media'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  acceptNextConfirm,
  fieldByLabel,
  mainButton,
  mainRow,
  readDownload,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Documents du bateau', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreCloudinary())

  test('déposer un PDF, le télécharger puis le supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const cloud = swapFakeCloudinary()
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=documents`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ Add documents').first().click()
    await page
      .getByRole('dialog')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'manual.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 manual'),
      })
    await submitDialog(page, 'Upload')

    const row = page.getByRole('main').getByRole('listitem')
    await row.waitFor()
    const media = await Media.query()
      .where('entityType', 'boat')
      .where('entityId', boat.id)
      .firstOrFail()
    assert.equal(media.kind, 'document')

    const downloading = page.waitForEvent('download')
    await row.getByRole('link').click()
    const content = await readDownload(downloading)
    assert.equal(content, '%PDF-1.4 fake')
    assert.equal(cloud.downloaded[0].publicId, media.cloudinaryPublicId)

    acceptNextConfirm(page)
    await row.getByRole('button', { name: 'Delete document' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await Media.find(media.id))
    assert.deepEqual(cloud.deletedPublicIds, [media.cloudinaryPublicId])
  })

  test('enregistrer, renouveler puis supprimer un papier administratif', async ({
    browserContext,
    visit,
    assert,
  }) => {
    swapFakeCloudinary()
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=admin-docs`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ Add document').click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('[name="type"]').selectOption('insurance')
    await fieldByLabel(dialog, 'Reference number').fill('POL-2020')
    await dialog.locator('[name="expiresAt"]').fill('2020-01-31')
    await submitDialog(page, 'Save')

    const row = mainRow(page, 'Insurance certificate')
    await row.filter({ hasText: 'Expired' }).waitFor()
    const document = await BoatDocument.findByOrFail('boatId', boat.id)
    assert.equal(document.type, 'insurance')
    assert.equal(document.referenceNumber, 'POL-2020')

    await row.getByRole('button', { name: 'Edit' }).click()
    await fieldByLabel(dialog, 'Reference number').fill('POL-2045')
    await dialog.locator('[name="expiresAt"]').fill('2045-01-31')
    await submitDialog(page, 'Save')
    await row.filter({ hasText: 'Valid' }).waitFor()
    await document.refresh()
    assert.equal(document.referenceNumber, 'POL-2045')
    assert.equal(document.expiresAt?.toISODate(), '2045-01-31')

    await row.getByRole('button', { name: 'Delete document' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatDocument.find(document.id))
  })
})
