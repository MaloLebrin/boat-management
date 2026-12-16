import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationInvitationFactory } from '#database/factories/organization_invitation_factory'
import { createAdminUser } from '#tests/functional/helpers'
import type { OrgRole } from '#shared/types/organization'
import {
  INVITATION_ACCEPT_PATH,
  PENDING_INVITATION_TOKEN_SESSION_KEY,
} from '#shared/constants/auth'

/**
 * Inscription depuis une invitation (#1112) : le compte naît dans
 * l'organisation qui invite, sans organisation à lui, adresse vérifiée.
 */

/** Même longueur qu'un vrai jeton : le validator l'exige. */
const PLAIN_TOKEN = 'a'.repeat(128)
const UNKNOWN_TOKEN = 'b'.repeat(128)
const INVITED_EMAIL = 'invited@example.com'

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function registerForm(overrides: Record<string, string> = {}) {
  return {
    token: PLAIN_TOKEN,
    firstName: 'Marie',
    lastName: 'Curie',
    password: 'Password123!',
    acceptTerms: 'on',
    ...overrides,
  }
}

async function invite(
  organizationId: number,
  overrides: {
    role?: OrgRole
    status?: 'pending' | 'accepted' | 'cancelled'
    expiresAt?: DateTime
    boatIds?: number[] | null
  } = {}
) {
  return OrganizationInvitationFactory.merge({
    email: INVITED_EMAIL,
    organizationId,
    token: sha256(PLAIN_TOKEN),
    role: overrides.role ?? 'member',
    status: overrides.status ?? 'pending',
    expiresAt: overrides.expiresAt ?? DateTime.now().plus({ days: 7 }),
    boatIds: overrides.boatIds ?? null,
  }).create()
}

test.group('Invitations — register (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('creates the account inside the inviting organization', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const invitation = await invite(admin.organizationId!, { role: 'mechanic' })
    const organizationsBefore = await Organization.query().count('* as total')

    const response = await client.post('/invitations/register').form(registerForm())

    response.assertRedirectsTo('/dashboard')

    const user = await User.findByOrFail('email', INVITED_EMAIL)
    assert.equal(user.fullName, 'Marie Curie')
    assert.equal(user.organizationId, admin.organizationId)
    assert.isNotNull(user.emailVerifiedAt)

    const membership = await OrganizationMembership.query()
      .where('userId', user.id)
      .where('organizationId', admin.organizationId!)
      .firstOrFail()
    assert.equal(membership.role, 'mechanic')

    const organizationsAfter = await Organization.query().count('* as total')
    assert.equal(
      Number(organizationsAfter[0].$extras.total),
      Number(organizationsBefore[0].$extras.total)
    )

    await invitation.refresh()
    assert.equal(invitation.status, 'accepted')
    assert.isNotNull(invitation.acceptedAt)

    const audit = await AuditLog.query()
      .where('organizationId', admin.organizationId!)
      .where('action', 'invitation.accept')
      .first()
    assert.isNotNull(audit)
    assert.equal(audit!.userId, user.id)
  })

  test('logs the new account in', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    const response = await client.post('/invitations/register').form(registerForm())
    response.assertRedirectsTo('/dashboard')
    response.assertStatus(200)
  })

  test('attaches the invited boats for a boat_owner', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()
    await invite(admin.organizationId!, { role: 'boat_owner', boatIds: [boat.id] })

    await client.post('/invitations/register').form(registerForm())

    const user = await User.findByOrFail('email', INVITED_EMAIL)
    const rows = await db.from('boat_owners').where('user_id', user.id).select('boat_id')
    assert.deepEqual(
      rows.map((row) => row.boat_id),
      [boat.id]
    )
  })

  test('ignores an email sent by the client', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    await client
      .post('/invitations/register')
      .form({ ...registerForm(), email: 'attacker@example.com' })

    assert.isNull(await User.findBy('email', 'attacker@example.com'))
    assert.isNotNull(await User.findBy('email', INVITED_EMAIL))
  })

  test('refuses when an account already exists for the address', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const invitation = await invite(admin.organizationId!)
    const existing = await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client
      .post('/invitations/register')
      .header('referer', `/invitations/accept?token=${PLAIN_TOKEN}`)
      .form(registerForm())
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'An account already exists for this address: log in to accept the invitation.'
    )

    const users = await User.query().where('email', INVITED_EMAIL)
    assert.lengthOf(users, 1)
    assert.equal(users[0].id, existing.id)

    await invitation.refresh()
    assert.equal(invitation.status, 'pending')
  })

  for (const [label, overrides] of [
    ['expired', { expiresAt: DateTime.now().minus({ days: 1 }) }],
    ['already accepted', { status: 'accepted' as const }],
    ['cancelled', { status: 'cancelled' as const }],
  ] as const) {
    test(`refuses an ${label} invitation and creates nothing`, async ({ client, assert }) => {
      const admin = await createAdminUser()
      await invite(admin.organizationId!, overrides)

      const response = await client.post('/invitations/register').form(registerForm()).redirects(0)

      response.assertStatus(302)
      response.assertFlashMessage(
        'error',
        'This invitation link is no longer valid. Ask the admin to send a new one.'
      )
      assert.isNull(await User.findBy('email', INVITED_EMAIL))
    })
  }

  test('refuses an unknown token and creates nothing', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    const response = await client
      .post('/invitations/register')
      .form(registerForm({ token: UNKNOWN_TOKEN }))
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage(
      'error',
      'This invitation link is no longer valid. Ask the admin to send a new one.'
    )
    assert.isNull(await User.findBy('email', INVITED_EMAIL))
  })

  test('requires the terms to be accepted', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const invitation = await invite(admin.organizationId!)

    const { acceptTerms, ...withoutTerms } = registerForm()
    assert.equal(acceptTerms, 'on')

    const response = await client.post('/invitations/register').form(withoutTerms).redirects(0)

    response.assertStatus(302)
    assert.notInclude(response.header('location') ?? '', '/dashboard')
    assert.isNull(await User.findBy('email', INVITED_EMAIL))

    await invitation.refresh()
    assert.equal(invitation.status, 'pending')
  })

  test('a second submission does not create a second account', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    await client.post('/invitations/register').form(registerForm())
    const second = await client.post('/invitations/register').form(registerForm()).redirects(0)

    second.assertStatus(302)
    const users = await User.query().where('email', INVITED_EMAIL)
    assert.lengthOf(users, 1)
    assert.lengthOf(
      await OrganizationInvitation.query()
        .where('status', 'accepted')
        .where('email', INVITED_EMAIL),
      1
    )
  })

  test('shares the signup limiter and refuses with a flash, creating nothing', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    // `signupThrottle` : 5/h/IP, compteur commun avec `POST /signup` (#766).
    for (let index = 0; index < 5; index += 1) {
      await client
        .post('/invitations/register')
        .form(registerForm({ token: `${index}`.padStart(128, 'c') }))
        .redirects(0)
    }

    const refused = await client.post('/invitations/register').form(registerForm()).redirects(0)

    refused.assertStatus(302)
    refused.assertFlashMessage(
      'error',
      'Too many sign-ups from this network. Please try again in an hour.'
    )
    assert.isNull(await User.findBy('email', INVITED_EMAIL))
  })
})

test.group('Invitations — accept page props (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('offers the signup form when no account carries the address', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    const response = await client.get(`/invitations/accept?token=${PLAIN_TOKEN}`).withInertia()

    response.assertInertiaPropsContains({ accountExists: false, isAuthenticated: false })
  })

  test('offers the login when an account already carries the address', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)
    await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client.get(`/invitations/accept?token=${PLAIN_TOKEN}`).withInertia()

    response.assertInertiaPropsContains({ accountExists: true, isAuthenticated: false })
  })
})

test.group('Invitations — register hardening (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('a signed-in user cannot register from an invitation (guest only)', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    const response = await client
      .post('/invitations/register')
      .loginAs(admin)
      .form(registerForm())
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await User.findBy('email', INVITED_EMAIL))
  })

  test('refuses a token that is not 128 characters long', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)

    const response = await client
      .post('/invitations/register')
      .form(registerForm({ token: 'short' }))
      .redirects(0)

    response.assertStatus(302)
    assert.isNull(await User.findBy('email', INVITED_EMAIL))
  })

  test('two concurrent sign-ups for one address never answer a 500', async ({ client, assert }) => {
    // Deux invitations, deux organisations, une adresse : le verrou de la
    // ligne d'invitation ne sérialise pas ces deux envois, l'index unique de
    // `users.email` tranche — traduit en flash, jamais en 500.
    const first = await createAdminUser()
    const second = await createAdminUser()
    await invite(first.organizationId!)
    await OrganizationInvitationFactory.merge({
      email: INVITED_EMAIL,
      organizationId: second.organizationId!,
      token: sha256(UNKNOWN_TOKEN),
      role: 'member',
      status: 'pending',
      expiresAt: DateTime.now().plus({ days: 7 }),
    }).create()

    const responses = await Promise.all([
      client.post('/invitations/register').form(registerForm()).redirects(0),
      client
        .post('/invitations/register')
        .form(registerForm({ token: UNKNOWN_TOKEN }))
        .redirects(0),
    ])

    for (const response of responses) response.assertStatus(302)
    assert.lengthOf(await User.query().where('email', INVITED_EMAIL), 1)
  })
})

test.group('Invitations — return after login (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('an invitee with an account gets the token kept for after login', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)
    await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client.get(`/invitations/accept?token=${PLAIN_TOKEN}`).withInertia()

    response.assertSession(PENDING_INVITATION_TOKEN_SESSION_KEY, PLAIN_TOKEN)
  })

  test('logging in sends the invitee back to the invitation', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)
    await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client
      .post('/login')
      .withSession({ [PENDING_INVITATION_TOKEN_SESSION_KEY]: PLAIN_TOKEN })
      .form({ email: INVITED_EMAIL, password: 'Password123!' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', INVITATION_ACCEPT_PATH)
  })

  test('without a pending invitation, login still lands on the dashboard', async ({ client }) => {
    await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client
      .post('/login')
      .form({ email: INVITED_EMAIL, password: 'Password123!' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/dashboard')
  })

  test('the accept page reads the token from the session once signed in', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)
    const invitee = await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client
      .get(INVITATION_ACCEPT_PATH)
      .loginAs(invitee)
      .withSession({ [PENDING_INVITATION_TOKEN_SESSION_KEY]: PLAIN_TOKEN })
      .withInertia()

    response.assertInertiaPropsContains({
      error: null,
      token: PLAIN_TOKEN,
      isAuthenticated: true,
      accountExists: false,
    })
  })

  test('accepting the invitation forgets the pending token', async ({ client }) => {
    const admin = await createAdminUser()
    await invite(admin.organizationId!)
    const invitee = await UserFactory.merge({ email: INVITED_EMAIL }).create()

    const response = await client
      .post('/invitations/accept')
      .loginAs(invitee)
      .withSession({ [PENDING_INVITATION_TOKEN_SESSION_KEY]: PLAIN_TOKEN })
      .form({ token: PLAIN_TOKEN })
      .redirects(0)

    response.assertSessionMissing(PENDING_INVITATION_TOKEN_SESSION_KEY)
  })
})
