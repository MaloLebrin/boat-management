import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import Boat from '#models/boat'
import User from '#models/user'
import OrganizationInvitationAccepted from '#events/organization_invitation_accepted'
import OrganizationMemberJoined from '#events/organization_member_joined'
import {
  AlreadyMemberError,
  BoatOwnerInvitationRequiresBoatsError,
  InvalidInvitationBoatsError,
  InvitationAlreadyAcceptedError,
  InvitationEmailMismatchError,
  InvitationExpiredError,
  InvitationNotFoundError,
  InvitationAccountExistsError,
  InvitationUnusableError,
} from '#exceptions/organization_errors'
import BoatOwnerService from '#services/boat_owner_service'
import type {
  InvitationSignupInput,
  OrganizationInvitationData,
  OrgRole,
} from '#shared/types/organization'
import { joinFullName } from '#shared/helpers/full_name'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { EXPIRED_TOKEN_GRACE_DAYS } from '#shared/constants/data_retention'
import { INVITATION_TOKEN_LENGTH } from '#shared/constants/auth'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { createHash, randomBytes } from 'node:crypto'

/** Violation d'unicité PostgreSQL (requêtes concurrentes). */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === '23505'
}

/** Durée de validité d'un lien d'invitation (rappelée dans l'e-mail). */
const INVITATION_VALIDITY_DAYS = 7

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

@inject()
export default class OrganizationInvitationService {
  /**
   * Lists pending, non-expired invitations for an organization.
   */
  async listPending(orgId: number): Promise<OrganizationInvitationData[]> {
    const invitations = await OrganizationInvitation.query()
      .where('organizationId', orgId)
      .where('status', 'pending')
      .where('expiresAt', '>', DateTime.now().toSQL())
      .preload('invitedBy')
      .orderBy('created_at', 'desc')

    return invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      invitedByName: inv.invitedBy?.fullName ?? null,
      expiresAt: inv.expiresAt.toISO()!,
      createdAt: inv.createdAt.toISO()!,
      boatIds: inv.boatIds,
    }))
  }

  /**
   * Creates a new invitation.
   * Cancels any existing pending invitation for the same email/org before creating a new one.
   * Throws AlreadyMemberError if the email is already a member.
   * Returns the invitation data and the plain token (to be sent via email).
   */
  async create(
    orgId: number,
    invitedById: number,
    email: string,
    role: OrgRole,
    boatIds?: number[]
  ): Promise<{ invitation: OrganizationInvitationData; plainToken: string }> {
    if (role === 'boat_owner') {
      if (!boatIds || boatIds.length === 0) {
        throw new BoatOwnerInvitationRequiresBoatsError()
      }

      const matchingBoatsCount = await Boat.query()
        .where('organizationId', orgId)
        .whereIn('id', boatIds)
        .count('* as total')

      if (Number(matchingBoatsCount[0].$extras.total) !== boatIds.length) {
        throw new InvalidInvitationBoatsError()
      }
    }

    // Check if already a member — either via a membership row, or via a user
    // already attached to the organisation that may not have a membership row
    // (e.g. the org owner, cf. A-03/A-04). Both signals are checked because a
    // membership can exist without `users.organizationId` pointing here
    // (multi-org), and a user can belong to the org without a membership row.
    const existingMembership = await OrganizationMembership.query()
      .where('organizationId', orgId)
      .whereHas('user', (query) => {
        query.where('email', email)
      })
      .first()

    const existingOrgUser = await User.query()
      .where('email', email)
      .where('organizationId', orgId)
      .first()

    if (existingMembership || existingOrgUser) {
      throw new AlreadyMemberError()
    }

    // Cancel any existing pending invitation for this email before creating a new one
    await OrganizationInvitation.query()
      .where('organizationId', orgId)
      .where('email', email)
      .where('status', 'pending')
      .update({ status: 'cancelled' })

    const { plainToken, token, expiresAt } = this.issueToken()

    const invitation = await OrganizationInvitation.create({
      organizationId: orgId,
      invitedById,
      email,
      role,
      token,
      status: 'pending',
      expiresAt,
      boatIds: role === 'boat_owner' ? boatIds! : null,
    })

    await invitation.load('invitedBy')

    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        invitedByName: invitation.invitedBy?.fullName ?? null,
        expiresAt: invitation.expiresAt.toISO()!,
        createdAt: invitation.createdAt.toISO()!,
        boatIds: invitation.boatIds,
      },
      plainToken,
    }
  }

  /**
   * Invitation du responsable d'une organisation créée depuis le back-office
   * (#1152) : rôle `admin`, sans invitant — l'invité ne voit pas le nom de
   * l'admin plateforme. Toute invitation encore en attente vers cette
   * organisation est annulée : un seul lien vaut à la fois. Écrit dans la
   * transaction de l'appelant ; l'e-mail reste à envoyer.
   */
  async createOwnerInvitation(
    orgId: number,
    email: string,
    trx: TransactionClientContract
  ): Promise<{ invitation: OrganizationInvitation; plainToken: string }> {
    await OrganizationInvitation.query({ client: trx })
      .where('organizationId', orgId)
      .where('status', 'pending')
      .update({ status: 'cancelled' })

    const { plainToken, token, expiresAt } = this.issueToken()
    const invitation = await OrganizationInvitation.create(
      {
        organizationId: orgId,
        invitedById: null,
        email,
        role: 'admin',
        token,
        status: 'pending',
        expiresAt,
        boatIds: null,
      },
      { client: trx }
    )
    return { invitation, plainToken }
  }

  /**
   * Dernière invitation en attente d'une organisation, expirée ou non
   * (#1152) : la fiche admin d'une organisation sans membre l'affiche.
   */
  async latestPending(
    orgId: number,
    trx?: TransactionClientContract
  ): Promise<OrganizationInvitation | null> {
    return await OrganizationInvitation.query({ client: trx })
      .select('id', 'email', 'expiresAt')
      .where('organizationId', orgId)
      .where('status', 'pending')
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .first()
  }

  /** Jeton en clair (pour l'e-mail), son empreinte (stockée) et l'échéance du lien. */
  private issueToken(): { plainToken: string; token: string; expiresAt: DateTime } {
    const plainToken = randomBytes(INVITATION_TOKEN_LENGTH / 2).toString('hex')
    return {
      plainToken,
      token: sha256(plainToken),
      expiresAt: DateTime.now().plus({ days: INVITATION_VALIDITY_DAYS }),
    }
  }

  /**
   * Cancels an invitation (sets status to 'cancelled').
   * Returns the cancelled invitation so callers can journal it.
   */
  async cancel(invitationId: number, orgId: number): Promise<OrganizationInvitation> {
    const invitation = await OrganizationInvitation.query()
      .where('id', invitationId)
      .where('organizationId', orgId)
      .first()

    if (!invitation) {
      throw new InvitationNotFoundError()
    }

    invitation.status = 'cancelled'
    await invitation.save()

    return invitation
  }

  /**
   * Declines an invitation by token (sets status to 'cancelled').
   * Throws InvitationNotFoundError if not found.
   * Throws InvitationAlreadyAcceptedError if already accepted or cancelled.
   * Throws InvitationExpiredError if expired.
   */
  async decline(plainToken: string): Promise<void> {
    const invitation = await this.verifyToken(plainToken)
    invitation.status = 'cancelled'
    await invitation.save()
  }

  /**
   * Verifies a plain token and returns the invitation.
   * Throws InvitationNotFoundError if not found.
   * Throws InvitationExpiredError if expired.
   * Throws InvitationAlreadyAcceptedError if not pending.
   */
  async verifyToken(plainToken: string): Promise<OrganizationInvitation> {
    const tokenHash = sha256(plainToken)
    const invitation = await OrganizationInvitation.query()
      .where('token', tokenHash)
      .preload('organization')
      .preload('invitedBy')
      .first()

    if (!invitation) {
      throw new InvitationNotFoundError()
    }

    if (invitation.status !== 'pending') {
      throw new InvitationAlreadyAcceptedError()
    }

    if (invitation.expiresAt < DateTime.now()) {
      throw new InvitationExpiredError()
    }

    return invitation
  }

  /**
   * Accepts an invitation: creates membership and updates invitation status.
   * Throws InvitationAlreadyAcceptedError if already accepted or cancelled.
   * Throws InvitationExpiredError if expired.
   * Throws AlreadyMemberError if user is already a member.
   */
  async accept(plainToken: string, userId: number): Promise<OrganizationInvitation> {
    const invitation = await this.verifyToken(plainToken)

    const user = await User.findOrFail(userId)

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new InvitationEmailMismatchError()
    }

    // Check if user is already a member
    const existingMembership = await OrganizationMembership.query()
      .where('userId', userId)
      .where('organizationId', invitation.organizationId)
      .first()

    if (existingMembership) {
      throw new AlreadyMemberError()
    }

    const membership = await db.transaction(async (trx) => {
      const locked = await this.lockForJoin(invitation.organizationId, invitation.id, trx)
      // Relue sous verrou : annulée par un renvoi admin (#1152) ou acceptée
      // par un double envoi pendant la lecture hors transaction ci-dessus.
      if (!locked || locked.status !== 'pending') throw new InvitationAlreadyAcceptedError()
      return this.joinOrganization(locked, user, trx)
    })

    // Dispatch après commit : les listeners écrivent des notifications et
    // envoient des emails, ils ne doivent jamais s'appuyer sur une transaction
    // encore annulable.
    const organization = await Organization.findOrFail(invitation.organizationId)
    const memberName = user.fullName ?? user.email
    await OrganizationMemberJoined.dispatch(membership, organization)
    await OrganizationInvitationAccepted.dispatch(organization, invitation.invitedById, memberName)

    return invitation
  }

  /**
   * Un compte porte-t-il déjà cette adresse ? Choisit, sur la page
   * d'invitation, entre le formulaire d'inscription et la connexion (#1112).
   */
  async hasAccountFor(email: string): Promise<boolean> {
    const user = await User.query().whereRaw('lower(email) = ?', [email.toLowerCase()]).first()
    return user !== null
  }

  /**
   * Crée le compte de l'invité et l'ajoute à l'organisation qui invite, en
   * une transaction (#1112) : aucune organisation n'est créée pour lui.
   *
   * L'adresse est celle de l'invitation, et elle est vérifiée d'office : le
   * jeton n'a pu arriver que dans cette boîte.
   *
   * L'organisation puis la ligne d'invitation sont verrouillées
   * (`lockForJoin`) : un double envoi du formulaire attend le premier, puis
   * trouve l'invitation acceptée ; un renvoi admin concurrent aussi (#1152). Le verrou
   * ne couvre pas l'adresse : une inscription concurrente sur le même email
   * (autre invitation, `/signup`) bute sur l'index unique de `users.email`,
   * traduit en `InvitationAccountExistsError` plutôt qu'en 500.
   */
  async registerFromInvitation(
    plainToken: string,
    input: InvitationSignupInput
  ): Promise<{ user: User; invitation: OrganizationInvitation }> {
    const target = await OrganizationInvitation.query()
      .select('id', 'organizationId')
      .where('token', sha256(plainToken))
      .first()
    if (!target) throw new InvitationUnusableError()

    const { user, invitation, membership } = await db.transaction(async (trx) => {
      const pending = await this.lockForJoin(target.organizationId, target.id, trx)

      if (!pending || pending.status !== 'pending' || pending.expiresAt < DateTime.now()) {
        throw new InvitationUnusableError()
      }

      const existing = await User.query({ client: trx })
        .whereRaw('lower(email) = ?', [pending.email.toLowerCase()])
        .first()
      if (existing) {
        throw new InvitationAccountExistsError()
      }

      const created = await this.createInvitedUser(pending, input, trx)

      const joined = await this.joinOrganization(pending, created, trx)
      return { user: created, invitation: pending, membership: joined }
    })

    const organization = await Organization.findOrFail(invitation.organizationId)
    const memberName = user.fullName ?? user.email
    await OrganizationMemberJoined.dispatch(membership, organization)
    await OrganizationInvitationAccepted.dispatch(organization, invitation.invitedById, memberName)

    return { user, invitation }
  }

  /**
   * Verrous d'une acceptation, dans l'ordre de `AdminOrganizationCreationService
   * .inviteOwner()` (#1152) : l'organisation (`FOR NO KEY UPDATE`), puis la
   * ligne d'invitation (`FOR UPDATE`), relue. Sans le premier, un renvoi admin
   * pouvait voir l'organisation sans membre pendant qu'une acceptation
   * l'ajoutait, et laisser une seconde invitation `admin` en attente. Même
   * ordre des deux côtés : pas d'interblocage.
   */
  private async lockForJoin(
    organizationId: number,
    invitationId: number,
    trx: TransactionClientContract
  ): Promise<OrganizationInvitation | null> {
    const organization = Organization.query({ client: trx })
      .select('id')
      .where('id', organizationId)
    organization.knexQuery.forNoKeyUpdate()
    await organization.first()

    return await OrganizationInvitation.query({ client: trx })
      .where('id', invitationId)
      .forUpdate()
      .first()
  }

  /** Compte de l'invité : adresse de l'invitation, vérifiée d'office. */
  private async createInvitedUser(
    invitation: OrganizationInvitation,
    input: InvitationSignupInput,
    trx: TransactionClientContract
  ): Promise<User> {
    try {
      return await User.create(
        {
          email: invitation.email,
          password: input.password,
          fullName: joinFullName(input.firstName, input.lastName),
          organizationId: invitation.organizationId,
          emailVerifiedAt: DateTime.now(),
        },
        { client: trx }
      )
    } catch (error) {
      if (isUniqueViolation(error)) throw new InvitationAccountExistsError()
      throw error
    }
  }

  /**
   * Rattache l'utilisateur à l'organisation de l'invitation : membership,
   * organisation courante, invitation acceptée et, pour un propriétaire, ses
   * bateaux. Partagé par `accept` et `registerFromInvitation`.
   */
  private async joinOrganization(
    invitation: OrganizationInvitation,
    user: User,
    trx: TransactionClientContract
  ): Promise<OrganizationMembership> {
    const created = await OrganizationMembership.create(
      {
        userId: user.id,
        organizationId: invitation.organizationId,
        role: invitation.role,
      },
      { client: trx }
    )

    user.organizationId = invitation.organizationId
    await user.useTransaction(trx).save()

    invitation.status = 'accepted'
    invitation.acceptedAt = DateTime.now()
    await invitation.useTransaction(trx).save()

    // Lignes laissées par un retrait d'avant #1295 : elles rouvriraient d'anciens
    // bateaux et feraient échouer l'insertion sur l'index unique.
    await BoatOwnerService.revokeInOrganization(user.id, invitation.organizationId, trx)
    if (invitation.role === 'boat_owner' && invitation.boatIds?.length) {
      // Raw query builder insert — bypasses the Lucid model's camelCase→snake_case
      // naming strategy, so columns must be spelled out as they exist in the table.
      const rows = invitation.boatIds.map((boatId) => ({
        boat_id: boatId,
        user_id: user.id,
        created_at: DateTime.now().toSQL(),
      }))
      await trx.table('boat_owners').insert(rows)
    }

    return created
  }

  /**
   * Supprime les invitations mortes (#775).
   *
   * Une invitation expire au bout de sept jours puis plus rien ne s'en
   * occupe : celle qui n'est jamais acceptée gardait indéfiniment l'adresse
   * e-mail de l'invité, pour un jeton qui ne sert plus.
   *
   * Les invitations **acceptées** ne sont jamais supprimées, quelle que soit
   * leur date : elles disent qui a rejoint l'organisation, par qui et à quel
   * titre, et c'est la seule trace de ce rattachement en dehors des journaux
   * d'audit — lesquels ont leur propre rétention, plus courte.
   *
   * Rend le nombre de lignes supprimées.
   */
  async purgeExpired(graceDays = EXPIRED_TOKEN_GRACE_DAYS): Promise<number> {
    const cutoff = DateTime.now().minus({ days: graceDays })

    // `delete()` rend `[count]` sur PostgreSQL.
    const deleted = await OrganizationInvitation.query()
      .whereNot('status', 'accepted')
      .where('expiresAt', '<', cutoff.toISO())
      .delete()

    return Number(deleted[0] ?? 0)
  }
}
