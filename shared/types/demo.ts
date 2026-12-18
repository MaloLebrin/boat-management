/**
 * Portée d'un e-mail, telle que le verrou du compte démo la lit : le
 * destinataire, et l'organisation dont l'envoi émane quand il en a une.
 */
export interface DemoMailScope {
  to: string
  organizationId?: number | null
}
