import OrganizationService from '#services/organization_service'
import QuotaService from '#services/quota_service'
import ImportTemplateService from '#services/import_template_service'
import OrganizationPolicy from '#policies/organization_policy'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { CsvImportType } from '#shared/types/csv'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * `GET /settings/import/template/:type` (#872) : le modèle `.xlsx` d'un type
 * d'import, dans la langue de l'utilisateur. Même garde que l'import lui-même
 * — un modèle n'a de sens que pour un type que l'utilisateur peut importer.
 * Le paramètre est contraint par la route à `CSV_IMPORT_TYPES`.
 */
@inject()
export default class CsvImportTemplatesController {
  constructor(
    private organizationService: OrganizationService,
    private quotaService: QuotaService,
    private templateService: ImportTemplateService
  ) {}

  async show({ auth, bouncer, params, response, i18n }: HttpContext) {
    const user = await auth.authenticate()
    await this.organizationService.loadForUser(user)

    const type = params.type as CsvImportType
    await this.quotaService.assertCanImport(user.organization, type)
    await bouncer.with(OrganizationPolicy).authorize('runImport')

    const buffer = await this.templateService.build(type, toAppLocale(i18n.locale))
    response.header('Content-Type', XLSX_CONTENT_TYPE)
    response.attachment(this.templateService.filename(type))
    return response.send(buffer)
  }
}
