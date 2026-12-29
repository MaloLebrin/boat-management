import edge from 'edge.js'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import type { I18n } from '@adonisjs/i18n'
import type SimulatorLead from '#models/simulator_lead'
import SendEmail from '#jobs/send_email'
import QueueDedupService from '#services/queue_dedup_service'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import type { SimulatorEmailLinks, SimulatorFollowUpStep } from '#shared/types/simulator'
import { formatCurrency } from '#shared/helpers/number_format'

export interface SendSimulatorNurturingEmailPayload {
  /** Absent d'un job mis en file avant #1314 : il n'y a alors pas d'accord. */
  consentId?: string
  step: SimulatorFollowUpStep
  dedupKey: string
}

/**
 * Rédige une relance J+3 (conseils) ou J+7 (rappel de l'estimation) le jour de
 * son envoi, depuis le lead à jour, si l'accord tient toujours et qu'aucun compte
 * n'a été créé entre-temps (#1314). Sujets, textes et montants suivent la langue
 * du lead via `i18n`, que les gabarits Edge reçoivent pour leurs `t()` (#863).
 */
@inject()
export default class SendSimulatorNurturingEmail extends Job<SendSimulatorNurturingEmailPayload> {
  static options: JobOptions = {
    queue: 'emails',
    maxRetries: 3,
  }

  constructor(
    private dedup: QueueDedupService,
    private followUps: SimulatorFollowUpService,
    private links: SimulatorLeadLinkService
  ) {
    super()
  }

  async execute() {
    const { consentId, step, dedupKey } = this.payload
    const lead = await this.followUps.leadToFollowUp(consentId)
    if (!lead) {
      logger.info({ consentId, step }, 'SendSimulatorNurturingEmail: no longer due, skipping')
      return
    }

    const i18n = i18nManager.locale(lead.locale)
    const links = {
      signupUrl: this.links.signupUrl(lead),
      unsubscribeUrl: this.links.unsubscribeUrl(lead),
    }
    const content = step === 'd3' ? await this.#d3(i18n, links) : await this.#d7(lead, i18n, links)
    const unsubscribeLabel = i18n.t('marketing.emails.shared.unsubscribe')

    // La clé est déjà réservée par la programmation : `SendEmail` la suit et
    // ignore un rejeu une fois l'e-mail parti.
    await SendEmail.dispatch({
      to: lead.email,
      ...content,
      text: `${content.text}\n\n${unsubscribeLabel}\n${links.unsubscribeUrl}`,
      listUnsubscribeUrl: links.unsubscribeUrl,
      correlationId: dedupKey,
      dedupKey,
    })
  }

  async failed(error: Error) {
    await this.dedup.markFailed(this.payload.dedupKey, error)
  }

  async #d3(i18n: I18n, links: SimulatorEmailLinks) {
    const tips = ['1', '2', '3'].map((n) => ({
      title: i18n.t(`marketing.emails.nurturingD3.tips.${n}.title`),
      body: i18n.t(`marketing.emails.nurturingD3.tips.${n}.body`),
    }))

    return {
      subject: i18n.t('marketing.emails.nurturingD3.subject'),
      text: i18n.t('marketing.emails.nurturingD3.text', { signupUrl: links.signupUrl }),
      html: await edge.render('emails/nurturing_d3', { i18n, tips, ...links }),
    }
  }

  async #d7(lead: SimulatorLead, i18n: I18n, links: SimulatorEmailLinks) {
    const totalMin = formatCurrency(lead.totalMin, lead.locale, { fractionDigits: 0 })
    const totalMax = formatCurrency(lead.totalMax, lead.locale, { fractionDigits: 0 })

    return {
      subject: i18n.t('marketing.emails.nurturingD7.subject'),
      text: i18n.t('marketing.emails.nurturingD7.text', {
        totalMin,
        totalMax,
        signupUrl: links.signupUrl,
      }),
      html: await edge.render('emails/nurturing_d7', { i18n, totalMin, totalMax, ...links }),
    }
  }
}
