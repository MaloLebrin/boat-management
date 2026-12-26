import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatBudgetEntry from '#models/boat_budget_entry'
import InventoryItem from '#models/inventory_item'
import InventoryMovement from '#models/inventory_movement'
import PurchaseOrder from '#models/purchase_order'
import Supplier from '#models/supplier'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  fieldByLabel,
  gotoHydrated,
  mainButton,
  mainRow,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Inventaire et commandes', (group) => {
  group.each.setup(() => truncateDb())

  test('créer un article, corriger son stock par comptage, puis le supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/inventory')
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Add an item').first().click()
    const dialog = page.getByRole('dialog')
    await fieldByLabel(dialog, 'Name').fill('Oil filter')
    await fieldByLabel(dialog, 'Reference').fill('OF-22')
    await fieldByLabel(dialog, 'Alert threshold').fill('4')
    await fieldByLabel(dialog, 'Quantity').fill('10')
    await fieldByLabel(dialog, 'Unit price (excl. VAT)').fill('8.5')
    await submitDialog(page, 'Save')

    const row = page.getByRole('row', { name: /Oil filter/ })
    await row.getByRole('cell', { name: '10 pcs' }).waitFor()
    const item = await InventoryItem.findByOrFail('organizationId', user.organizationId!)
    assert.equal(item.reference, 'OF-22')
    assert.equal(Number(item.quantity), 10)
    assert.equal(Number(item.averageCost), 8.5)

    await row.getByRole('button', { name: 'Count' }).click()
    await fieldByLabel(dialog, 'Counted quantity').fill('3')
    await submitDialog(page, 'Save count')
    await row.getByRole('cell', { name: '3 pcs' }).waitFor()
    await gotoHydrated(page, '/inventory')
    // Repassé sous son seuil, l'article ressort dans le filtre de réassort.
    await mainButton(page, 'Low stock (1)').waitFor()
    await item.refresh()
    assert.equal(Number(item.quantity), 3)
    const movements = await InventoryMovement.query()
      .where('inventoryItemId', item.id)
      .orderBy('id', 'asc')
    assert.deepEqual(
      movements.map((movement) => Number(movement.quantity)),
      [10, -7]
    )

    await row.getByRole('link', { name: 'Oil filter' }).click()
    await page.waitForURL(`**/inventory/${item.id}`)
    await mainButton(page, 'Delete').click()
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.waitForURL('**/inventory')
    await page.getByText('No item in stock').waitFor()
    assert.isNull(await InventoryItem.find(item.id))
  })

  test('commander chez un fournisseur puis réceptionner : stock et budget suivent', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Order Boat' })
    const item = await InventoryItem.create({
      organizationId: user.organizationId!,
      name: 'Zinc anode',
      unit: 'unit',
      quantity: 1,
    })
    await browserContext.loginAs(user)

    const page = await visit('/inventory')
    await page.waitForLoadState('networkidle')
    await page.getByRole('main').getByRole('link', { name: 'Orders and suppliers' }).click()
    await page.waitForURL('**/inventory/orders')
    await mainButton(page, 'Add a supplier').click()
    const dialog = page.getByRole('dialog')
    await fieldByLabel(dialog, 'Name').fill('Chandlery West')
    await submitDialog(page, 'Save')
    await mainRow(page, 'Chandlery West').waitFor()
    const supplier = await Supplier.findByOrFail('name', 'Chandlery West')

    await mainButton(page, 'New purchase order').click()
    await fieldByLabel(dialog, 'Supplier').selectOption({ label: 'Chandlery West' })
    await fieldByLabel(dialog, 'Boat').selectOption({ label: 'Order Boat' })
    await fieldByLabel(dialog, 'Item').selectOption({ label: 'Zinc anode' })
    await fieldByLabel(dialog, 'Quantity').fill('4')
    await fieldByLabel(dialog, 'Unit price (excl. VAT)').fill('12.5')
    await dialog.getByText('Total excl. VAT: €50.00').waitFor()
    await submitDialog(page, 'Save')

    const row = mainRow(page, 'Order #1')
    await row.filter({ hasText: 'Draft' }).waitFor()
    const order = await PurchaseOrder.findByOrFail('supplierId', supplier.id)
    assert.equal(order.status, 'draft')

    await row.getByRole('button', { name: 'Mark as sent' }).click()
    await row.getByRole('button', { name: 'Mark as sent' }).waitFor({ state: 'detached' })
    await order.refresh()
    assert.equal(order.status, 'sent')
    await item.refresh()
    assert.equal(Number(item.quantity), 1)

    await row.getByRole('button', { name: 'Receive' }).click()
    await dialog.getByRole('button', { name: 'Receive', exact: true }).click()
    await row.filter({ hasText: 'Received' }).waitFor()
    await order.refresh()
    assert.equal(order.status, 'received')
    await item.refresh()
    assert.equal(Number(item.quantity), 5)
    const entry = await BoatBudgetEntry.findByOrFail('boatId', boat.id)
    assert.equal(Number(entry.amount), 50)

    await gotoHydrated(page, `/inventory/${item.id}`)
    await page.getByRole('main').getByText('+4 pcs').waitFor()
  })
})
