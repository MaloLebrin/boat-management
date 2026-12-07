/**
 * Contexte résolu par `BoatContextService` pour les routes « sous » un bateau
 * (`/boats/:boatId/…`). Générique sur les modèles : `shared/types` est inclus
 * par le tsconfig du front, qui ne connaît pas les modèles Lucid.
 */
export interface BoatContext<U, B> {
  user: U
  boat: B
}

/**
 * Ce que les props différées de la fiche bateau partagent, résolu une fois
 * par `BoatShowPageService.build()` (#1063). `S` est la source d'instruments.
 */
export interface BoatShowPageScope<U, B, S> extends BoatContext<U, B> {
  instrumentsEnabled: boolean
  instrumentSource: S | null
  canManageInstruments: boolean
  canIngestTelemetry: boolean
}

export interface BoatReservationContext<U, B, R> extends BoatContext<U, B> {
  reservation: R
}
