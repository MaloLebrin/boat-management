import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import PublicApiService, { toPageParams } from '#services/public_api_service'

/** `GET /api/v1/reservations` (#873) — liste paginée par curseur, avec `ETag`. */
@inject()
export default class ApiV1ReservationsController {
  constructor(private api: PublicApiService) {}

  async index({ apiOrganization, request, response }: HttpContext) {
    const page = await this.api.listReservations(apiOrganization, toPageParams(request.qs()))
    return response.json(page, true)
  }
}
