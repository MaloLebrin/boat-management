import Organization from '#models/organization'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { DemoMailScope } from '#shared/types/demo'
import logger from '@adonisjs/core/services/logger'

/**
 * Le compte démo ne reçoit ni n'envoie d'e-mail. Un e-mail est écarté :
 *  - s'il est adressé à `DEMO_EMAIL` (réception) ;
 *  - s'il émane de l'organisation démo (envoi) : facture, relance, contrat,
 *    état des lieux, invitation, réponse à une demande de réservation… —
 *    sans quoi un visiteur anonyme de `/demo` pourrait écrire à n'importe
 *    quelle adresse au nom de FleetAi.
 *
 * L'organisation démo est recréée à chaque réinitialisation : son id change,
 * on la retrouve donc par son slug à chaque contrôle.
 */
export default class DemoMailGuardService {
  isDemoRecipient(to: string): boolean {
    return to.trim().toLowerCase() === DEMO_EMAIL
  }

  async isDemoOrganization(organizationId: number): Promise<boolean> {
    const org = await Organization.query()
      .where('id', organizationId)
      .where('slug', DEMO_ORG_SLUG)
      .select('id')
      .first()
    return org !== null
  }

  /** `true` si l'e-mail doit partir ; sinon l'écart est journalisé. */
  async allows(scope: DemoMailScope): Promise<boolean> {
    const blocked =
      this.isDemoRecipient(scope.to) ||
      (scope.organizationId !== undefined &&
        scope.organizationId !== null &&
        (await this.isDemoOrganization(scope.organizationId)))
    if (blocked) {
      logger.info({ organizationId: scope.organizationId }, 'Email skipped: demo account')
    }
    return !blocked
  }
}
