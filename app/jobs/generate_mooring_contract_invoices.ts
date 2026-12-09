import GenerateMooringContractInvoicesForOrg from '#jobs/generate_mooring_contract_invoices_for_org'
import MooringContractService from '#services/mooring_contract_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Facturation périodique des contrats d'amarrage (#891) : chaque matin, une
 * facture en brouillon par échéance arrivée — l'exploitant la relit et
 * l'envoie.
 *
 * Distribution (#1068) : un `GenerateMooringContractInvoicesForOrg` par
 * organisation ayant une échéance, clé
 * `generate_mooring_contract_invoices:org:<id>:<jour>`.
 */
@inject()
export default class GenerateMooringContractInvoices extends Job<Record<string, never>> {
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
    const day = this.fanOutService.today()
    const result = await this.fanOutService.dispatch({
      jobKey: 'generate_mooring_contract_invoices',
      jobName: 'GenerateMooringContractInvoicesForOrg',
      queue: GenerateMooringContractInvoicesForOrg.options.queue ?? 'default',
      day,
      organizationIds: await this.mooringContractService.dueOrganizationIds(day),
      dispatch: async (payload) => {
        await GenerateMooringContractInvoicesForOrg.dispatch(payload)
      },
    })
    logger.info(result, 'GenerateMooringContractInvoices: organizations dispatched')
  }

  async failed(error: Error) {
    logger.error({ error }, 'GenerateMooringContractInvoices: job failed')
  }
}
