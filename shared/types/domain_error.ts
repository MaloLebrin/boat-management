/**
 * Nature d'une erreur métier (#1061). Le handler HTTP en déduit le statut des
 * réponses JSON de `/api/**` ; sur un écran Inertia, toutes donnent un flash
 * d'erreur et une redirection.
 */
export type DomainErrorKind = 'not_found' | 'conflict' | 'validation' | 'forbidden' | 'quota'

/** Corps JSON d'une erreur métier sur `/api/**`. */
export interface DomainErrorBody {
  error: DomainErrorKind
  message: string
}
