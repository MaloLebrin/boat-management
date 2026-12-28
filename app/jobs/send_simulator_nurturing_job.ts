import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import SendSimulatorNurturingEmail, {
  type SendSimulatorNurturingEmailPayload,
} from '#jobs/send_simulator_nurturing_email'
import QueueDedupService from '#services/queue_dedup_service'

interface Payload {
  /** Absent d'un job mis en file avant #1314 : il n'y a alors pas d'accord. */
  consentId?: string
}

/** Relances d'une simulation publique : conseils à J+3, rappel de l'estimation à J+7. */
const NURTURING_STEPS = [
  { step: 'd3', delay: '3d' },
  { step: 'd7', delay: '7d' },
] as const

/**
 * Programme les relances J+3 et J+7 à la confirmation d'un accord (#1314), une
 * séquence par accord. Leur contenu est rédigé à l'envoi par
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
    const { consentId } = this.payload
    if (!consentId) return

    for (const { step, delay } of NURTURING_STEPS) {
      // Préfixe propre aux relances avec accord : la migration de #1314 a clos les
      // clés `simulator-nurture-*`, programmées sans.
      const key = `simulator-follow-up-${step}:${consentId}`
      const payload: SendSimulatorNurturingEmailPayload = { consentId, step, dedupKey: key }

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
