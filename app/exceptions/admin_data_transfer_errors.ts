import { DomainError } from '#exceptions/domain_error'
import type { AdminDataTransferRefusal } from '#shared/types/admin'
import type { DomainErrorKind } from '#shared/types/domain_error'

/**
 * Relance refusée d'un import ou d'un export, `/admin/data-transfers` (#1365).
 * Un message par refus, `flash.admin.dataTransfers.<refus>` ; retour à la liste.
 */
export class AdminDataTransferNotRetryableError extends DomainError {
  name = 'AdminDataTransferNotRetryableError'
  readonly kind: DomainErrorKind
  readonly flashKey: `flash.${string}`

  constructor(readonly refusal: AdminDataTransferRefusal) {
    super(`Data transfer cannot be retried: ${refusal}`)
    this.kind = refusal === 'notFound' ? 'not_found' : 'conflict'
    this.flashKey = `flash.admin.dataTransfers.${refusal}`
  }
}
