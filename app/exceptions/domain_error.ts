import type { DomainErrorKind } from '#shared/types/domain_error'

/**
 * Statut HTTP d'une erreur métier sur `/api/**`. Les écrans Inertia, eux, ne
 * voient jamais ce statut : ils reçoivent un flash et une redirection.
 */
export const DOMAIN_ERROR_STATUS: Record<DomainErrorKind, number> = {
  not_found: 404,
  conflict: 409,
  validation: 422,
  forbidden: 403,
  quota: 402,
}

/**
 * Erreur métier traduite **une seule fois**, dans `app/exceptions/handler.ts`
 * (#1061) : un service la lève, le controller ne la rattrape pas.
 *
 * - écran Inertia : flash `error` avec `flashKey`, puis redirection vers
 *   `redirectTo` — ou en arrière quand la classe n'en déclare pas ;
 * - `/api/**` : JSON `{ error: kind, message }` au statut de `DOMAIN_ERROR_STATUS`.
 *
 * Un controller ne garde un `catch` que s'il doit faire autre chose que cette
 * traduction (reprendre un traitement, choisir une destination que l'erreur
 * ne peut pas connaître).
 */
export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind

  /** Clé i18n du message, dans le namespace `flash`. */
  abstract readonly flashKey: `flash.${string}`

  /**
   * Valeurs interpolées dans le message (ICU, chaînes seulement). Absentes :
   * message sans paramètre.
   */
  readonly flashParams?: Record<string, string>

  /** Destination de la redirection Inertia. Absente : retour en arrière. */
  readonly redirectTo?: string

  /**
   * `false` : la redirection vers `redirectTo` ne recopie pas la query string
   * de la requête (`forwardQueryString` est actif dans `config/app.ts`). Le
   * retour d'un IdP SSO porte `code` et `state` : ils n'ont rien à faire dans
   * l'URL de `/login` (#874). Absent : comportement par défaut, inchangé.
   */
  readonly forwardQueryString?: boolean
}
