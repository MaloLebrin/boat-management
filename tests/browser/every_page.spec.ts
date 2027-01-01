import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import ContactMessage from '#models/contact_message'
import InventoryItem from '#models/inventory_item'
import PlatformAnnouncement from '#models/platform_announcement'
import type User from '#models/user'
import NotificationPreferenceService from '#services/notification_preference_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { BoatIncidentFactory } from '#database/factories/boat_incident_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { ClientFactory } from '#database/factories/client_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { InvoiceLineFactory } from '#database/factories/invoice_line_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { SimulatorShareFactory } from '#database/factories/simulator_share_factory'
import {
  createBoatForUser,
  createEnterpriseAdminUser,
  createPortForUser,
} from '#tests/browser/helpers'
import { PAGES } from '#tests/browser/pages_registry'
import { createBoatOwnerUser, createMechanicUser } from '#tests/functional/helpers'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import type { PageActor, PageDecor, PageEntry } from '#tests/browser/pages_registry'

// shard-weight: 40 — 8 tests déclarés en un, plus de 130 visites (scripts/ci_test_shards.mjs)

/**
 * Chaque page de l'application s'ouvre dans un vrai navigateur (#1268) : le bon
 * composant est rendu au bon statut, l'application Vue se monte, sans erreur
 * JavaScript ni écart d'hydratation. Le registre dit quelles pages, une garde
 * d'hygiène vérifie qu'il n'en manque aucune.
 */

const BASE_URL = `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`

async function createDecor(): Promise<{
  decor: PageDecor
  users: Record<Exclude<PageActor, 'guest'>, User>
}> {
  const admin = await createEnterpriseAdminUser()
  await admin.load('organization')
  const organization = admin.organization!
  const organizationId = organization.id
  // La page de paiement n'existe que pour un loueur qui encaisse en ligne.
  await organization
    .merge({
      stripeConnectAccountId: 'acct_test',
      stripeConnectChargesEnabled: true,
      stripeConnectDetailsSubmitted: true,
    })
    .save()

  const boat = await createBoatForUser(admin, {
    name: 'Ondine',
    propulsionType: 'sailboat',
    publicBookingEnabled: true,
    publicBookingSlug: 'ondine',
  })
  const boatId = boat.id
  const engine = await BoatEngineFactory.merge({
    boatId,
    kind: 'outboard',
    fuel: 'essence',
    strokeType: '2_stroke',
    family: 'outboard_2t',
    brand: 'Yamaha',
    model: '6E0',
  }).create()
  const part = await BoatEnginePartFactory.merge({ boatEngineId: engine.id }).create()
  const sail = await BoatSailFactory.merge({ boatId }).create()
  await BoatRigFactory.merge({ boatId }).create()
  const safety = await BoatSafetyEquipmentFactory.merge({ boatId }).create()
  const generic = await BoatGenericEquipmentFactory.merge({ boatId }).create()
  const incident = await BoatIncidentFactory.merge({ boatId, organizationId }).create()
  const log = await NavigationLogFactory.merge({ boatId, organizationId }).create()
  const client = await ClientFactory.merge({ organizationId, status: 'active' }).create()
  const reservation = await BoatReservationFactory.merge({
    boatId,
    organizationId,
    status: 'confirmed',
  }).create()
  const port = await createPortForUser(admin, 'Marina de test')
  const crewMember = await CrewMemberFactory.merge({ organizationId }).create()

  const draft = await InvoiceFactory.merge({ organizationId, clientId: client.id }).create()
  const sent = await InvoiceFactory.apply('invoice')
    .apply('sent')
    .merge({ organizationId, clientId: client.id, paymentToken: 'tok_every_page' })
    .create()
  await InvoiceLineFactory.merge([{ invoiceId: draft.id }, { invoiceId: sent.id }]).createMany(2)

  const item = await InventoryItem.create({
    organizationId,
    name: 'Filtre à huile',
    unit: 'unit',
    quantity: 4,
    minQuantity: 2,
  })
  const message = await ContactMessage.create({
    subject: 'demo',
    firstName: 'Camille',
    lastName: 'Voile',
    email: 'camille@example.com',
    message: 'Bonjour',
    locale: 'fr',
  })
  const now = DateTime.now()
  const announcement = await PlatformAnnouncement.create({
    kind: 'maintenance',
    audience: 'all',
    messageFr: 'Maintenance prévue dimanche.',
    messageEn: 'Maintenance planned on Sunday.',
    startsAt: now.minus({ hours: 1 }),
    endsAt: now.plus({ days: 1 }),
  })
  const share = await SimulatorShareFactory.create()
  const lead = await SimulatorLeadFactory.merge({
    locale: 'en',
    yearBuilt: 2015,
    navigationCategory: 'C',
  }).create()

  const mechanic = await createMechanicUser(organizationId)
  const boatOwner = await createBoatOwnerUser(organizationId)
  await boat.related('owners').attach([boatOwner.id])
  const platformAdmin = await createEnterpriseAdminUser()
  platformAdmin.isPlatformAdmin = true
  await platformAdmin.save()

  const preferences = await app.container.make(NotificationPreferenceService)

  return {
    users: { admin, mechanic, boatOwner, platformAdmin },
    decor: {
      boatId,
      engineId: engine.id,
      partId: part.id,
      sailId: sail.id,
      safetyId: safety.id,
      genericId: generic.id,
      incidentId: incident.id,
      logId: log.id,
      reservationId: reservation.id,
      portId: port.id,
      clientId: client.id,
      crewMemberId: crewMember.id,
      draftInvoiceId: draft.id,
      sentInvoiceId: sent.id,
      paymentToken: 'tok_every_page',
      inventoryItemId: item.id,
      organizationId,
      organizationSlug: organization.slug,
      boatSlug: 'ondine',
      userId: admin.id,
      contactMessageId: message.id,
      announcementId: announcement.id,
      shareToken: share.token,
      unsubscribeToken: preferences.unsubscribeToken(admin.id, 'fleet'),
      digestToken: preferences.fleetDigestUnsubscribeToken(admin.id, 'weekly'),
      lifecycleToken: preferences.lifecycleUnsubscribeToken(admin.id),
      simulatorLeadToken: new SimulatorLeadLinkService().unsubscribeToken(lead.id),
      simulatorSignupPath: new URL(new SimulatorLeadLinkService().signupUrl(lead)).pathname,
    },
  }
}

/** Un test par rubrique : le premier échec d'un domaine n'en masque pas un autre. */
function rubricOf(entry: PageEntry): string {
  const root = entry.page.split('/')[0]
  if (entry.actor === 'guest')
    return root === 'marketing' ? 'guest · site public' : 'guest · autres'
  if (entry.actor !== 'admin') return entry.actor
  return ['boats', 'settings'].includes(root) ? `admin · ${root}` : 'admin · autres écrans'
}

const rubrics = [...new Set(PAGES.map(rubricOf))].map((rubric) => ({
  rubric,
  entries: PAGES.filter((entry) => rubricOf(entry) === rubric),
}))

test.group('E2E · Every page', (group) => {
  group.each.setup(() => truncateDb())

  test('chaque page s’ouvre sans erreur ({rubric})')
    .with(rubrics)
    .run(async ({ browser, assert }, { entries }) => {
      const { decor, users } = await createDecor()

      // Un contexte à soi : celui de la suite est partagé, et le parcours
      // « guest » ne doit hériter d'aucune session.
      const context = await browser.newContext({ baseURL: BASE_URL })
      try {
        const { actor } = entries[0]
        if (actor !== 'guest') await context.loginAs(users[actor])
        const page = await context.newPage()

        const problems: string[] = []
        let current = ''
        page.on('pageerror', (error) => {
          // Client HMR de Vite, quand un autre serveur tient déjà le port 24678 :
          // l'outillage de dev, pas la page.
          if (error.message === 'WebSocket closed without opened.') return
          problems.push(`${current} : ${error.message}`)
        })
        page.on('console', (message) => {
          if (/hydration/i.test(message.text())) problems.push(`${current} : ${message.text()}`)
        })

        for (const entry of entries) {
          const path = entry.path(decor)
          current = path
          const response = await page.goto(path, { waitUntil: 'domcontentloaded' })

          const status = response?.status()
          if (status !== (entry.status ?? 200)) problems.push(`${path} : HTTP ${status}`)

          const root = page.locator('[data-page]')
          const payload = await root.getAttribute('data-page', { timeout: 5000 }).catch(() => null)
          const { component } = JSON.parse(payload ?? '{}')
          if (component !== entry.page) {
            problems.push(`${path} : ${component} rendu au lieu de ${entry.page}`)
          }

          // `__vue_app__` est posé par Vue une fois l'application montée : sans
          // cette attente, on ne jugerait que le HTML du serveur.
          await page
            .waitForFunction("'__vue_app__' in document.querySelector('[data-page]')")
            .catch(() => problems.push(`${path} : l’application Vue ne se monte pas`))
        }

        assert.deepEqual(problems, [])
      } finally {
        await context.close()
      }
    })
})
