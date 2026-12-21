import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import AdminOrganizationCreationService from '#services/admin_organization_creation_service'
import EmailQueueService from '#services/email_queue_service'
import OrganizationInvitationService from '#services/organization_invitation_service'
import {
  InvitationAlreadyAcceptedError,
  InvitationUnusableError,
} from '#exceptions/organization_errors'
import { AdminOrganizationHasMembersError } from '#exceptions/platform_admin_errors'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminOrganizationDetail, PlatformAdminActionType } from '#shared/types/admin'
import type { InvitationEmailParams } from '#shared/types/email'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Création d'une organisation depuis le back-office et invitation de son
 * responsable (#1152). L'organisation naît sans membre ; le responsable entre
 * par l'invitation. Chaque écriture est consignée au journal (cible
 * `organization`) ; chaque refus n'y laisse aucune trace.
 */

const flash = (key: string, params?: Record<string, string>) =>
  i18nManager.locale('en').t(`flash.admin.organizationCreation.${key}`, params)

let sentInvitations: InvitationEmailParams[] = []

async function setup() {
  const truncate = await truncateDb()
  sentInvitations = []
  app.container.swap(
    EmailQueueService,
    () =>
      ({
        sendInvitation: async (params: InvitationEmailParams) => {
          sentInvitations.push(params)
        },
        // Envoyé par `/invitations/register` une fois le compte créé.
        sendWelcome: async () => {},
      }) as unknown as EmailQueueService
  )
  return async () => {
    app.container.restore(EmailQueueService)
    await truncate()
  }
}

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  organization_id: number | null
  metadata: { before: unknown; after: unknown }
}

async function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'organization_id', 'metadata')
    .orderBy('id', 'asc')
}

function tokenOf(params: InvitationEmailParams): string {
  return new URL(params.acceptUrl).searchParams.get('token')!
}

const VALID_BODY = {
  organizationName: 'Voiles du Ponant',
  organizationType: 'rental',
  fleetSize: '5-20',
  email: 'Capitaine@Ponant.FR',
  locale: 'fr',
}

test.group('Admin — création d’organisation : accès (#1152)', (group) => {
  group.each.setup(setup)

  test('GET et POST répondent 404 à un anonyme et à un admin d’organisation', async ({
    client,
    assert,
  }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const org = await OrganizationFactory.create()
    const before = await Organization.query().count('* as total')

    const requests = [
      () => client.get('/admin/organizations/create'),
      () => client.post('/admin/organizations').json(VALID_BODY),
      () =>
        client
          .post(`/admin/organizations/${org.id}/owner-invitation`)
          .json({ email: 'x@example.com', locale: 'fr' }),
    ]
    for (const request of requests) {
      const anonymous = await request().redirects(0)
      anonymous.assertStatus(404)
      const asOrgAdmin = await request().loginAs(orgAdmin).redirects(0)
      asOrgAdmin.assertStatus(404)
    }

    const after = await Organization.query().count('* as total')
    assert.equal(after[0].$extras.total, before[0].$extras.total)
    assert.lengthOf(await journal(), 0)
    assert.lengthOf(sentInvitations, 0)
  })

  test('le formulaire s’affiche pour un admin plateforme', async ({ client }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin/organizations/create').loginAs(admin).withInertia()
    response.assertStatus(200)
    response.assertInertiaComponent('admin/organizations/create')
  })
})

test.group('Admin — création d’organisation (#1152)', (group) => {
  group.each.setup(setup)

  test('crée l’organisation sans membre, invite le responsable et consigne les deux', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .post('/admin/organizations')
      .json(VALID_BODY)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    const organization = await Organization.findByOrFail('name', 'Voiles du Ponant')
    response.assertStatus(302)
    response.assertHeader('location', `/admin/organizations/${organization.id}`)
    assert.equal(
      response.flashMessages().success,
      flash('created', { email: 'capitaine@ponant.fr' })
    )
    assert.equal(organization.type, 'rental')
    assert.equal(organization.fleetSize, '5-20')
    assert.equal(organization.slug, 'voiles-du-ponant')

    const members = await OrganizationMembership.query().where('organizationId', organization.id)
    assert.lengthOf(members, 0)

    const invitations = await OrganizationInvitation.query().where(
      'organizationId',
      organization.id
    )
    assert.lengthOf(invitations, 1)
    assert.equal(invitations[0].email, 'capitaine@ponant.fr')
    assert.equal(invitations[0].role, 'admin')
    assert.equal(invitations[0].status, 'pending')
    assert.isNull(invitations[0].invitedById)

    assert.lengthOf(sentInvitations, 1)
    assert.equal(sentInvitations[0].to, 'capitaine@ponant.fr')
    assert.equal(sentInvitations[0].orgName, 'Voiles du Ponant')
    assert.equal(sentInvitations[0].organizationId, organization.id)
    assert.equal(sentInvitations[0].inviterName, 'FleetAi')
    assert.equal(sentInvitations[0].locale, 'fr')
    // Seule l'empreinte du jeton est stockée.
    assert.notEqual(invitations[0].token, tokenOf(sentInvitations[0]))

    const rows = await journal()
    assert.deepEqual(
      rows.map((row) => row.action),
      ['organizationCreated', 'organizationOwnerInvited']
    )
    for (const row of rows) {
      assert.equal(row.target_type, 'organization')
      assert.equal(row.target_id, String(organization.id))
      assert.equal(row.organization_id, organization.id)
      assert.equal(row.admin_user_id, admin.id)
    }
    assert.deepEqual(rows[0].metadata, { before: null, after: 'Voiles du Ponant' })
    assert.deepEqual(rows[1].metadata, { before: null, after: 'capitaine@ponant.fr' })
  })

  test('type et taille de flotte sont facultatifs', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .post('/admin/organizations')
      .json({ organizationName: 'Chantier Naval', email: 'patron@chantier.fr', locale: 'en' })
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    const organization = await Organization.findByOrFail('name', 'Chantier Naval')
    assert.isNull(organization.type)
    assert.isNull(organization.fleetSize)
    assert.lengthOf(sentInvitations, 1)
    assert.equal(sentInvitations[0].locale, 'en')
  })

  test('le validateur refuse un nom trop court, un e-mail invalide, un type inconnu, une langue absente ou inconnue', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const before = await Organization.query().count('* as total')

    for (const body of [
      { ...VALID_BODY, organizationName: 'A' },
      { ...VALID_BODY, email: 'pas-un-email' },
      { ...VALID_BODY, organizationType: 'yacht-club' },
      { ...VALID_BODY, fleetSize: '1000' },
      { ...VALID_BODY, locale: 'de' },
      { ...VALID_BODY, locale: undefined },
    ]) {
      const response = await client
        .post('/admin/organizations')
        .json(body)
        .loginAs(admin)
        .redirects(0)
      response.assertStatus(302)
    }

    const after = await Organization.query().count('* as total')
    assert.equal(after[0].$extras.total, before[0].$extras.total)
    assert.lengthOf(await journal(), 0)
    assert.lengthOf(sentInvitations, 0)
  })

  test('refuse l’adresse du compte démo, sans rien créer', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .post('/admin/organizations')
      .json({ ...VALID_BODY, email: DEMO_EMAIL })
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.flashMessages().error, flash('emailNotAllowed'))
    assert.isNull(await Organization.findBy('name', 'Voiles du Ponant'))
    assert.lengthOf(await journal(), 0)
    assert.lengthOf(sentInvitations, 0)
  })

  test('un échec d’envoi annule l’organisation, l’invitation et le journal', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    app.container.swap(
      EmailQueueService,
      () =>
        ({
          sendInvitation: async () => {
            throw new Error('queue down')
          },
        }) as unknown as EmailQueueService
    )

    const response = await client
      .post('/admin/organizations')
      .json(VALID_BODY)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(500)
    assert.isNull(await Organization.findBy('name', 'Voiles du Ponant'))
    const invitations = await OrganizationInvitation.query()
    assert.lengthOf(invitations, 0)
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — invitation du responsable (#1152)', (group) => {
  group.each.setup(setup)

  test('le responsable crée son compte depuis le lien et devient admin', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await client.post('/admin/organizations').json(VALID_BODY).loginAs(admin).redirects(0)
    const organization = await Organization.findByOrFail('name', 'Voiles du Ponant')

    const response = await client
      .post('/invitations/register')
      .json({
        token: tokenOf(sentInvitations[0]),
        firstName: 'Anne',
        lastName: 'Capitaine',
        password: 'un-mot-de-passe-solide',
        acceptTerms: true,
      })
      .redirects(0)

    response.assertStatus(302)
    const user = await User.findByOrFail('email', 'capitaine@ponant.fr')
    assert.equal(user.organizationId, organization.id)
    assert.isNotNull(user.emailVerifiedAt)
    const membership = await OrganizationMembership.query()
      .where('organizationId', organization.id)
      .where('userId', user.id)
      .firstOrFail()
    assert.equal(membership.role, 'admin')
  })

  test('la fiche montre l’invitation en attente tant qu’il n’y a aucun membre', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await client.post('/admin/organizations').json(VALID_BODY).loginAs(admin).redirects(0)
    const organization = await Organization.findByOrFail('name', 'Voiles du Ponant')

    const response = await client
      .get(`/admin/organizations/${organization.id}`)
      .loginAs(admin)
      .withInertia()
    const detail = response.inertiaProps.organization as AdminOrganizationDetail
    assert.equal(detail.ownerInvitation?.email, 'capitaine@ponant.fr')
    assert.isFalse(detail.ownerInvitation?.expired)

    await OrganizationInvitation.query()
      .where('organizationId', organization.id)
      .update({ expiresAt: DateTime.now().minus({ days: 1 }).toJSDate() })
    const expired = await client
      .get(`/admin/organizations/${organization.id}`)
      .loginAs(admin)
      .withInertia()
    assert.isTrue(
      (expired.inertiaProps.organization as AdminOrganizationDetail).ownerInvitation?.expired
    )

    // Avec un membre, la fiche ne sert plus l'invitation.
    const member = await UserFactory.merge({ organizationId: organization.id }).create()
    await OrganizationMembership.create({
      userId: member.id,
      organizationId: organization.id,
      role: 'admin',
    })
    const withMember = await client
      .get(`/admin/organizations/${organization.id}`)
      .loginAs(admin)
      .withInertia()
    assert.isNull((withMember.inertiaProps.organization as AdminOrganizationDetail).ownerInvitation)
  })

  test('renvoie l’invitation à une autre adresse : l’ancien lien ne sert plus', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await client.post('/admin/organizations').json(VALID_BODY).loginAs(admin).redirects(0)
    const organization = await Organization.findByOrFail('name', 'Voiles du Ponant')
    const firstToken = tokenOf(sentInvitations[0])

    const response = await client
      .post(`/admin/organizations/${organization.id}/owner-invitation`)
      .json({ email: 'Second@Ponant.fr', locale: 'en' })
      .header('Accept-Language', 'en')
      .header('referer', `/admin/organizations/${organization.id}`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/organizations/${organization.id}`)
    assert.equal(
      response.flashMessages().success,
      flash('invitationSent', { email: 'second@ponant.fr' })
    )

    const invitations = await OrganizationInvitation.query()
      .where('organizationId', organization.id)
      .orderBy('id', 'asc')
    assert.deepEqual(
      invitations.map((row) => [row.email, row.status]),
      [
        ['capitaine@ponant.fr', 'cancelled'],
        ['second@ponant.fr', 'pending'],
      ]
    )
    assert.lengthOf(sentInvitations, 2)
    assert.equal(sentInvitations[1].to, 'second@ponant.fr')
    assert.equal(sentInvitations[1].locale, 'en')
    assert.notEqual(tokenOf(sentInvitations[1]), firstToken)

    const rows = await journal()
    assert.equal(rows[2].action, 'organizationOwnerInvited')
    assert.deepEqual(rows[2].metadata, { before: 'capitaine@ponant.fr', after: 'second@ponant.fr' })

    // L'ancien lien est mort.
    const stale = await client
      .post('/invitations/register')
      .json({
        token: firstToken,
        firstName: 'Anne',
        lastName: 'Capitaine',
        password: 'un-mot-de-passe-solide',
        acceptTerms: true,
      })
      .redirects(0)
    stale.assertStatus(302)
    assert.isNull(await User.findBy('email', 'capitaine@ponant.fr'))
  })

  test('invite une organisation sans membre même sans invitation préalable', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const organization = await OrganizationFactory.merge({ name: 'Orpheline' }).create()

    const response = await client
      .post(`/admin/organizations/${organization.id}/owner-invitation`)
      .json({ email: 'reprise@orpheline.fr', locale: 'fr' })
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.lengthOf(sentInvitations, 1)
    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.deepEqual(rows[0].metadata, { before: null, after: 'reprise@orpheline.fr' })
  })

  test('refuse une organisation qui a déjà des membres', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const orgAdmin = await createAdminUser()

    const response = await client
      .post(`/admin/organizations/${orgAdmin.organizationId}/owner-invitation`)
      .json({ email: 'intrus@example.com', locale: 'fr' })
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.flashMessages().error, flash('hasMembers'))
    assert.lengthOf(sentInvitations, 0)
    assert.lengthOf(await journal(), 0)
    const invitations = await OrganizationInvitation.query().where(
      'organizationId',
      orgAdmin.organizationId!
    )
    assert.lengthOf(invitations, 0)
  })

  test('refuse une organisation à la suppression programmée, la démo et une absente', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const pending = await OrganizationFactory.merge({
      deletionRequestedAt: DateTime.now(),
    }).create()
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()

    const refused = await client
      .post(`/admin/organizations/${pending.id}/owner-invitation`)
      .json({ email: 'x@example.com', locale: 'fr' })
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)
    assert.equal(
      refused.flashMessages().error,
      i18nManager.locale('en').t('flash.admin.organizationManagement.pendingDeletion')
    )

    for (const id of [demo.id, 999_999]) {
      const response = await client
        .post(`/admin/organizations/${id}/owner-invitation`)
        .json({ email: 'x@example.com', locale: 'fr' })
        .header('Accept-Language', 'en')
        .loginAs(admin)
        .redirects(0)
      response.assertHeader('location', '/admin/organizations')
    }

    assert.lengthOf(sentInvitations, 0)
    assert.lengthOf(await journal(), 0)
  })
})

/**
 * Course entre un renvoi admin et l'acceptation de l'ancien lien (#1152) :
 * les deux côtés prennent le verrou de l'organisation, puis celui de
 * l'invitation. Le verrou d'une transaction tenue à la main fixe l'ordre
 * d'arrivée ; les attentes laissent à chaque requête le temps de se bloquer.
 */
test.group('Admin — invitation du responsable : course avec l’acceptation (#1152)', (group) => {
  group.each.setup(setup)

  const pause = () => new Promise((resolve) => setTimeout(resolve, 300))
  const SIGNUP = {
    firstName: 'Anne',
    lastName: 'Capitaine',
    password: 'un-mot-de-passe-solide',
    acceptTerms: true,
  }

  async function createOrganizationWithInvitation() {
    const admin = await createPlatformAdmin()
    const service = await app.container.make(AdminOrganizationCreationService)
    const organization = await service.create(
      { organizationName: 'Voiles du Ponant', email: 'capitaine@ponant.fr', locale: 'fr' },
      { userId: admin.id, ipAddress: null }
    )
    return { admin, organization, token: tokenOf(sentInvitations[0]) }
  }

  /** Ce que fait un renvoi avant de valider : verrou de l'org, annulation. */
  async function holdResend(organizationId: number) {
    const trx = await db.transaction()
    const query = Organization.query({ client: trx }).select('id').where('id', organizationId)
    query.knexQuery.forNoKeyUpdate()
    await query.first()
    await OrganizationInvitation.query({ client: trx })
      .where('organizationId', organizationId)
      .where('status', 'pending')
      .update({ status: 'cancelled' })
    return trx
  }

  test('un renvoi en cours fait refuser l’acceptation d’un compte existant', async ({ assert }) => {
    const { organization, token } = await createOrganizationWithInvitation()
    const owner = await UserFactory.merge({ email: 'capitaine@ponant.fr' }).create()
    const service = await app.container.make(OrganizationInvitationService)

    const trx = await holdResend(organization.id)
    const accepting = service.accept(token, owner.id).then(
      () => null,
      (error: unknown) => error
    )
    await pause()
    await trx.commit()

    assert.instanceOf(await accepting, InvitationAlreadyAcceptedError)
    const members = await OrganizationMembership.query().where('organizationId', organization.id)
    assert.lengthOf(members, 0)
  })

  test('un renvoi en cours fait refuser la création de compte depuis le lien', async ({
    assert,
  }) => {
    const { organization, token } = await createOrganizationWithInvitation()
    const service = await app.container.make(OrganizationInvitationService)

    const trx = await holdResend(organization.id)
    const registering = service.registerFromInvitation(token, SIGNUP).then(
      () => null,
      (error: unknown) => error
    )
    await pause()
    await trx.commit()

    assert.instanceOf(await registering, InvitationUnusableError)
    assert.isNull(await User.findBy('email', 'capitaine@ponant.fr'))
  })

  test('une acceptation en cours fait refuser le renvoi : pas de seconde invitation', async ({
    assert,
  }) => {
    const { admin, organization, token } = await createOrganizationWithInvitation()
    const invitationService = await app.container.make(OrganizationInvitationService)
    const creationService = await app.container.make(AdminOrganizationCreationService)

    // L'acceptation prend le verrou de l'org puis attend celui de
    // l'invitation ; le renvoi, arrivé après, attend celui de l'org.
    const blocker = await db.transaction()
    await OrganizationInvitation.query({ client: blocker })
      .where('organizationId', organization.id)
      .forUpdate()
    const registering = invitationService.registerFromInvitation(token, SIGNUP)
    await pause()
    const resending = creationService
      .inviteOwner(
        organization.id,
        { email: 'second@ponant.fr', locale: 'fr' },
        {
          userId: admin.id,
          ipAddress: null,
        }
      )
      .then(
        () => null,
        (error: unknown) => error
      )
    await pause()
    await blocker.commit()

    await registering
    assert.instanceOf(await resending, AdminOrganizationHasMembersError)
    const invitations = await OrganizationInvitation.query().where(
      'organizationId',
      organization.id
    )
    assert.deepEqual(
      invitations.map((row) => [row.email, row.status]),
      [['capitaine@ponant.fr', 'accepted']]
    )
    assert.lengthOf(sentInvitations, 1)
  })
})
