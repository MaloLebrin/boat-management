import { DomainError } from '#exceptions/domain_error'

export class PortNotFoundError extends Error {
  name = 'PortNotFoundError'
}

export class PortHasBoatsError extends Error {
  name = 'PortHasBoatsError'
}

export class PontoonNotFoundError extends Error {
  name = 'PontoonNotFoundError'
}

export class PontoonHasBoatsError extends Error {
  name = 'PontoonHasBoatsError'
}

export class MouillageNotFoundError extends Error {
  name = 'MouillageNotFoundError'
}

export class MouillageHasBoatsError extends Error {
  name = 'MouillageHasBoatsError'
}

/**
 * Refus de supprimer un port, un ponton ou un mouillage dont une place est
 * encore tenue par une escale `expected`/`arrived` ou un contrat actif (#1181).
 * `marina_stays` et `mooring_contracts` sont en `ON DELETE CASCADE` sur
 * `port_id`/`spot_id` : sans ce refus, la suppression effaçait ces réservations
 * — même facturées — sans prévenir. Premières erreurs du domaine à étendre
 * `DomainError` : le handler les traduit, les controllers ne les rattrapent pas.
 * Elles renvoient à la fiche du port, comme `*HasBoatsError`, sans dépendre du
 * `referer` (absent, `back()` retomberait sur `/`).
 */
export class PortHasActiveBookingError extends DomainError {
  name = 'PortHasActiveBookingError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.ports.hasActiveBooking'
  readonly redirectTo: string

  constructor(portId: number) {
    super()
    this.redirectTo = `/ports/${portId}`
  }
}

export class PontoonHasActiveBookingError extends DomainError {
  name = 'PontoonHasActiveBookingError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.pontoons.hasActiveBooking'
  readonly redirectTo: string

  constructor(portId: number) {
    super()
    this.redirectTo = `/ports/${portId}`
  }
}

export class MouillageHasActiveBookingError extends DomainError {
  name = 'MouillageHasActiveBookingError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.mouillages.hasActiveBooking'
  readonly redirectTo: string

  constructor(portId: number) {
    super()
    this.redirectTo = `/ports/${portId}`
  }
}

export class SpotNotFoundError extends Error {
  name = 'SpotNotFoundError'
}

/**
 * Refus de supprimer une place occupée (#720), par symétrie avec
 * `PontoonHasBoatsError` : sans elle, `boats.spot_id ON DELETE SET NULL`
 * démarrait le bateau en silence. Porte le nom du bateau pour que le flash
 * dise lequel libérer.
 */
export class SpotHasBoatError extends Error {
  name = 'SpotHasBoatError'

  constructor(readonly boatName: string) {
    super(`Spot is occupied by boat "${boatName}"`)
  }
}

/**
 * Refus de la cartographie de port lié au **profil** de l'organisation (compte
 * particulier), et non à son plan : aucun changement d'abonnement ne la
 * débloquera, d'où une erreur distincte de `QuotaExceededError` — le message
 * d'upsell vers un plan supérieur serait mensonger.
 */
export class PortsUnavailableForPrivateProfileError extends Error {
  name = 'PortsUnavailableForPrivateProfileError'
}
