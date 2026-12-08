import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatHullService from '#services/boat_hull_service'
import BoatPolicy from '#policies/boat_policy'
import {
  SIMULATOR_BOAT_TYPES,
  type SimulatorBoatInput,
  type SimulatorBoatType,
} from '#shared/types/simulator'

@inject()
export default class BoatSimulatorController {
  constructor(private boatService: BoatHullService) {}

  async show({ params, inertia, bouncer, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    const boat = await this.boatService.getWithEnginesForOrganizationOrFail(
      params.id,
      user.organizationId!
    )

    await bouncer.with(BoatPolicy).authorize('view', boat)

    const boatType = SIMULATOR_BOAT_TYPES.includes(boat.type as SimulatorBoatType)
      ? (boat.type as SimulatorBoatType)
      : undefined

    const partial: Partial<SimulatorBoatInput> = {
      boatType,
      lengthM: boat.lengthM ?? undefined,
      yearBuilt: boat.yearBuilt ?? undefined,
      navigationCategory: (boat.navigationCategory as 'A' | 'B' | 'C' | 'D') ?? undefined,
      hasDedicatedEngine: boat.engines.length > 0,
    }

    return inertia.render('boats/simulator', {
      boat: { id: boat.id, name: boat.name },
      partial,
    })
  }
}
