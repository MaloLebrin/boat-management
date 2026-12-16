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

// Public route - create an account from the invitation (#1112)
router
  .post('invitations/register', [controllers.OrganizationInvitations, 'register'])
  .as('invitations.register')
  .use(signupThrottle)

// Public route - decline invitation (token-based, no auth required)
router
  .post('invitations/decline', [controllers.OrganizationInvitations, 'decline'])
  .as('invitations.decline')
