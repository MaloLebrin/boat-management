import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'
import { signupThrottle } from '#start/limiter'

// Public route - show invitation acceptance page
router
  .get('invitations/accept', [controllers.OrganizationInvitations, 'show'])
  .as('invitations.show')

// Protected route - accept invitation
router
  .post('invitations/accept', [controllers.OrganizationInvitations, 'accept'])
  .as('invitations.accept')
  .use(middleware.auth())

// Guest-only route - create an account from the invitation (#1112). `guest()`
// like `POST /signup`: a signed-in user must not silently switch session.
router
  .post('invitations/register', [controllers.OrganizationInvitations, 'register'])
  .as('invitations.register')
  .use([middleware.guest(), signupThrottle])

// Public route - decline invitation (token-based, no auth required)
router
  .post('invitations/decline', [controllers.OrganizationInvitations, 'decline'])
  .as('invitations.decline')
