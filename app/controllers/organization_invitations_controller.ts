import OrganizationService from '#services/organization_service'
import AuditLogService from '#services/audit_log_service'
import OrganizationInvitationService from '#services/organization_invitation_service'
import EmailQueueService from '#services/email_queue_service'
import QuotaService from '#services/quota_service'
import { BrandingService } from '#services/branding_service'
import OrganizationPolicy from '#policies/organization_policy'
import {
  AlreadyMemberError,
  BoatOwnerInvitationRequiresBoatsError,
  InvalidInvitationBoatsError,
  InvitationAlreadyAcceptedError,
  InvitationEmailMismatchError,
  InvitationExpiredError,
  InvitationNotFoundError,
} from '#exceptions/organization_errors'
import {
  acceptInvitationValidator,
  declineInvitationValidator,
  inviteMemberValidator,
  registerFromInvitationValidator,
} from '#validators/organization_member'
import UserService from '#services/user_service'
import UserSessionService from '#services/user_session_service'
import { stampAuthSession } from '#utils/auth_session'
import type { InvitationAcceptPageProps } from '#shared/types/organization'
import { PENDING_INVITATION_TOKEN_SESSION_KEY } from '#shared/constants/auth'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class OrganizationInvitationsController {
  constructor(
    private invitationService: OrganizationInvitationService,
    private emailQueueService: EmailQueueService,
    private quotaService: QuotaService,
    private brandingService: BrandingService,
    private auditLogService: AuditLogService,
    private organizationService: OrganizationService,
    private userService: UserService,
    private userSessionService: UserSessionService
  ) {}

  async store({ request, response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('manageMembers')

    try {
      // Messages de `resources/lang/*/validator.json` : l'erreur « au moins un
      // bateau » d'un `boat_owner` s'affiche sous le sélecteur, traduite (#1186).
      const payload = await request.validateUsing(inviteMemberValidator, {
        messagesProvider: i18n.createMessagesProvider('validator'),
      })

      await this.organizationService.loadForUser(user)
      await this.quotaService.assertCanAddMember(user.organization)

      const { invitation, plainToken } = await this.invitationService.create(
        user.organizationId!,
        user.id,
        payload.email,
        payload.role,
        payload.boatIds
      )

      const acceptUrl = `${env.get('APP_URL')}/invitations/accept?token=${plainToken}`
      await this.emailQueueService.sendInvitation({
        to: invitation.email,
        organizationId: user.organizationId!,
        inviterName: user.fullName,
        orgName: user.organization.name,
        acceptUrl,
        branding: this.brandingService.toEmailParams(user.organization),
      })

      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'invitation.send',
        entityType: 'invitation',
        entityId: invitation.id,
        metadata: { email: invitation.email, role: invitation.role },
      })

      session.flash('success', i18n.t('flash.invitation.sent'))
    } catch (error) {
      if (error instanceof AlreadyMemberError) {
        session.flash('error', i18n.t('flash.invitation.alreadyMember'))
        return response.redirect().back()
      }
      if (error instanceof BoatOwnerInvitationRequiresBoatsError) {
        session.flash('error', i18n.t('flash.invitation.boatOwnerRequiresBoat'))
        return response.redirect().back()
      }
      if (error instanceof InvalidInvitationBoatsError) {
        session.flash('error', i18n.t('flash.invitation.invalidBoats'))
        return response.redirect().back()
      }
      throw error
    }

    return response.redirect().back()
  }

  async destroy({ params, response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('manageMembers')

    try {
      const invitation = await this.invitationService.cancel(
        Number(params.id),
        user.organizationId!
      )
      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'invitation.cancel',
        entityType: 'invitation',
        entityId: invitation.id,
        metadata: { email: invitation.email, role: invitation.role },
      })
      session.flash('success', i18n.t('flash.invitation.cancelled'))
    } catch (error) {
      if (error instanceof InvitationNotFoundError) {
        session.flash('error', i18n.t('flash.invitation.notFound'))
        return response.redirect().back()
      }
      throw error
    }

    return response.redirect().back()
  }

  async show({ request, inertia, auth, session }: HttpContext) {
    // Le jeton vient du lien de l'email, ou de la session quand l'invité
    // revient de la connexion (#1112).
    const token =
      (request.qs().token as string | undefined) ??
      (session.get(PENDING_INVITATION_TOKEN_SESSION_KEY) as string | undefined)

    if (!token) {
      return inertia.render('invitations/accept', {
        error: 'not_found',
        invitation: null,
        isAuthenticated: false,
        accountExists: false,
        token: null,
      } satisfies InvitationAcceptPageProps)
    }

    await auth.check()
    const isAuthenticated = auth.isAuthenticated

    try {
      const invitation = await this.invitationService.verifyToken(token)

      // Visiteur anonyme (#1112) : sans compte, il s'inscrit sur place ; avec
      // un compte, il part se connecter, et le jeton l'attend en session pour
      // l'y ramener. Connecté, `accountExists` n'a pas de sens : `false`, la
      // page se règle sur `isAuthenticated`.
      const accountExists = isAuthenticated
        ? false
        : await this.invitationService.hasAccountFor(invitation.email)
      if (accountExists) {
        session.put(PENDING_INVITATION_TOKEN_SESSION_KEY, token)
      } else {
        session.forget(PENDING_INVITATION_TOKEN_SESSION_KEY)
      }

      return inertia.render('invitations/accept', {
        error: null,
        invitation: {
          email: invitation.email,
          role: invitation.role,
          orgName: invitation.organization.name,
          invitedByName: invitation.invitedBy?.fullName ?? null,
          expiresAt: invitation.expiresAt.toISO()!,
        },
        isAuthenticated,
        accountExists,
        token,
      } satisfies InvitationAcceptPageProps)
    } catch (error) {
      // Lien mort : rien à reprendre après une connexion.
      session.forget(PENDING_INVITATION_TOKEN_SESSION_KEY)
      if (error instanceof InvitationNotFoundError) {
        return inertia.render('invitations/accept', {
          error: 'not_found',
          invitation: null,
          isAuthenticated,
          accountExists: false,
          token: null,
        } satisfies InvitationAcceptPageProps)
      }
      if (error instanceof InvitationExpiredError) {
        return inertia.render('invitations/accept', {
          error: 'expired',
          invitation: null,
          isAuthenticated,
          accountExists: false,
          token: null,
        } satisfies InvitationAcceptPageProps)
      }
      if (error instanceof InvitationAlreadyAcceptedError) {
        return inertia.render('invitations/accept', {
          error: 'already_used',
          invitation: null,
          isAuthenticated,
          accountExists: false,
          token: null,
        } satisfies InvitationAcceptPageProps)
      }
      throw error
    }
  }

  async accept({ request, response, auth, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    try {
      const { token } = await request.validateUsing(acceptInvitationValidator)
      const invitation = await this.invitationService.accept(token, user.id)

      // L'organisation journalisée est celle de l'invitation, pas
      // `user.organizationId` : l'invité peut arriver d'une autre org.
      await this.auditLogService.log({
        organizationId: invitation.organizationId,
        userId: user.id,
        action: 'invitation.accept',
        entityType: 'invitation',
        entityId: invitation.id,
        metadata: { email: invitation.email, role: invitation.role },
      })

      session.forget(PENDING_INVITATION_TOKEN_SESSION_KEY)
      session.flash('success', i18n.t('flash.invitation.accepted'))
      return response.redirect().toPath('/settings/members')
    } catch (error) {
      if (error instanceof InvitationNotFoundError) {
        session.flash('error', i18n.t('flash.invitation.notFound'))
        return response.redirect().back()
      }
      if (error instanceof InvitationExpiredError) {
        session.flash('error', i18n.t('flash.invitation.expired'))
        return response.redirect().back()
      }
      if (error instanceof InvitationAlreadyAcceptedError) {
        session.flash('error', i18n.t('flash.invitation.alreadyUsed'))
        return response.redirect().back()
      }
      if (error instanceof AlreadyMemberError) {
        session.flash('error', i18n.t('flash.invitation.alreadyMember'))
        return response.redirect().back()
      }
      if (error instanceof InvitationEmailMismatchError) {
        session.flash('error', i18n.t('flash.invitation.emailMismatch'))
        return response.redirect().back()
      }
      throw error
    }
  }

  /**
   * Inscription depuis une invitation (#1112) : le compte naît dans
   * l'organisation qui invite, déjà vérifié, puis l'invité est connecté.
   * Les erreurs métier sont des `DomainError` : pas de `catch` ici.
   */
  async register({ request, response, auth, session }: HttpContext) {
    const { token, firstName, lastName, password } = await request.validateUsing(
      registerFromInvitationValidator
    )
    const { user, invitation } = await this.invitationService.registerFromInvitation(token, {
      firstName,
      lastName,
      password,
    })

    await auth.use('web').login(user)
    stampAuthSession(session)
    session.forget(PENDING_INVITATION_TOKEN_SESSION_KEY)
    await this.userSessionService.open({ request, session }, user, { notify: false })
    await this.userService.recordLogin(user)

    await this.emailQueueService.sendWelcome({ to: user.email, name: user.fullName })

    await this.auditLogService.log({
      organizationId: invitation.organizationId,
      userId: user.id,
      action: 'invitation.accept',
      entityType: 'invitation',
      entityId: invitation.id,
      metadata: { email: invitation.email, role: invitation.role, signup: true },
    })

    return response.redirect().toRoute('dashboard')
  }

  async decline({ request, response, session, i18n }: HttpContext) {
    try {
      const { token } = await request.validateUsing(declineInvitationValidator)
      await this.invitationService.decline(token)
      session.forget(PENDING_INVITATION_TOKEN_SESSION_KEY)

      session.flash('info', i18n.t('flash.invitation.declined'))
      return response.redirect().toPath('/')
    } catch (error) {
      if (error instanceof InvitationNotFoundError) {
        session.flash('error', i18n.t('flash.invitation.notFound'))
        return response.redirect().back()
      }
      if (error instanceof InvitationExpiredError) {
        session.flash('error', i18n.t('flash.invitation.expired'))
        return response.redirect().back()
      }
      if (error instanceof InvitationAlreadyAcceptedError) {
        session.flash('error', i18n.t('flash.invitation.alreadyUsed'))
        return response.redirect().back()
      }
      throw error
    }
  }
}
