import { createHash } from 'node:crypto'
import edge from 'edge.js'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import SimulatorLead from '#models/simulator_lead'
import SendEmail, { type SendEmailPayload } from '#jobs/send_email'
import QueueDedupService from '#services/queue_dedup_service'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import { formatCurrency } from '#shared/helpers/number_format'
import { boatFromLead } from '#utils/simulator_lead_boat'
import { computeSimulatorCosts } from '#shared/simulator_costs'

interface Payload {
  leadId: string
}

/**
 * Rapport d'estimation envoyé après une simulation publique. Sujet, texte,
 * libellés de catégories et montants suivent la langue du lead via `i18n`, que
 * le gabarit Edge reçoit dans son état pour ses `t()` (#863).
 */
@inject()
export default class SendSimulatorReportJob extends Job<Payload> {
  static options: JobOptions = {
    queue: 'emails',
    maxRetries: 3,
  }

  constructor(
    private dedup: QueueDedupService,
    private links: SimulatorLeadLinkService,
    private followUps: SimulatorFollowUpService
  ) {
    super()
  }

  async execute() {
    const lead = await SimulatorLead.find(this.payload.leadId)
    if (!lead) {
      logger.warn({ leadId: this.payload.leadId }, 'SendSimulatorReportJob: lead not found')
      return
    }

    const i18n = i18nManager.locale(lead.locale)
    const input = boatFromLead(lead)
    const breakdown = computeSimulatorCosts(input)
    const money = (value: number) => formatCurrency(value, lead.locale, { fractionDigits: 0 })
    const signupUrl = this.links.signupUrl(lead)
    // Déjà un compte : le bouton propose d'ajouter le bateau, pas de s'inscrire.
    const hasAccount = await this.followUps.hasAccount(lead)
    // Rien à arrêter sans accord : le rapport seul a été demandé (#1314).
    const consent = await this.followUps.current(lead.id)
    const unsubscribeUrl = consent && !hasAccount ? this.links.unsubscribeUrl(lead) : null
    // Tant que l'accord n'est pas confirmé depuis cette boîte, aucune relance ne part.
    const confirmUrl =
      consent && !consent.confirmedAt && !hasAccount ? this.links.confirmUrl(lead, consent) : null

    const totalMinFormatted = money(breakdown.totalMin)
    const totalMaxFormatted = money(breakdown.totalMax)

    const subject = i18n.t('marketing.emails.simulatorReport.subject')
    const body = i18n.t(`marketing.emails.simulatorReport.${hasAccount ? 'textAccount' : 'text'}`, {
      totalMin: totalMinFormatted,
      totalMax: totalMaxFormatted,
      signupUrl,
    })
    const text = [
      body,
      confirmUrl && `${i18n.t('marketing.emails.simulatorReport.confirmText')}\n${confirmUrl}`,
      unsubscribeUrl && `${i18n.t('marketing.emails.shared.unsubscribe')}\n${unsubscribeUrl}`,
    ]
      .filter(Boolean)
      .join('\n\n')

    const categories = breakdown.categories.map((cat) => ({
      key: cat.key,
      label: i18n.t(`marketing.emails.simulatorReport.categories.${cat.key}`),
      minFormatted: money(cat.minCost),
      maxFormatted: money(cat.maxCost),
    }))

    const html = await edge.render('emails/simulator_report', {
      i18n,
      categories,
      totalMinFormatted,
      totalMaxFormatted,
      signupUrl,
      hasAccount,
      confirmUrl,
      unsubscribeUrl,
    })

    // Une clé par simulation, pas par adresse : une clé n'est jamais purgée, une
    // seconde simulation n'envoyait donc plus rien (#1310). Le jour vient du lead, pas de
    // l'horloge, pour qu'un rejeu du job garde la même clé. Le contenu est la simulation
    // et l'accord demandé : cocher la case après coup renvoie le rapport, avec son lien
    // de confirmation, mais confirmer n'en renvoie pas.
    const day = lead.updatedAt.toUTC().toISODate()
    const content = createHash('sha256')
      .update(JSON.stringify({ locale: lead.locale, input, breakdown, consent: consent?.id }))
      .digest('hex')
      .slice(0, 16)
    const key = `simulator-report:${lead.id}:${day}:${content}`

    const emailPayload: SendEmailPayload = {
      to: lead.email,
      subject,
      text,
      html,
      listUnsubscribeUrl: unsubscribeUrl ?? undefined,
      correlationId: key,
      dedupKey: key,
    }

    await this.dedup.enqueueUnique({
      key,
      jobName: SendEmail.name,
      queue: 'emails',
      payload: emailPayload,
      dispatch: async (p) => {
        await SendEmail.dispatch(p)
      },
    })
  }
}
