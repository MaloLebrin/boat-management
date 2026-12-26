import edge from 'edge.js'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import type { I18n } from '@adonisjs/i18n'
import SimulatorLead from '#models/simulator_lead'
import SendEmail from '#jobs/send_email'
import QueueDedupService from '#services/queue_dedup_service'
import { formatCurrency } from '#shared/helpers/number_format'
import env from '#start/env'

export interface SendSimulatorNurturingEmailPayload {
  leadId: string
  step: 'd3' | 'd7'
  dedupKey: string
}

/**
 * Rédige une relance J+3 (conseils) ou J+7 (rappel de l'estimation) le jour de
 * son envoi, depuis le lead à jour. Sujets, textes et montants suivent la langue
 * du lead via `i18n`, que les gabarits Edge reçoivent pour leurs `t()` (#863).
 */
@inject()
export default class SendSimulatorNurturingEmail extends Job<SendSimulatorNurturingEmailPayload> {
  static options: JobOptions = {
    queue: 'emails',
    maxRetries: 3,
  }

  constructor(private dedup: QueueDedupService) {
    super()
  }

  async execute() {
    const { leadId, step, dedupKey } = this.payload
    const lead = await SimulatorLead.find(leadId)
    if (!lead) {
      logger.warn({ leadId, step }, 'SendSimulatorNurturingEmail: lead not found')
      return
    }

    const i18n = i18nManager.locale(lead.locale)
    const content = step === 'd3' ? await this.#d3(i18n) : await this.#d7(lead, i18n)

    // La clé est déjà réservée par la programmation : `SendEmail` la suit et
    // ignore un rejeu une fois l'e-mail parti.
    await SendEmail.dispatch({
      to: lead.email,
      ...content,
      correlationId: dedupKey,
      dedupKey,
    })
  }

  async failed(error: Error) {
    await this.dedup.markFailed(this.payload.dedupKey, error)
  }

  async #d3(i18n: I18n) {
    const appUrl = env.get('APP_URL')
    const tips = ['1', '2', '3'].map((n) => ({
      title: i18n.t(`marketing.emails.nurturingD3.tips.${n}.title`),
      body: i18n.t(`marketing.emails.nurturingD3.tips.${n}.body`),
    }))

    return {
      subject: i18n.t('marketing.emails.nurturingD3.subject'),
      text: i18n.t('marketing.emails.nurturingD3.text', { signupUrl: `${appUrl}/signup` }),
      html: await edge.render('emails/nurturing_d3', { i18n, tips, appUrl }),
    }
  }

  async #d7(lead: SimulatorLead, i18n: I18n) {
    const appUrl = env.get('APP_URL')
    const totalMin = formatCurrency(lead.totalMin, lead.locale, { fractionDigits: 0 })
    const totalMax = formatCurrency(lead.totalMax, lead.locale, { fractionDigits: 0 })

    return {
      subject: i18n.t('marketing.emails.nurturingD7.subject'),
      text: i18n.t('marketing.emails.nurturingD7.text', {
        totalMin,
        totalMax,
        signupUrl: `${appUrl}/signup`,
      }),
      html: await edge.render('emails/nurturing_d7', { i18n, totalMin, totalMax, appUrl }),
    }
  }
}
