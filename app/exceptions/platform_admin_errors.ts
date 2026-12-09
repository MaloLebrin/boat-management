/**
 * Erreurs de la commande `admin:grant` (#1104). Hors parcours HTTP : elles
 * n'étendent pas `DomainError`, la commande les affiche.
 */

export class PlatformAdminUserNotFoundError extends Error {
  name = 'PlatformAdminUserNotFoundError'
  constructor(readonly email: string) {
    super(`No user with the email "${email}"`)
  }
}

/** Compte démo ou anonymisé : il ne reçoit jamais l'accès au back-office. */
export class PlatformAdminIneligibleError extends Error {
  name = 'PlatformAdminIneligibleError'
  constructor(
    readonly email: string,
    readonly reason: 'demo' | 'anonymized'
  ) {
    super(`"${email}" is a ${reason} account and cannot be a platform admin`)
  }
}
