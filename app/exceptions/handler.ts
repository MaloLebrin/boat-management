import app from '@adonisjs/core/services/app'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'
import { QuotaExceededError, quotaFlashKey } from '#exceptions/quota_errors'
import { UserNotInOrganizationError } from '#exceptions/organization_errors'
import { DomainError, DOMAIN_ERROR_STATUS } from '#exceptions/domain_error'
import type { DomainErrorBody } from '#shared/types/domain_error'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { errors as bouncerErrors } from '@adonisjs/bouncer'
import { errors as shieldErrors } from '@adonisjs/shield'

/**
 * Méthodes pour lesquelles Bouncer redirige déjà en arrière avec un flash
 * d'erreur (comportement Inertia-friendly conservé, cf. `AuthorizationException`).
 * Tout le reste (GET/HEAD) atterrissait sur un `send('Access denied')` brut.
 */
const FORM_SUBMISSION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Routes dont le dépassement de débit rend un flash d'erreur plutôt qu'une 429
 * brute, par nom de route → clé i18n.
 *
 * Une allowlist et non une règle générale : toutes les routes throttlées ne
 * veulent pas de ce traitement. Les trois POST publics du simulateur et les
 * chats IA publics répondent à du JavaScript qui lit le statut, pas à un
 * formulaire classique — leur rendre une 302 masquerait le refus au lieu de le
 * signaler. Ici, ce sont des écrans de formulaire pleine page : une 429 brute
 * y est un cul-de-sac (#766).
 */
const PUBLIC_AI_ROUTE_PREFIXES = ['public_diagnosis.', 'public_part_search.'] as const

/** Chats IA publics (#602, #634) : la page 429 propose l'inscription. */
function offersPublicAiSignup(routeName: string | undefined): boolean {
  if (!routeName) return false
  return PUBLIC_AI_ROUTE_PREFIXES.some((prefix) => routeName.startsWith(prefix))
}

const RATE_LIMIT_FLASH_ROUTES: Record<string, string> = {
  'demo.login': 'flash.demo.rateLimitError',
  'signup.store': 'flash.auth.signupRateLimit',
  // Inscription depuis une invitation (#1112) : même limiteur, même message.
  'invitations.register': 'flash.auth.signupRateLimit',
  // Formulaire de demande de la page publique de réservation (#881).
  'book.request': 'flash.publicBooking.rateLimit',
}

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * In debug mode, the exception handler will display verbose errors
   * with pretty printed stack traces.
   */
  protected debug = !app.inProduction

  /**
   * Status pages are used to display a custom HTML pages for certain error
   * codes. You might want to enable them in production only, but feel
   * free to enable them in development as well.
   */
  protected renderStatusPages = app.inProduction

  /**
   * Status pages is a collection of error code range and a callback
   * to return the HTML contents to send as a response.
   */
  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '401..403': (_, { inertia }) => inertia.render('errors/forbidden', {}),
    // `E_BAD_CSRF_TOKEN` et `E_TOO_MANY_REQUESTS` portent leur propre `handle()`
    // et n'atteignent pas ces entrées. Le `handle()` ci-dessous les rend
    // explicitement — même raison que le 403 Bouncer (#458).
    '419': (_, { inertia }) => inertia.render('errors/session_expired', {}),
    '429': (_, { inertia }) =>
      inertia.render('errors/too_many_requests', { retryAfter: 0, offerSignup: false }),
    '404': (_, { inertia }) => inertia.render('errors/not_found', {}),
    '500..599': (_, { inertia }) => inertia.render('errors/server_error', {}),
  }

  /**
   * The method is used for handling errors and returning
   * response to the client
   */
  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS) {
      const flashKey = ctx.route?.name ? RATE_LIMIT_FLASH_ROUTES[ctx.route.name] : undefined
      if (flashKey) {
        ctx.session.flash('error', ctx.i18n.t(flashKey))
        return ctx.response.redirect().back()
      }
    }
    // Le compteur de connexion **par IP** (#767). Le compteur par compte, lui,
    // est consommé dans `SessionController.store` et flashe la **même** clé :
    // distinguer les deux ferait du refus un signal sur l'activité visant ce
    // compte. Une 429 brute sur un formulaire pleine page est par ailleurs un
    // cul-de-sac — le visiteur perd sa saisie.
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS && ctx.route?.name === 'login.store') {
      ctx.session.flash('error', ctx.i18n.t('flash.auth.loginRateLimit'))
      return ctx.response.redirect().back()
    }
    // Les routes ci-dessus ont déjà répondu par un flash. Pour le reste, un
    // HTML (visite Inertia comprise) reçoit la page ; le JSON garde le corps
    // du limiteur, en-tête `Retry-After` inclus.
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS && this.rendersHtmlErrorPage(ctx)) {
      const headers = error.getDefaultHeaders()
      for (const [name, value] of Object.entries(headers)) {
        ctx.response.header(name, String(value))
      }
      ctx.response.header('Cache-Control', 'no-store')
      const page = await ctx.inertia.render('errors/too_many_requests', {
        retryAfter: error.response.availableIn,
        offerSignup: offersPublicAiSignup(ctx.route?.name),
      })
      return ctx.response.status(429).send(page)
    }
    // `/api/**` (plugin Signal K, #994) : un client machine reçoit un 429 JSON,
    // `Retry-After` compris, même sans en-tête `Accept`.
    if (
      error instanceof limiterErrors.E_TOO_MANY_REQUESTS &&
      ctx.request.url().startsWith('/api/')
    ) {
      for (const [name, value] of Object.entries(error.getDefaultHeaders())) {
        ctx.response.header(name, String(value))
      }
      return ctx.response
        .status(429)
        .json({ error: 'rate_limited', retryAfter: error.response.availableIn })
    }
    if (error instanceof QuotaExceededError) {
      ctx.session.flash('error', ctx.i18n.t(quotaFlashKey(error)))
      // Upsell (issue #418) : le toast d'erreur quota expose une action « Voir les
      // offres » vers /settings/billing plutôt qu'un simple message éphémère.
      ctx.session.flash('errorAction', '/settings/billing')
      return ctx.response.redirect().back()
    }
    // Utilisateur authentifié sans organisation sur une route gatée (#279) :
    // redirection propre vers l'accueil plutôt qu'un 500 (TypeError sur PLAN_LIMITS).
    if (error instanceof UserNotInOrganizationError) {
      ctx.session.flash('error', ctx.i18n.t('flash.organization.required'))
      return ctx.response.redirect('/')
    }
    // Erreur métier (#1061) : traduite ici une fois pour toutes, au lieu d'un
    // `catch` par action de controller. `/api/**` répond en JSON, tout le reste
    // est un écran Inertia : flash + redirection.
    if (error instanceof DomainError) {
      const message = ctx.i18n.t(error.flashKey, error.flashParams)
      if (ctx.request.url().startsWith('/api/')) {
        const body: DomainErrorBody = { error: error.kind, message }
        return ctx.response.status(DOMAIN_ERROR_STATUS[error.kind]).json(body)
      }
      ctx.session.flash('error', message)
      if (error.redirectTo && error.forwardQueryString === false) {
        return ctx.response.redirect().withQs(false).toPath(error.redirectTo)
      }
      if (error.redirectTo) return ctx.response.redirect(error.redirectTo)
      return ctx.response.redirect().back()
    }
    // `E_BAD_CSRF_TOKEN` est auto-gérée : son `handle()` flashe et redirige
    // (statut 403 sur la classe). Inertia 2.3 ne rejoue pas un 419 — seul le
    // 409 accompagné de `x-inertia-location` est spécial. On rend donc la page
    // nous-mêmes, en 419, pour qu'elle ne tombe pas dans la plage 401..403.
    // Le brouillon n'est pas restauré : Shield ne réinjecte les anciennes
    // valeurs que hors visite Inertia, et cette page remplace le formulaire.
    if (error instanceof shieldErrors.E_BAD_CSRF_TOKEN && this.rendersHtmlErrorPage(ctx)) {
      ctx.response.header('Cache-Control', 'no-store')
      const page = await ctx.inertia.render('errors/session_expired', {})
      return ctx.response.status(419).send(page)
    }
    // ACL refusée sur une navigation (#458) : `E_AUTHORIZATION_FAILURE` porte sa
    // propre méthode `handle()`, que le handler de base appelle *avant* les
    // `statusPages` — un GET HTML recevait donc « Access denied » en texte nu,
    // sans layout ni i18n. On rend la page Inertia 403 à la place ; les
    // soumissions de formulaire et les clients JSON gardent le comportement
    // Bouncer (flash + redirect back, ou payload d'erreur).
    if (
      error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE &&
      this.rendersForbiddenPage(error, ctx)
    ) {
      // Contrairement à un contrôleur, la valeur retournée par le handler n'est
      // pas convertie en corps de réponse : on l'envoie explicitement.
      const page = await ctx.inertia.render('errors/forbidden', {})
      return ctx.response.status(403).send(page)
    }
    return super.handle(error, ctx)
  }

  /**
   * Vrai pour une réponse HTML, y compris une visite Inertia et une requête
   * sans en-tête `Accept` (le limiteur traite ce dernier cas comme du HTML).
   * Contrairement au 403, les soumissions de formulaire sont incluses : c'est
   * précisément un POST qui expire ou qui dépasse un quota.
   */
  private rendersHtmlErrorPage(ctx: HttpContext): boolean {
    // `/api/**` (plugin Signal K, #994) répond toujours en JSON, quel que soit l'`Accept`.
    if (ctx.request.url().startsWith('/api/')) return false
    if (!('inertia' in ctx)) return false
    const accepted = ctx.request.accepts(['html', 'application/vnd.api+json', 'json'])
    return accepted === 'html' || accepted === null
  }

  /**
   * Vrai pour une navigation HTML (y compris une visite Inertia) qui n'est pas
   * une soumission de formulaire. `request.accepts()` renvoie `null` quand aucun
   * en-tête `Accept` n'est fourni : Bouncer traite ce cas comme du HTML, on fait
   * de même pour rester aligné.
   *
   * Une policy peut refuser avec un autre statut (`AuthorizationResponse.deny`) :
   * dans ce cas la page 403 mentirait, on laisse la chaîne d'origine répondre.
   */
  private rendersForbiddenPage(
    error: InstanceType<typeof bouncerErrors.E_AUTHORIZATION_FAILURE>,
    ctx: HttpContext
  ): boolean {
    if (!('inertia' in ctx)) return false
    if ((error.response.status ?? 403) !== 403) return false
    if (FORM_SUBMISSION_METHODS.has(ctx.request.method())) return false
    const accepted = ctx.request.accepts(['html', 'application/vnd.api+json', 'json'])
    return accepted === 'html' || accepted === null
  }

  /**
   * The method is used to report error to the logging service or
   * the a third party error monitoring service.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    // Flux métier géré (redirection dans handle()) — ne pas le journaliser comme
    // une erreur serveur 500 (évite le bruit et les fausses alertes). Cf. #279.
    if (error instanceof UserNotInOrganizationError || error instanceof DomainError) {
      return
    }
    return super.report(error, ctx)
  }
}
