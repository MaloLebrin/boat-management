import { middleware } from '#start/kernel'
import {
  emailVerificationConfirmThrottle,
  emailVerificationResendThrottle,
  forgotPasswordThrottle,
  loginThrottle,
  resetPasswordThrottle,
  signupThrottle,
  ssoCallbackThrottle,
  twoFactorChallengeThrottle,
} from '#start/limiter'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'
import { SSO_PROVIDERS } from '#shared/types/sso'

const TwoFactorChallengeController = () => import('#controllers/two_factor_challenge_controller')
const SsoController = () => import('#controllers/sso_controller')

// Fournisseurs SSO (#874) : un segment inconnu ne matche pas → 404 natif.
const SSO_PROVIDER_MATCHER = new RegExp(`^(${SSO_PROVIDERS.join('|')})$`)

router
  .group(() => {
    router.get('signup', [controllers.NewAccount, 'create'])
    router.post('signup', [controllers.NewAccount, 'store']).as('signup.store').use(signupThrottle)

    router.get('login', [controllers.Session, 'create'])
    router.post('login', [controllers.Session, 'store']).as('login.store').use(loginThrottle)

    // Second facteur (#884) : `guest()` aussi — la session n'est ouverte
    // qu'après le code ; seul un état pré-authentifié court existe avant.
    router.get('login/2fa', [TwoFactorChallengeController, 'create']).as('login.two_factor.create')
    router
      .post('login/2fa', [TwoFactorChallengeController, 'store'])
      .as('login.two_factor.store')
      .use(twoFactorChallengeThrottle)

    // SSO OIDC Google / Microsoft (#874) : `guest()` — un compte déjà connecté
    // n'a rien à lier ici. Seul le callback est throttlé, par un compteur
    // distinct de celui du POST /login (bureaux derrière une même IP).
    router
      .get('auth/sso/:provider/redirect', [SsoController, 'redirect'])
      .where('provider', SSO_PROVIDER_MATCHER)
      .as('sso.redirect')
    router
      .get('auth/sso/:provider/callback', [SsoController, 'callback'])
      .where('provider', SSO_PROVIDER_MATCHER)
      .as('sso.callback')
      .use(ssoCallbackThrottle)

    router.get('forgot-password', [controllers.PasswordReset, 'create']).as('password.forgot')
    router.post('forgot-password', [controllers.PasswordReset, 'store']).use(forgotPasswordThrottle)
    router.get('reset-password', [controllers.PasswordReset, 'edit']).as('password.reset')
    router.post('reset-password', [controllers.PasswordReset, 'update']).use(resetPasswordThrottle)
  })
  .use(middleware.guest())

router
  .group(() => {
    router.post('logout', [controllers.Session, 'destroy'])

    // Écran de rappel et renvoi du lien (#768). Le renvoi est throttlé — il
    // déclenche un e-mail sortant, comme le formulaire de contact.
    router
      .get('verify-email', [controllers.EmailVerification, 'show'])
      .as('email_verification.show')
    router
      .post('verify-email/resend', [controllers.EmailVerification, 'resend'])
      .as('email_verification.resend')
      .use(emailVerificationResendThrottle)
  })
  .use(middleware.auth())

/**
 * Consommation du lien : **publique** (#768). Le lien arrive par e-mail et
 * rien ne dit que la session est encore ouverte dans le navigateur qui
 * l'ouvre ; exiger d'être connecté renverrait sur `/login` en perdant le
 * jeton — le piège de #770. Le jeton prouve à lui seul la possession de
 * l'adresse.
 *
 * Hors du groupe `guest()` pour la même raison : un utilisateur déjà connecté
 * qui clique doit pouvoir confirmer, pas être redirigé vers son dashboard.
 */
router
  .get('verify-email/confirm', [controllers.EmailVerification, 'confirm'])
  .as('email_verification.confirm')
  .use(emailVerificationConfirmThrottle)
