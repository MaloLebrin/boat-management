import SimulatorFollowUpConsent from '#models/simulator_follow_up_consent'
import SimulatorLead from '#models/simulator_lead'
import { mailboxSql } from '#utils/email_mailbox'
import { SIMULATOR_FOLLOW_UP_DELAYS } from '#utils/simulator_follow_up_sequence'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/** Durée d'une séquence de relances : la dernière part à J+7. */
const SEQUENCE_DAYS = SIMULATOR_FOLLOW_UP_DELAYS.d7

/** Accord pour les relances du simulateur : demande, confirmation, retrait (#1314). */
export default class SimulatorFollowUpService {
  /**
   * Enregistre la réponse donnée avec une simulation ; la dernière vaut. Un accord
   * en attente ou dont la séquence court encore est gardé, sinon un nouveau est
   * demandé : chaque accord donne droit à sa propre séquence.
   */
  async recordAnswer(lead: SimulatorLead, agreed: boolean): Promise<void> {
    if (!agreed) return this.withdraw(lead.id)

    await db.transaction(async (trx) => {
      // Deux envois simultanés du formulaire ne doivent pas créer deux accords.
      await SimulatorLead.query({ client: trx }).where('id', lead.id).forUpdate().firstOrFail()
      const current = await SimulatorFollowUpConsent.query({ client: trx })
        .where('simulatorLeadId', lead.id)
        .whereNull('withdrawnAt')
        .orderBy('requestedAt', 'desc')
        .first()
      const sequenceStart = DateTime.now().minus({ days: SEQUENCE_DAYS })
      if (current && (!current.confirmedAt || current.confirmedAt > sequenceStart)) return

      await SimulatorFollowUpConsent.create(
        { simulatorLeadId: lead.id, requestedAt: DateTime.now() },
        { client: trx }
      )
    })
  }

  /** Le dernier accord non retiré, confirmé ou non. */
  async current(leadId: string): Promise<SimulatorFollowUpConsent | null> {
    return SimulatorFollowUpConsent.query()
      .where('simulatorLeadId', leadId)
      .whereNull('withdrawnAt')
      .orderBy('requestedAt', 'desc')
      .first()
  }

  /**
   * Confirme l'accord et programme ses relances. Le job est relancé à chaque
   * appel : ses clés de déduplication évitent les doublons, et un premier envoi en
   * file raté se rattrape en confirmant de nouveau. `false` si l'accord est retiré.
   */
  async confirm(consent: SimulatorFollowUpConsent): Promise<boolean> {
    await SimulatorFollowUpConsent.query()
      .where('id', consent.id)
      .whereNull('withdrawnAt')
      .whereNull('confirmedAt')
      .update({ confirmedAt: DateTime.now() })
    await consent.refresh()
    if (consent.withdrawnAt || !consent.confirmedAt) return false

    // Import différé : le job d'envoi dépend de ce service.
    const { default: SendSimulatorNurturingJob } =
      await import('#jobs/send_simulator_nurturing_job')
    await SendSimulatorNurturingJob.dispatch({ consentId: consent.id })
    return true
  }

  /** Retire tout accord en cours. La ligne reste : elle garde la preuve de l'accord. */
  async withdraw(leadId: string): Promise<void> {
    await SimulatorFollowUpConsent.query()
      .where('simulatorLeadId', leadId)
      .whereNull('withdrawnAt')
      .update({ withdrawnAt: DateTime.now() })
  }

  /**
   * Le lead à relancer, ou `null` si rien n'est dû : accord non confirmé ou
   * retiré, lead purgé, ou compte créé à cette adresse. À lire à l'envoi.
   * `consentId` manque aux jobs mis en file avant #1314.
   */
  async leadToFollowUp(consentId: string | undefined): Promise<SimulatorLead | null> {
    if (!consentId) return null
    const consent = await SimulatorFollowUpConsent.query()
      .where('id', consentId)
      .whereNotNull('confirmedAt')
      .whereNull('withdrawnAt')
      .preload('simulatorLead')
      .first()
    if (!consent) return null

    const lead = consent.simulatorLead
    return (await this.hasAccount(lead)) ? null : lead
  }

  /** Un compte existe à l'adresse du lead : on lui propose d'ajouter le bateau, pas de s'inscrire. */
  async hasAccount(lead: SimulatorLead): Promise<boolean> {
    const account = await db
      .from('users as u')
      .joinRaw(`join simulator_leads l on ${mailboxSql('u.email')} = ${mailboxSql('l.email')}`)
      .where('l.id', lead.id)
      .whereNull('u.anonymized_at')
      .select('u.id')
      .first()
    return account !== null
  }
}
