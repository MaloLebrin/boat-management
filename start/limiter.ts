import limiter from '@adonisjs/limiter/services/main'
import { API_RATE_LIMIT_PER_MINUTE } from '#shared/constants/public_api'

/**
 * Les trois POST d'authentification ont chacun **leur** compteur (#767).
 *
 * Ils partageaient `authThrottle` : un utilisateur qui se trompait plusieurs
 * fois de mot de passe consommait le budget qui lui aurait permis de demander
 * un lien de réinitialisation — c'est-à-dire de se sortir d'affaire.
 *
 * Tous trois explicitent en plus leur clé. `authThrottle` était le seul
 * limiteur du fichier à ne pas le faire, et retombait sur la clé par défaut.
 */
export const loginThrottle = limiter.define('login_ip', (ctx) => {
  return limiter.allowRequests(10).every('1 minute').usingKey(`login_ip_${ctx.request.ip()}`)
})

// `POST /signup` (#766) : le seul des quatre POST du groupe `guest()` à n'avoir
// aucun limiteur, alors que c'est celui qui **écrit** — un utilisateur, une
// organisation, une adhésion, et les effets de bord du parcours de création.
//
// Fenêtre à l'heure plutôt qu'à la minute : une inscription légitime est un
// événement rare, et `authThrottle` (10/min) ne borne rien sur la durée.
//
// 5 et non 3 : l'arbitrage est le même que pour `simulatorLeadThrottle`, mais
// dans l'autre sens. Une marina qui ouvre les comptes de son équipe le jour de
// son onboarding est derrière une seule IP, et trois créations d'affilée sont
// un scénario ordinaire. 5/h laisse passer cette séance tout en ramenant le
// plafond quotidien de « illimité » à 120.
export const signupThrottle = limiter.define('signup', (ctx) => {
  return limiter.allowRequests(5).every('1 hour').usingKey(`signup_${ctx.request.ip()}`)
})

export const forgotPasswordThrottle = limiter.define('forgot_password', (ctx) => {
  return limiter.allowRequests(10).every('1 minute').usingKey(`forgot_pwd_${ctx.request.ip()}`)
})

export const resetPasswordThrottle = limiter.define('reset_password', (ctx) => {
  return limiter.allowRequests(10).every('1 minute').usingKey(`reset_pwd_${ctx.request.ip()}`)
})

/**
 * Consommation d'un lien de vérification d'adresse (#768).
 *
 * Cette route arrivait sur `authThrottle`, que #767 a éclaté en un compteur
 * par route : elle a donc le sien, au même budget que les trois ci-dessus.
 * Un compteur partagé ferait qu'un martèlement sur la connexion fermerait la
 * confirmation d'adresse, et réciproquement.
 */
export const emailVerificationConfirmThrottle = limiter.define(
  'email_verification_confirm',
  (ctx) => {
    return limiter
      .allowRequests(10)
      .every('1 minute')
      .usingKey(`email_verify_confirm_${ctx.request.ip()}`)
  }
)

/**
 * Compteur de connexion **par compte** (#767).
 *
 * Le bornage par IP ne couvre pas le credential stuffing distribué : 10
 * tentatives/minute/IP, mais depuis 200 IP résidentielles cela fait 2 000
 * tentatives/minute sur la même adresse, et le compteur de la victime
 * n'existait pas.
 *
 * Il n'est pas monté en middleware de route mais consommé dans
 * `SessionController.store` via `penalize()`, ce qui change tout :
 *
 * - seules les tentatives **en échec** décomptent — un utilisateur qui se
 *   connecte dix fois dans l'heure depuis plusieurs appareils n'est pas puni ;
 * - une connexion réussie **remet le compteur à zéro** ;
 * - au-delà du plafond, les identifiants ne sont même plus vérifiés.
 *
 * Fenêtre à l'heure : c'est la durée qui rend le stuffing distribué coûteux,
 * là où une fenêtre à la minute se contourne en ralentissant.
 */
export const LOGIN_ACCOUNT_LIMIT = { requests: 10, duration: '1 hour' } as const

export function loginAccountLimiter() {
  return limiter.use(LOGIN_ACCOUNT_LIMIT)
}

/**
 * Clé du compteur par compte.
 *
 * Normalisée comme le fait `User.normalizeEmail` (`app/models/user.ts`) :
 * sans ça, changer la casse de l'adresse suffirait à repartir d'un compteur
 * vierge.
 */
export function loginAccountKey(email: string): string {
  return `login_account_${email.trim().toLowerCase()}`
}
export const aiThrottle = limiter.define('ai', (ctx) => {
  return limiter
    .allowRequests(20)
    .every('1 minute')
    .usingKey(`ai_${ctx.auth.user?.id ?? ctx.request.ip()}`)
})

// Checkout d'abonnement (#955) : chaque envoi avec un code promo fait une
// recherche chez Stripe — sans borne, un compte vérifié pourrait énumérer les
// codes existants. Un admin qui souscrit essaie quelques codes, pas des centaines.
export const CHECKOUT_LIMIT = 10
export const checkoutThrottle = limiter.define('checkout', (ctx) => {
  return limiter
    .allowRequests(CHECKOUT_LIMIT)
    .every('1 minute')
    .usingKey(`checkout_${ctx.auth.user?.id ?? ctx.request.ip()}`)
})

export const demoThrottle = limiter.define('demo', (ctx) => {
  return limiter.allowRequests(5).every('1 minute').usingKey(`demo_${ctx.request.ip()}`)
})

// Formulaire de contact public (#450) : borne les envois pour éviter le spam.
export const contactThrottle = limiter.define('contact', (ctx) => {
  return limiter.allowRequests(5).every('10 minutes').usingKey(`contact_${ctx.request.ip()}`)
})

// Chat IA public de diagnostic (#602) : endpoint anonyme dont chaque requête
// déclenche un appel Mistral synchrone — plus strict que `aiThrottle`.
export const publicDiagnosisThrottle = limiter.define('public_diagnosis', (ctx) => {
  return limiter
    .allowRequests(6)
    .every('1 minute')
    .usingKey(`public_diag_${ctx.auth.user?.id ?? ctx.request.ip()}`)
})

// Chat IA public de recherche de références de pièces (#634, Phase 2) : même
// contrainte que le diagnostic public, avec son propre compteur — les deux
// features ne doivent pas se voler leur budget de requêtes.
export const publicPartSearchThrottle = limiter.define('public_part_search', (ctx) => {
  return limiter
    .allowRequests(6)
    .every('1 minute')
    .usingKey(`public_parts_${ctx.auth.user?.id ?? ctx.request.ip()}`)
})

// Les trois POST publics du simulateur (#731) : aucune authentification, et
// chacun écrit en base. Compteurs séparés — une rafale sur l'un ne doit pas
// consommer le budget des autres.
//
// `session` et `share` reprennent le débit du diagnostic public (6/min) : ils
// n'écrivent qu'une ligne, mais rien ne les borne côté client.
export const simulatorSessionThrottle = limiter.define('simulator_session', (ctx) => {
  return limiter
    .allowRequests(6)
    .every('1 minute')
    .usingKey(`simulator_session_${ctx.request.ip()}`)
})

export const simulatorShareThrottle = limiter.define('simulator_share', (ctx) => {
  return limiter.allowRequests(6).every('1 minute').usingKey(`simulator_share_${ctx.request.ip()}`)
})

// `lead` est le plus exposé des trois : il crée un prospect **et** déclenche
// deux jobs d'e-mail (`send_simulator_report_job`, `send_simulator_nurturing_job`).
// Même budget que le formulaire de contact — l'autre formulaire public qui
// envoie du courrier — et non celui des deux routes ci-dessus.
export const simulatorLeadThrottle = limiter.define('simulator_lead', (ctx) => {
  return limiter.allowRequests(5).every('10 minutes').usingKey(`simulator_lead_${ctx.request.ip()}`)
})

// Page publique de paiement d'une facture (#876) : chaque « Payer » ouvre une
// session Checkout chez Stripe pour le compte du loueur. Un client paie une
// fois ; au-delà de quelques essais par minute, c'est un script.
export const invoicePaymentThrottle = limiter.define('invoice_payment', (ctx) => {
  return limiter.allowRequests(10).every('1 minute').usingKey(`invoice_payment_${ctx.request.ip()}`)
})

// Flux iCal publics (#880) : un agenda relit l'URL toutes les heures au plus ;
// au-delà de quelques lectures par minute, c'est quelqu'un qui devine des jetons.
export const calendarFeedThrottle = limiter.define('calendar_feed', (ctx) => {
  return limiter.allowRequests(30).every('1 minute').usingKey(`calendar_feed_${ctx.request.ip()}`)
})

// Page publique de réservation (#881) : la page et ses visites partielles de
// devis (chaque choix de dates en est une). Généreux : un client qui compare
// plusieurs semaines clique vite, et le compteur protège surtout du balayage
// des slugs.
export const publicBookingThrottle = limiter.define('public_booking', (ctx) => {
  return limiter.allowRequests(60).every('1 minute').usingKey(`public_booking_${ctx.request.ip()}`)
})

// Envoi d'une demande (#881) : écrit une option et envoie des e-mails au loueur
// et au client — même budget que les autres formulaires publics qui écrivent
// et envoient du courrier (contact, leads du simulateur).
export const publicBookingRequestThrottle = limiter.define('public_booking_request', (ctx) => {
  return limiter
    .allowRequests(5)
    .every('10 minutes')
    .usingKey(`public_booking_request_${ctx.request.ip()}`)
})

// Abonnements Web Push (#497) : le navigateur ne (ré)abonne qu'à l'activation
// ou au chargement — au-delà, c'est un script.
export const pushThrottle = limiter.define('push', (ctx) => {
  return limiter.allowRequests(20).every('1 minute').usingKey(`push_${ctx.request.ip()}`)
})

// Renvoi du lien de vérification (#768) : chaque appel envoie un e-mail
// sortant. Même budget que le formulaire de contact — l'autre route de l'app
// qui met du courrier en file sur demande d'un humain.
export const emailVerificationResendThrottle = limiter.define(
  'email_verification_resend',
  (ctx) => {
    return limiter
      .allowRequests(5)
      .every('10 minutes')
      .usingKey(`email_verification_${ctx.auth.user?.id ?? ctx.request.ip()}`)
  }
)

// Switchers de langue et de thème (#783) : les deux dernières routes publiques
// d'écriture du repo à n'avoir aucun limiteur. Chacune déclenche un `UPDATE`
// sur `users` dès qu'une session existe, donc un script peut les marteler.
//
// Le débit est volontairement généreux : basculer plusieurs fois de thème
// d'affilée pour comparer est un geste légitime, et ces routes sont servies
// sur le marketing et l'écran de login, où plusieurs visiteurs peuvent
// partager une IP.
export const preferencesThrottle = limiter.define('preferences', (ctx) => {
  return limiter.allowRequests(30).every('1 minute').usingKey(`preferences_${ctx.request.ip()}`)
})

/**
 * Second facteur à la connexion (#884) — deux compteurs, comme le mot de passe.
 *
 * Par IP, monté sur `POST /login/2fa` : même budget que la connexion.
 */
/**
 * SSO OIDC (#874) : compteur propre, distinct de `login_ip`. Une organisation
 * Entreprise se connecte souvent derrière une seule IP de sortie : partager les
 * 10/min du POST /login plafonnait un bureau à ~5 connexions SSO par minute.
 * Seul le callback est compté (l'aller ne fait qu'une redirection) ; l'échange
 * du code avec l'IdP borne déjà le coût d'un essai.
 */
export const SSO_CALLBACK_LIMIT = 60
export const ssoCallbackThrottle = limiter.define('sso_callback_ip', (ctx) => {
  return limiter
    .allowRequests(SSO_CALLBACK_LIMIT)
    .every('1 minute')
    .usingKey(`sso_callback_ip_${ctx.request.ip()}`)
})

export const twoFactorChallengeThrottle = limiter.define('two_factor_ip', (ctx) => {
  return limiter.allowRequests(10).every('1 minute').usingKey(`two_factor_ip_${ctx.request.ip()}`)
})

/**
 * Par compte, consommé via `penalize()` dans `TwoFactorChallengeController` :
 * seuls les codes refusés décomptent, un code accepté remet à zéro.
 *
 * Plus serré que le mot de passe : le mot de passe est déjà prouvé, et un code
 * TOTP ne compte que 10⁶ valeurs — 5 essais par quart d'heure laissent une
 * chance de l'ordre de 1 sur 10⁵ par fenêtre.
 */
export const TWO_FACTOR_ACCOUNT_LIMIT = { requests: 5, duration: '15 minutes' } as const

export function twoFactorAccountLimiter() {
  return limiter.use(TWO_FACTOR_ACCOUNT_LIMIT)
}

export function twoFactorAccountKey(userId: number): string {
  return `two_factor_account_${userId}`
}

/**
 * Plugin Signal K (#994). Deux compteurs : par IP **avant** l'authentification
 * (borne la devinette de jeton), puis par source **après** — un plugin qui
 * emballe sa boucle ne peut pas saturer la base. Un lot toutes les cinq
 * minutes est l'usage normal ; 30 par minute laissent passer un rattrapage
 * après une coupure sans ouvrir la porte à un flux continu.
 */
export const instrumentIngestIpThrottle = limiter.define('instrument_ingest_ip', (ctx) => {
  return limiter
    .allowRequests(120)
    .every('1 minute')
    .usingKey(`instrument_ingest_ip_${ctx.request.ip()}`)
})

export const instrumentIngestThrottle = limiter.define('instrument_ingest_source', (ctx) => {
  return limiter
    .allowRequests(30)
    .every('1 minute')
    .usingKey(`instrument_ingest_source_${ctx.instrumentSource.id}`)
})

/**
 * Appairage par code du boîtier Signal K (#1032). Routes sans authentification,
 * donc deux compteurs par IP, séparés. Création : un boîtier en demande un
 * nouveau toutes les dix minutes ; 10 par dix minutes laissent passer plusieurs
 * boîtiers derrière la même box de marina sans ouvrir la porte au remplissage de
 * la table. Interrogation : un appel toutes les 5 s par boîtier (12/min) ; 120
 * par minute couvrent une dizaine de boîtiers par IP et bornent la devinette.
 */
export const instrumentPairingCreateThrottle = limiter.define(
  'instrument_pairing_create',
  (ctx) => {
    return limiter
      .allowRequests(10)
      .every('10 minutes')
      .usingKey(`instrument_pairing_create_${ctx.request.ip()}`)
  }
)

export const instrumentPairingPollThrottle = limiter.define('instrument_pairing_poll', (ctx) => {
  return limiter
    .allowRequests(120)
    .every('1 minute')
    .usingKey(`instrument_pairing_poll_${ctx.request.ip()}`)
})

/**
 * API publique v1 (#873) : `API_RATE_LIMIT_PER_MINUTE` requêtes par jeton,
 * après l'authentification. Ce compteur pose les en-têtes `X-RateLimit-*` que
 * lisent les intégrations. Le compteur par IP qui le précède
 * (`ApiV1IpThrottleMiddleware`) n'en pose pas : il s'exécute à l'extérieur et
 * écraserait ceux-ci au retour de la requête.
 */
export const apiV1Throttle = limiter.define('api_v1_token', (ctx) => {
  return limiter
    .allowRequests(API_RATE_LIMIT_PER_MINUTE)
    .every('1 minute')
    .usingKey(`api_v1_token_${ctx.apiToken.identifier}`)
})
