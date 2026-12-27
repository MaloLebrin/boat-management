import logger from '@adonisjs/core/services/logger'
import mail from '@adonisjs/mail/services/main'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { createHash } from 'node:crypto'
import QueueDedupService from '#services/queue_dedup_service'
import env from '#start/env'
import { inject } from '@adonisjs/core'

export interface SendEmailPayload {
  to: string
  subject: string
  text: string
  html?: string
  correlationId?: string
  /**
   * URL de désinscription à jeton signé, pour un envoi récurrent : elle ouvre
   * le bouton « Se désabonner » des messageries, qui envoient un `POST` sans
   * session ni jeton CSRF (RFC 8058). Sa route `POST` doit donc figurer dans
   * `exceptRoutes` (`config/shield.ts`), et son `GET` ne rien changer.
   */
  listUnsubscribeUrl?: string
  dedupKey: string
}

@inject()
export default class SendEmail extends Job<SendEmailPayload> {
  static options: JobOptions = {
    queue: 'emails',
    maxRetries: 5,
  }

  constructor(private dedupService: QueueDedupService) {
    super()
  }

  static dedupKey(payload: Omit<SendEmailPayload, 'dedupKey'>) {
    if (payload.correlationId) return `email:${payload.to}:${payload.correlationId}`
    const hash = createHash('sha256').update(`${payload.subject}\n${payload.text}`).digest('hex')
    return `email:${payload.to}:${hash}`
  }

  async execute() {
    // Rejeu d'un job déjà abouti (#1060) : l'e-mail est parti, on ne le
    // renvoie pas.
    if (await this.dedupService.isCompleted(this.payload.dedupKey)) {
      logger.info(
        { to: this.payload.to, dedupKey: this.payload.dedupKey },
        'Email already sent for this dedup key, skipping'
      )
      return
    }

    await this.dedupService.markRunning(this.payload.dedupKey)

    const fromAddress = env.get('MAIL_FROM_ADDRESS')
    const fromName = env.get('MAIL_FROM_NAME')

    await mail.send((message) => {
      message.to(this.payload.to)
      message.from(fromAddress, fromName)
      message.subject(this.payload.subject)
      message.text(this.payload.text)

      if (this.payload.html) {
        message.html(this.payload.html)
      }

      if (this.payload.listUnsubscribeUrl) {
        message.header('List-Unsubscribe', `<${this.payload.listUnsubscribeUrl}>`)
        message.header('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click')
      }
    })

    // L'e-mail est parti : un échec de `markCompleted` ne doit pas faire
    // rejouer le job, sinon le retry le renvoie.
    try {
      await this.dedupService.markCompleted(this.payload.dedupKey)
    } catch (error) {
      logger.error(
        { err: error, dedupKey: this.payload.dedupKey },
        'Email sent but its dedup key could not be marked completed'
      )
    }

    logger.info(
      {
        to: this.payload.to,
        subject: this.payload.subject,
        correlationId: this.payload.correlationId,
      },
      'Email sent successfully'
    )
  }

  async failed(error: Error) {
    await this.dedupService.markFailed(this.payload.dedupKey, error)
  }
}
