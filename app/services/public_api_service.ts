import { inject } from '@adonisjs/core'
import BoatPricingService from '#services/boat_pricing_service'
import Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import BoatReservation from '#models/boat_reservation'
import Client from '#models/client'
import Invoice from '#models/invoice'
import type Organization from '#models/organization'
import { ApiInvalidCursorError, ApiResourceNotFoundError } from '#exceptions/api_errors'
import { API_PAGE_DEFAULT_LIMIT, API_PAGE_MAX_LIMIT } from '#shared/constants/public_api'
import type { ApiV1Boat, ApiV1Page, ApiV1PageParams } from '#shared/types/public_api'
import type { BoatReservationRow } from '#shared/types/reservation'
import type { InvoiceRow } from '#shared/types/invoice'
import type { ClientRow } from '#shared/types/client'
import type { MaintenanceTaskRow } from '#shared/types/boat_show'
import { whereBoatAlive } from '#models/mixins/live_boat'
import { toApiBoat } from '#transformers/public_api_transformer'
import { toMaintenanceTask } from '#transformers/maintenance_transformer'
import { toBoatReservationRow } from '#transformers/boat_reservation_transformer'
import { toInvoiceRow } from '#transformers/invoice_transformer'
import { toClientRow } from '#transformers/client_transformer'

/** Colonnes lues pour un bateau : celles de `toApiBoat`, rien de plus. */
const BOAT_COLUMNS = [
  'id',
  'organization_id',
  'name',
  'registration_number',
  'type',
  'manufacturer',
  'model',
  'length_m',
  'home_port',
  'status',
  'year_built',
  'created_at',
  'updated_at',
]

/** Colonnes lues par `toMaintenanceTask` (et `toMaintenanceTaskWorkOrder`). */
const MAINTENANCE_TASK_COLUMNS = [
  'id',
  'boat_id',
  'subject',
  'title',
  'notes',
  'status',
  'due_at',
  'due_engine_hours',
  'done_at',
  'done_engine_hours',
  'last_done_engine_hours',
  'boat_engine_id',
  'boat_sail_id',
  'boat_rig_id',
  'boat_safety_equipment_id',
  'boat_generic_equipment_id',
  'recurrence_interval_months',
  'recurrence_interval_engine_hours',
  'postponed_count',
  'assignee_id',
  'provider_name',
  'estimated_cost',
  'actual_cost',
  'estimated_duration_minutes',
  'actual_duration_minutes',
  'requested_by_owner_id',
  'owner_approval_status',
  'boat_incident_id',
  'created_at',
  'updated_at',
]

/** Colonnes lues par `toBoatReservationRow`. */
const RESERVATION_COLUMNS = [
  'id',
  'boat_id',
  'organization_id',
  'client_id',
  'status',
  'type',
  'source',
  'starts_at',
  'ends_at',
  'client_name',
  'client_email',
  'client_phone',
  'notes',
  'total_price',
  'deposit_amount',
  'deposit_paid_at',
  'balance_paid_at',
  'paid_amount',
  'payment_status',
  'payment_method',
  'security_deposit_amount',
  'security_deposit_status',
  'security_deposit_retained_amount',
  'security_deposit_note',
  'created_at',
].map((column) => `boat_reservations.${column}`)

/** Colonnes lues par `toInvoiceRow`. */
const INVOICE_COLUMNS = [
  'id',
  'organization_id',
  'kind',
  'number',
  'status',
  'client_id',
  'client_name',
  'reservation_id',
  'issued_at',
  'due_at',
  'paid_at',
  'payment_method',
  'source_quote_id',
  'credited_invoice_id',
  'subtotal',
  'tax_rate',
  'tax_amount',
  'total',
  'currency',
  'created_at',
  'reminder_count',
]

/** Colonnes lues par `toClientRow` (et le getter `fullName`). */
const CLIENT_COLUMNS = [
  'id',
  'organization_id',
  'first_name',
  'last_name',
  'email',
  'phone',
  'address',
  'navigation_permit_number',
  'navigation_permit_type',
  'status',
  'notes',
  'gdpr_consent_at',
  'anonymized_at',
  'created_at',
  'updated_at',
]

/**
 * Curseur opaque : l'id de la dernière ligne servie, encodé. Les listes sont
 * triées par id croissant, donc stables pendant qu'on les parcourt — une ligne
 * créée en cours de route arrive en fin de liste, aucune n'est servie deux fois.
 */
export function encodeCursor(id: number): string {
  return Buffer.from(String(id), 'utf8').toString('base64url')
}

export function decodeCursor(raw: unknown): number | null {
  if (typeof raw !== 'string' || raw === '') return null
  const decoded = Number(Buffer.from(raw, 'base64url').toString('utf8'))
  return Number.isSafeInteger(decoded) && decoded > 0 ? decoded : null
}

/**
 * `?cursor=&limit=` → paramètres bornés. Un `limit` invalide prend le défaut ;
 * un curseur **présent mais illisible** lève une erreur 422 : repartir en
 * silence de la première page ferait réimporter des doublons, voire boucler,
 * un client dont l'encodage d'URL a abîmé le curseur.
 */
export function toPageParams(qs: Record<string, unknown>): ApiV1PageParams {
  const limit = Number(qs.limit)
  const hasCursor = qs.cursor !== undefined && qs.cursor !== null && qs.cursor !== ''
  const cursor = decodeCursor(qs.cursor)
  if (hasCursor && cursor === null) throw new ApiInvalidCursorError()
  return {
    cursor,
    limit:
      Number.isInteger(limit) && limit > 0
        ? Math.min(limit, API_PAGE_MAX_LIMIT)
        : API_PAGE_DEFAULT_LIMIT,
  }
}

/** Une ligne de plus que la page : sa présence dit qu'il reste des résultats. */
function paginate<Row extends { id: number }, Dto>(
  rows: Row[],
  params: ApiV1PageParams,
  map: (row: Row) => Dto
): ApiV1Page<Dto> {
  const hasMore = rows.length > params.limit
  const page = hasMore ? rows.slice(0, params.limit) : rows
  const last = page.at(-1)
  return {
    data: page.map(map),
    nextCursor: hasMore && last ? encodeCursor(last.id) : null,
  }
}

/**
 * Lectures de l'API publique v1 (#873). Chaque requête est bornée à
 * l'organisation du jeton : un id d'une autre organisation répond 404, comme
 * un id inexistant.
 */
@inject()
export default class PublicApiService {
  constructor(private boatPricingService: BoatPricingService) {}

  async listBoats(org: Organization, params: ApiV1PageParams): Promise<ApiV1Page<ApiV1Boat>> {
    const query = Boat.query().select(BOAT_COLUMNS).where('organizationId', org.id)
    if (params.cursor) query.where('id', '>', params.cursor)
    const rows = await query.orderBy('id', 'asc').limit(params.limit + 1)
    return paginate(rows, params, toApiBoat)
  }

  async findBoat(org: Organization, boatId: number): Promise<Boat> {
    const boat = await Boat.query()
      .select(BOAT_COLUMNS)
      .where('organizationId', org.id)
      .where('id', boatId)
      .first()
    if (!boat) throw new ApiResourceNotFoundError()
    return boat
  }

  async showBoat(org: Organization, boatId: number): Promise<ApiV1Boat> {
    return toApiBoat(await this.findBoat(org, boatId))
  }

  async listMaintenanceTasks(
    org: Organization,
    boatId: number,
    params: ApiV1PageParams
  ): Promise<ApiV1Page<MaintenanceTaskRow>> {
    const boat = await this.findBoat(org, boatId)
    const query = BoatMaintenanceTask.query()
      .select(MAINTENANCE_TASK_COLUMNS)
      .where('boatId', boat.id)
      .preload('assignee', (q) => q.select(['id', 'full_name', 'email']))
    if (params.cursor) query.where('id', '>', params.cursor)
    const rows = await query.orderBy('id', 'asc').limit(params.limit + 1)
    return paginate(rows, params, toMaintenanceTask)
  }

  async listReservations(
    org: Organization,
    params: ApiV1PageParams
  ): Promise<ApiV1Page<BoatReservationRow>> {
    // Un bateau à la corbeille disparaît de `/boats` (404) : ses réservations
    // aussi, comme pour les autres tables filles de `boats` (#1059).
    const query = whereBoatAlive(
      BoatReservation.query()
        .select(RESERVATION_COLUMNS)
        .where('boat_reservations.organization_id', org.id),
      'boat_reservations'
    ).preload('boat', (q) => q.select(['id', 'name']))
    if (params.cursor) query.where('boat_reservations.id', '>', params.cursor)
    const rows = await query.orderBy('boat_reservations.id', 'asc').limit(params.limit + 1)
    const currencyOf = await this.boatPricingService.currencyByBoat(
      org.id,
      rows.map((r) => r.boatId)
    )
    return paginate(rows, params, (r) => toBoatReservationRow(r, r.boat.name, currencyOf(r.boatId)))
  }

  async listInvoices(org: Organization, params: ApiV1PageParams): Promise<ApiV1Page<InvoiceRow>> {
    const query = Invoice.query().select(INVOICE_COLUMNS).where('organizationId', org.id)
    if (params.cursor) query.where('id', '>', params.cursor)
    const rows = await query.orderBy('id', 'asc').limit(params.limit + 1)
    return paginate(rows, params, toInvoiceRow)
  }

  async listClients(org: Organization, params: ApiV1PageParams): Promise<ApiV1Page<ClientRow>> {
    const query = Client.query().select(CLIENT_COLUMNS).where('organizationId', org.id)
    if (params.cursor) query.where('id', '>', params.cursor)
    const rows = await query.orderBy('id', 'asc').limit(params.limit + 1)
    return paginate(rows, params, toClientRow)
  }
}
