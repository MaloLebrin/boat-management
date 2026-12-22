import { DomainError } from '#exceptions/domain_error'

export class ClientNotFoundError extends Error {
  name = 'ClientNotFoundError'
}

export class ClientAlreadyAnonymizedError extends Error {
  name = 'ClientAlreadyAnonymizedError'
}

/**
 * Anonymisation refusée (#1236) : les documents du client sont encore sur
 * Cloudinary. L'annoncer réussie laisserait en ligne des données personnelles.
 */
export class ClientDocumentsDeletionError extends DomainError {
  name = 'ClientDocumentsDeletionError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.clients.documentsDeletionFailed'
}
