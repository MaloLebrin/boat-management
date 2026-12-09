import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import PublicApiService, { toPageParams } from '#services/public_api_service'

/**
 * `/api/v1/boats` (#873) — lecture de la flotte de l'organisation du jeton.
 * Réponses JSON avec `ETag` (304 sur `If-None-Match`).
 */
@inject()
export default class ApiV1BoatsController {
  constructor(private api: PublicApiService) {}

  async index({ apiOrganization, request, response }: HttpContext) {
    const page = await this.api.listBoats(apiOrganization, toPageParams(request.qs()))
    return response.json(page, true)
  }

  async show({ apiOrganization, params, response }: HttpContext) {
    const boat = await this.api.showBoat(apiOrganization, Number(params.id))
    return response.json({ data: boat }, true)
  }

  async maintenanceTasks({ apiOrganization, params, request, response }: HttpContext) {
    const page = await this.api.listMaintenanceTasks(
      apiOrganization,
      Number(params.id),
      toPageParams(request.qs())
    )
    return response.json(page, true)
  }
}
