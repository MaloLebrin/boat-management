import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import AiGateway from '#services/ai/ai_gateway'
import QueueDedupService from '#services/queue_dedup_service'
import Organization from '#models/organization'
import { QuotaExceededError } from '#exceptions/quota_errors'
import { createHash } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { AiModelMessage, AiModelReply } from '#shared/types/ai'

export interface RunAiChatPayload {
  messages: AiModelMessage[]
  dedupKey: string
  organizationId: number
  correlationId?: string
}

@inject()
export default class RunAiChat extends Job<RunAiChatPayload> {
  static options: JobOptions = {
    queue: 'ai',
    maxRetries: 3,
  }

  constructor(
    private dedupService: QueueDedupService,
    private aiGateway: AiGateway
  ) {
    super()
  }

  static dedupKey(options: { userId: number; messages: AiModelMessage[]; correlationId?: string }) {
    if (options.correlationId) return `ai_chat:${options.userId}:${options.correlationId}`
    const hash = createHash('sha256').update(JSON.stringify(options.messages)).digest('hex')
    return `ai_chat:${options.userId}:${hash}`
  }

  async execute() {
    await this.dedupService.markRunning(this.payload.dedupKey)

    const org = await Organization.findOrFail(this.payload.organizationId)
    // Hors requête HTTP : la feature `queue_chat` s'accorde la marge des
    // analyses (#853). Quota, clé et émargement sont l'affaire de la passerelle.
    let reply: AiModelReply
    try {
      reply = await this.aiGateway.run(org, 'queue_chat', this.payload.messages)
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        logger.warn({ orgId: org.id }, 'RunAiChat: AI token quota exceeded, skipping')
        await this.dedupService.markFailed(this.payload.dedupKey, error)
        return
      }
      throw error
    }
    const { content, tokensUsed } = reply

    logger.info(
      {
        correlationId: this.payload.correlationId,
        outputLength: content.length,
        tokensUsed,
      },
      'AI chat completed'
    )

    await this.dedupService.markCompleted(this.payload.dedupKey)
  }

  async failed(error: Error) {
    await this.dedupService.markFailed(this.payload.dedupKey, error)
    logger.error({ err: error, correlationId: this.payload.correlationId }, 'AI chat job failed')
  }
}
