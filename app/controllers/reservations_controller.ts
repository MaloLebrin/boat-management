import OrganizationService from '#services/organization_service'
import BoatReservationService from '#services/boat_reservation_service'
import InvoiceService from '#services/invoice_service'
import PlanningService from '#services/planning_service'
import QuotaService from '#services/quota_service'
import BoatPricingService from '#services/boat_pricing_service'
import CalendarFeedService from '#services/calendar_feed_service'
import ExternalCalendarService from '#services/external_calendar_service'
import {
  toBoatReservationRow,
  toFleetCalendarEntries,
} from '#transformers/boat_reservation_transformer'
import BoatPolicy from '#policies/boat_policy'
import InvoicePolicy from '#policies/invoice_policy'
import MaintenancePolicy from '#policies/maintenance_policy'
import { boatOwnerPortalRedirect } from '#utils/staff_route_guard'
import { DEFAULT_CURRENCY } from '#shared/types/currency'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { InvoiceLink } from '#shared/types/invoice'
import { RESERVATION_TYPES, type ReservationType } from '#shared/types/reservation'
import {
  defaultFleetReservationsSince,
  olderFleetReservationsSince,
  parseFleetReservationsSince,
} from '#shared/helpers/fleet_reservations_window'

@inject()
export default class ReservationsController {
  constructor(
    private reservationService: BoatReservationService,
    private invoiceService: InvoiceService,
    private quotaService: QuotaService,
    private planningService: PlanningService,
    private calendarFeedService: CalendarFeedService,
    private externalCalendarService: ExternalCalendarService,
    private organizationService: OrganizationService,
    private boatPricingService: BoatPricingService
  ) {}

  async index({ inertia, auth, request, bouncer, response, impersonation }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await this.organizationService.loadForUser(user)

    const portalRedirect = await boatOwnerPortalRedirect(user)
    if (portalRedirect) return response.redirect(portalRedirect)

    await bouncer.with(BoatPolicy).authorize('view')

    const rawBoatId = request.qs().boatId
    const selectedBoatId = rawBoatId ? Number(rawBoatId) : null

    // Filtre type de prestation (#585) — une valeur inconnue est ignorée
    // plutôt que rejetée : la page reste lisible avec une URL bricolée.
    const rawType = request.qs().type
    const selectedType = RESERVATION_TYPES.includes(rawType as ReservationType)
      ? (rawType as ReservationType)
      : null

    // Fenêtre de dates (#1069) : une borne absente ou bricolée retombe sur la
    // fenêtre par défaut (six mois en arrière).
    const since = parseFleetReservationsSince(request.qs().since) ?? defaultFleetReservationsSince()
    const filters = { boatId: selectedBoatId, type: selectedType, since }

    const [boats, reservations, hasOlderReservations] = await Promise.all([
      this.reservationService.listBoatsForOrg(user),
      this.reservationService.listForOrg(user, filters),
      this.reservationService.hasOlderForOrg(user, filters),
    ])

    // Surface the reservation ↔ document link (org-scoped batch lookup) and
    // whether the org may generate quotes (Enterprise gating). La capability
    // compte aussi : sans `invoices.create`, le bouton mènerait à un 403 (#735).
    const canCreateQuote =
      user.organization !== null &&
      (await this.quotaService.canManageInvoices(user.organization)) &&
      (await bouncer.with(InvoicePolicy).allows('create'))
    const linksByReservation =
      user.organizationId !== null
        ? await this.invoiceService.listLinksByReservationIds(
            user.organizationId,
            reservations.map((r) => r.id)
          )
        : new Map<number, InvoiceLink[]>()

    const currencyOf =
      user.organizationId !== null
        ? await this.boatPricingService.currencyByBoat(
            user.organizationId,
            reservations.map((r) => r.boatId)
          )
        : () => DEFAULT_CURRENCY

    const rows = reservations.map((r) =>
      toBoatReservationRow(
        r,
        r.boat?.name ?? '',
        currencyOf(r.boatId),
        linksByReservation.get(r.id) ?? []
      )
    )

    // Le calendrier liste toute la flotte (filtre bateau appliqué), pas seulement
    // les bateaux ayant une réservation : sinon les disponibilités sont invisibles (#477).
    const calendarBoats = selectedBoatId ? boats.filter((b) => b.id === selectedBoatId) : boats

    // Couche « entretien planifié » sur la frise (#869), pour qui voit la maintenance.
    const maintenanceByBoat = (await bouncer.with(MaintenancePolicy).allows('view'))
      ? await this.planningService.maintenanceWindowsForBoats(calendarBoats.map((b) => b.id))
      : new Map()

    // Synchronisation iCal (#880) : créneaux importés sur la frise, flux de
    // la flotte pour qui gère les réservations.
    const externalBlocks = await this.externalCalendarService.blocksForBoats(
      calendarBoats.map((b) => b.id)
    )
    const canManageFleetCalendar = await bouncer.with(BoatPolicy).allows('manageFleetCalendar')
    const fleetFeed =
      canManageFleetCalendar && user.organizationId !== null
        ? await this.calendarFeedService.feedFor(user.organizationId, null)
        : null

    return inertia.render('reservations/index', {
      reservations: rows,
      calendarEntries: toFleetCalendarEntries(
        calendarBoats,
        rows,
        maintenanceByBoat,
        externalBlocks
      ),
      fleetCalendarFeed: fleetFeed
        ? this.calendarFeedService.toRow(fleetFeed, { maskToken: impersonation !== undefined })
        : null,
      canManageFleetCalendar,
      boats,
      selectedBoatId,
      selectedType,
      since,
      olderSince: olderFleetReservationsSince(since),
      hasOlderReservations,
      canCreateQuote,
    })
  }
}
