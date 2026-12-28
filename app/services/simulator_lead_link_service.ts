import SimulatorFollowUpConsent from '#models/simulator_follow_up_consent'
import SimulatorLead from '#models/simulator_lead'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { SimulatorBoatInput } from '#shared/types/simulator'
import env from '#start/env'
import { boatFromLead } from '#utils/simulator_lead_boat'
import encryption from '@adonisjs/core/services/encryption'

const CONFIRM_PURPOSE = 'simulator_follow_up_confirm'
const UNSUBSCRIBE_PURPOSE = 'simulator_unsubscribe'
const SIGNUP_PURPOSE = 'simulator_signup'

/**
 * Liens signés des e-mails du simulateur (#1314). Leur URL commence par la
 * langue du lead : la page s'ouvre dans celle de l'e-mail, même sans cookie.
 */
export default class SimulatorLeadLinkService {
  #url(lead: SimulatorLead, path: string): string {
    return `${env.get('APP_URL')}/${toAppLocale(lead.locale)}/simulator/${path}`
  }

  confirmToken(consentId: string): string {
    return encryption.getMessageVerifier().sign({ consentId }, undefined, CONFIRM_PURPOSE)
  }

  confirmUrl(lead: SimulatorLead, consent: SimulatorFollowUpConsent): string {
    return this.#url(lead, `confirm/${this.confirmToken(consent.id)}`)
  }

  async resolveConfirmToken(token: string): Promise<SimulatorFollowUpConsent | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ consentId?: unknown }>(token, CONFIRM_PURPOSE)
    if (!payload || typeof payload.consentId !== 'string') return null
    return SimulatorFollowUpConsent.find(payload.consentId)
  }

  unsubscribeToken(leadId: string): string {
    return encryption.getMessageVerifier().sign({ leadId }, undefined, UNSUBSCRIBE_PURPOSE)
  }

  unsubscribeUrl(lead: SimulatorLead): string {
    return this.#url(lead, `unsubscribe/${this.unsubscribeToken(lead.id)}`)
  }

  async resolveUnsubscribeToken(token: string): Promise<SimulatorLead | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ leadId?: unknown }>(token, UNSUBSCRIBE_PURPOSE)
    if (!payload || typeof payload.leadId !== 'string') return null
    return SimulatorLead.find(payload.leadId)
  }

  /**
   * Bouton des e-mails, avec le bateau simulé : inscription, ou ajout à la flotte
   * si l'adresse a un compte au moment du clic. Le jeton porte le bateau : chaque
   * e-mail garde le sien, même après une autre simulation ou la purge du lead.
   */
  signupUrl(lead: SimulatorLead): string {
    // Un lead antérieur à #1314 n'a pas de quoi créer un bateau exact.
    if (lead.yearBuilt === null || lead.navigationCategory === null) {
      return `${env.get('APP_URL')}/signup`
    }
    const token = encryption
      .getMessageVerifier()
      .sign({ boat: boatFromLead(lead), leadId: lead.id }, undefined, SIGNUP_PURPOSE)
    return this.#url(lead, `signup/${token}`)
  }

  /** `lead` est `null` s'il a été purgé depuis l'envoi. */
  async resolveSignupToken(
    token: string
  ): Promise<{ boat: SimulatorBoatInput; lead: SimulatorLead | null } | null> {
    const payload = encryption
      .getMessageVerifier()
      .unsign<{ boat?: SimulatorBoatInput; leadId?: string }>(token, SIGNUP_PURPOSE)
    if (!payload?.boat || !payload.leadId) return null
    return { boat: payload.boat, lead: await SimulatorLead.find(payload.leadId) }
  }
}
