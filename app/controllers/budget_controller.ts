import OrganizationService from '#services/organization_service'
import BoatHullService from '#services/boat_hull_service'
import { BoatNotFoundError } from '#exceptions/boat_errors'
import BudgetService from '#services/budget_service'
import BoatPortStayService from '#services/boat_port_stay_service'
import BoatBudgetEntryService from '#services/boat_budget_entry_service'
import QuotaService from '#services/quota_service'
import { toBudgetEntryItem, toPortStayItem } from '#transformers/budget_transformer'
import PortService from '#services/port_service'
import BoatPolicy from '#policies/boat_policy'
import OrganizationPolicy from '#policies/organization_policy'
import { budgetYearValidator } from '#validators/budget_validator'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

@inject()
export default class BudgetController {
  constructor(
    private boatService: BoatHullService,
    private budgetService: BudgetService,
    private portStayService: BoatPortStayService,
    private entryService: BoatBudgetEntryService,
    private portService: PortService,
    private quotaService: QuotaService,
    private organizationService: OrganizationService
  ) {}

  async show({ params, inertia, auth, bouncer, response, request }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    let boat
    try {
      boat = await this.boatService.getForUserOrFail(user, Number(params.id))
    } catch (error) {
      if (error instanceof BoatNotFoundError) return response.redirect('/boats')
      throw error
    }

    await bouncer.with(BoatPolicy).authorize('view', boat)

    const { year: rawYear } = await request.validateUsing(budgetYearValidator)
    const year = rawYear ?? new Date().getFullYear()

    await this.organizationService.loadForUser(user)

    const [
      budget,
      portStays,
      entries,
      canManage,
      portOptions,
      allowsRunImport,
      plannedMaintenance,
    ] = await Promise.all([
      this.budgetService.getForBoat(boat, year),
      this.portStayService.listForBoat(boat, year),
      this.entryService.listForBoat(boat, year),
      bouncer.with(BoatPolicy).allows('manage', boat),
      // Assistance à la saisie du nom d'escale (#579) : la colonne reste du
      // texte libre, la liste ne fait que proposer les ports de l'organisation.
      this.portService.listNamesForOrg(user),
      bouncer.with(OrganizationPolicy).allows('runImport'),
      // Entretien prévu ce trimestre (#868), quelle que soit l'année affichée.
      this.budgetService.getPlannedMaintenance([boat.id], DateTime.now()),
    ])

    // Raccourci « Importer des dépenses » vers `/settings/import` : même
    // garde que l'import des dépenses lui-même (`canImportExpenses`, dès le
    // plan Pro, + capability `import.run`), sinon le bouton mènerait à un
    // écran qui refuse.
    const canImport =
      (await this.quotaService.canImport(user.organization, 'expenses')) && allowsRunImport

    const portStaysFormatted = portStays.map(toPortStayItem)
    const entriesFormatted = entries.map(toBudgetEntryItem)

    return inertia.render('boats/budget', {
      boat: { id: boat.id, name: boat.name },
      budget,
      year,
      portStays: portStaysFormatted,
      entries: entriesFormatted,
      canManage,
      canImport,
      portOptions,
      plannedMaintenance,
    })
  }
}
