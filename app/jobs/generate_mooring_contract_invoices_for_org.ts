import MooringContractService from '#services/mooring_contract_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import type { OrganizationJobPayload } from '#shared/types/queue'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Facturation des contrats d'amarrage d'une seule organisation (#1068), lancé
 * par `GenerateMooringContractInvoices`. Facture jusqu'au jour de la
 * distribution (`payload.day`), même rejoué le lendemain. Libellés dans la
 * locale par défaut, comme les relances (#878).
 */
@inject()
export default class GenerateMooringContractInvoicesForOrg extends Job<OrganizationJobPayload> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(
    private mooringContractService: MooringContractService,
    private fanOutService: OrganizationJobFanOutService
  ) {
    super()
  }

  async execute() {
    const { organizationId, day, dedupKey } = this.payload
    const created = await this.fanOutService.run(dedupKey, () =>
      this.mooringContractService.invoiceDueContracts(
        day,
        i18nManager.locale(i18nManager.defaultLocale),
        organizationId
      )
    )
    logger.info({ organizationId, created }, 'GenerateMooringContractInvoicesForOrg: run complete')
  }

  async failed(error: Error) {
    await this.fanOutService.fail(this.payload.dedupKey, error)
    logger.error(
      { err: error, organizationId: this.payload.organizationId },
      'GenerateMooringContractInvoicesForOrg: job failed'
    )
  }
}
