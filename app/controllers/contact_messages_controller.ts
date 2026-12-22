import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import ContactMessageService from '#services/contact_message_service'
import MarketingContentService from '#services/marketing_content_service'
import { toContactFormRefusal } from '#transformers/contact_transformer'
import { contactMessageValidator } from '#validators/contact'

@inject()
export default class ContactMessagesController {
  constructor(
    private contactMessageService: ContactMessageService,
    private content: MarketingContentService
  ) {}

  /**
   * Formulaire de contact public (#450) — répond par redirection Inertia,
   * le message de succès est lu depuis le flash par la page.
   *
   * Un envoi natif refusé (avant l'hydratation, #1246) reçoit la page en
   * réponse directe : la saisie peut dépasser les 4 Ko du cookie de session,
   * que le navigateur jetterait avec les erreurs.
   */
  async store({ request, response, session, i18n, inertia }: HttpContext) {
    const [error, payload] = await request.tryValidateUsing(contactMessageValidator)
    if (error) {
      if (request.header('x-inertia') || request.accepts(['html', 'json']) !== 'html') throw error
      response.status(422)
      return inertia.render('marketing/contact', {
        t: this.content.contactPage(i18n),
        contactSent: false,
        contactRefusal: toContactFormRefusal(request.body(), error.messages),
      })
    }

    await this.contactMessageService.create({
      ...payload,
      locale: payload.locale ?? i18n.locale,
      ipAddress: request.ip(),
    })

    session.flash('contactMessageSent', true)

    return response.redirect().back()
  }
}
