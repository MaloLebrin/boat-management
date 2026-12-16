import { normalizeEmail } from '#shared/helpers/email'
import OrganizationService from '#services/organization_service'
import User from '#models/user'
import OrganizationMembership from '#models/organization_membership'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { SignupInput } from '#shared/types/organization'
import { joinFullName } from '#shared/helpers/full_name'
import { DateTime } from 'luxon'

@inject()
export default class UserService {
  constructor(private organizationService: OrganizationService) {}

  /**
   * Verifies user credentials and returns the user if valid.
   * Wraps User.verifyCredentials for use in controllers.
   */
  async verifyCredentials(email: string, password: string): Promise<User> {
    return await User.verifyCredentials(email, password)
  }

  /** Compte par identifiant, ou `null` s'il n'existe plus. */
  async find(id: number): Promise<User | null> {
    return await User.find(id)
  }

  /**
   * Compte rattaché à une organisation pour cet e-mail (normalisé), ou `null`.
   * Sert au journal des échecs de connexion (#856) : seules les colonnes
   * utiles sont lues.
   */
  async findOrganizationAccountByEmail(email: string): Promise<User | null> {
    return await User.query()
      .where('email', normalizeEmail(email))
      .whereNotNull('organizationId')
      .select(['id', 'organizationId', 'email'])
      .first()
  }

  /** Horodate la dernière connexion. */
  async recordLogin(user: User): Promise<void> {
    user.lastLoginAt = DateTime.now()
    await user.save()
  }

  /**
   * Creates the organization, its owner and the admin membership in one
   * transaction. Every field collected by the signup form is persisted (#448):
   * first/last name are joined into `users.full_name`, and the organization
   * name / type / fleet size land on the organization itself.
   */
  async signupWithOrganization(payload: SignupInput) {
    const fullName = joinFullName(payload.firstName, payload.lastName)

    return await db.transaction(async (trx) => {
      const organization = await this.organizationService.createForSignup(
        {
          name: payload.organizationName,
          type: payload.organizationType,
          fleetSize: payload.fleetSize,
        },
        trx
      )

      const user = await User.create(
        {
          email: payload.email,
          password: payload.password,
          fullName,
          organizationId: organization.id,
        },
        { client: trx }
      )

      await OrganizationMembership.create(
        { userId: user.id, organizationId: organization.id, role: 'admin' },
        { client: trx }
      )

      return { organization, user }
    })
  }
}
