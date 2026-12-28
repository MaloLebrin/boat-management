import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import SimulatorLead from '#models/simulator_lead'
import SendSimulatorNurturingEmail, {
  type SendSimulatorNurturingEmailPayload,
} from '#jobs/send_simulator_nurturing_email'
import QueueDedupService from '#services/queue_dedup_service'

interface Payload {
  leadId: string
}

/** Relances d'une simulation publique : conseils à J+3, rappel de l'estimation à J+7. */
const NURTURING_STEPS = [
  { step: 'd3', delay: '3d' },
  { step: 'd7', delay: '7d' },
] as const

/**
 * Programme les relances J+3 et J+7, une seule séquence par lead, si le visiteur
 * a donné son accord (#1314). Leur contenu est rédigé à l'envoi par
 * `SendSimulatorNurturingEmail` : rédigé ici, il gardait les montants de la
 * première simulation du visiteur.
 */
@inject()
export default class SendSimulatorNurturingJob extends Job<Payload> {
  static options: JobOptions = {
    queue: 'emails',
    maxRetries: 3,
  }

  constructor(private dedup: QueueDedupService) {
    super()
  }

  async execute() {
    const lead = await SimulatorLead.find(this.payload.leadId)
    if (!lead) {
      logger.warn({ leadId: this.payload.leadId }, 'SendSimulatorNurturingJob: lead not found')
      return
    }

    if (lead.followUpConsentAt === null) return

    for (const { step, delay } of NURTURING_STEPS) {
      // Préfixe propre aux relances avec accord : la migration de #1314 a clos les
      // clés `simulator-nurture-*`, programmées sans.
      const key = `simulator-follow-up-${step}:${lead.id}`
      const payload: SendSimulatorNurturingEmailPayload = { leadId: lead.id, step, dedupKey: key }

      await this.dedup.enqueueUnique({
        key,
        jobName: SendSimulatorNurturingEmail.name,
        queue: 'emails',
        payload,
        dispatch: async (p) => {
          await SendSimulatorNurturingEmail.dispatch(p).in(delay)
        },
      })
    }
  }
}
