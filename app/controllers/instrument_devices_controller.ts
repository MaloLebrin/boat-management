import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatPolicy from '#policies/boat_policy'
import BoatContextService from '#services/boat_context_service'
import InstrumentDeviceTagService from '#services/instrument_device_tag_service'
import { instrumentDeviceTagsValidator } from '#validators/instruments'

/**
 * Appareils du bus, côté équipage (#1329). La boîte les annonce et tient leurs
 * données : seuls leurs tags se modifient ici.
 */
@inject()
export default class InstrumentDevicesController {
  constructor(
    private boatContext: BoatContextService,
    private deviceTagService: InstrumentDeviceTagService
  ) {}

  async updateTags(ctx: HttpContext) {
    const { auth, bouncer, request, response, session, i18n, params } = ctx
    await auth.authenticate()
    const resolved = await this.boatContext.resolveBoat(ctx)
    if (!resolved) return
    const { boat } = resolved
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const { tags } = await request.validateUsing(instrumentDeviceTagsValidator)
    await this.deviceTagService.sync(boat, Number(params.deviceId), tags ?? [])

    session.flash('success', i18n.t('flash.instruments.deviceTagsSaved'))
    return response.redirect().back()
  }
}
