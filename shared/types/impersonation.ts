/**
 * Impersonation en lecture seule d'un compte par un admin plateforme (#1141).
 */

/** État rangé dans la session de l'admin (`IMPERSONATION_SESSION_KEY`). */
export interface ImpersonationSessionState {
  adminUserId: number
  targetUserId: number
  /** ISO 8601. */
  startedAt: string
  /** ISO 8601 : au-delà, la requête suivante rend la session admin. */
  expiresAt: string
}

/** Impersonation active pour la requête courante (`ctx.impersonation`). */
export interface ActiveImpersonation extends ImpersonationSessionState {
  targetEmail: string
  targetFullName: string | null
}

/**
 * Raison de la fin, consignée au journal (`after` de `userImpersonationEnded`) :
 * sortie par le bandeau, délai écoulé, déconnexion, ou compte devenu
 * inéligible en cours de route (suspendu, anonymisé, promu admin, droit admin
 * retiré à l'auteur).
 */
export const IMPERSONATION_END_REASONS = ['exited', 'expired', 'logout', 'invalidated'] as const
export type ImpersonationEndReason = (typeof IMPERSONATION_END_REASONS)[number]

export function isImpersonationEndReason(value: unknown): value is ImpersonationEndReason {
  return (IMPERSONATION_END_REASONS as readonly unknown[]).includes(value)
}

/**
 * Prop partagée `impersonation` du bandeau, absente hors impersonation. Un
 * alias `type` et non une `interface` : Inertia exige une signature d'index.
 */
export type ImpersonationSharedProps = {
  userEmail: string
  userFullName: string | null
  /** ISO 8601. */
  expiresAt: string
}
