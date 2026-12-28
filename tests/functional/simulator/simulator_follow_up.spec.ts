import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import Boat from '#models/boat'
import QueueDedupKey from '#models/queue_dedup_key'
import SimulatorLead from '#models/simulator_lead'
import User from '#models/user'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { UserFactory } from '#database/factories/user_factory'
import SendSimulatorNurturingEmail from '#jobs/send_simulator_nurturing_email'
import SimulatorFollowUpConsent from '#models/simulator_follow_up_consent'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import { confirmedConsent } from '#tests/functional/simulator/helpers'
import { createAdminUser, createBoatOwnerUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/** Accord, désinscription et bateau conservé dans les e-mails du simulateur (#1314). */

const REPORT_SUBJECT = "Ton estimation d'entretien bateau — FleetAi"
const D7_SUBJECT = "Ton estimation d'entretien est toujours là"
// Adresse avec point et suffixe : elle doit rester celle que stocke `users`.
const EMAIL = 'jean.dupont+mer@gmail.com'

const simulation = {
  email: 'Jean.Dupont+mer@gmail.com',
  boatType: 'motorboat',
  lengthM: 8.5,
  yearBuilt: 2015,
  navigationCategory: 'C',
  hullWear: 'good',
  engineWear: 'good',
  safetyWear: 'good',
  riggingWear: null,
  totalMin: 1380,
  totalMax: 1970,
  locale: 'fr',
}

const signup = {
  firstName: 'Jean',
  lastName: 'Dupont',
  email: EMAIL,
  password: 'Password123!',
  organizationName: 'Marina Dupont',
  acceptTerms: true,
}

const links = new SimulatorLeadLinkService()
const pathOf = (url: string) => new URL(url).pathname

async function consentingLead() {
  const lead = await SimulatorLeadFactory.merge({
    email: EMAIL,
    locale: 'fr',
    yearBuilt: 2015,
    navigationCategory: 'C',
  }).create()
  return { lead, consent: await confirmedConsent(lead.id) }
}

const reload = (consent: SimulatorFollowUpConsent) =>
  SimulatorFollowUpConsent.findOrFail(consent.id)

test.group('Simulateur — accord et envoi (#1314)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => mail.restore())

  test('sans accord : le rapport seul, sans lien de confirmation ni de désinscription', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await client.post('/simulator/lead').json(simulation).redirects(0)

    assert.isEmpty(await SimulatorFollowUpConsent.all())
    assert.lengthOf(messages.sent(), 1)
    const [report] = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
    const { html, text } = report.toObject().message
    for (const body of [String(html), String(text)]) {
      assert.notInclude(body, '/simulator/unsubscribe/')
      assert.notInclude(body, '/simulator/confirm/')
    }
  })

  test('la case ne suffit pas : les relances attendent la confirmation depuis le rapport', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await client
      .post('/simulator/lead')
      .json({ ...simulation, followUpConsent: true })
      .redirects(0)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    const consent = await SimulatorFollowUpConsent.firstOrFail()
    await consent.refresh()
    assert.isNull(consent.confirmedAt)
    assert.lengthOf(messages.sent(), 1)
    const report = messages.sent()[0].toObject().message
    for (const body of [String(report.html), String(report.text)]) {
      assert.include(body, links.confirmUrl(lead, consent))
      assert.include(body, links.unsubscribeUrl(lead))
    }

    const path = pathOf(links.confirmUrl(lead, consent))
    const page = await client.get(path).withInertia()
    page.assertStatus(200)
    page.assertInertiaComponent('marketing/simulator_follow_up')
    page.assertInertiaPropsContains({ intent: 'confirm', action: path, done: false })
    await consent.refresh()
    // Ouvrir le lien ne confirme rien : un antivirus de messagerie le suit aussi.
    assert.isNull(consent.confirmedAt)

    const confirmed = await client.post(path).redirects(0)
    confirmed.assertStatus(200)
    await consent.refresh()
    assert.isNotNull(consent.confirmedAt)
    // Deux clés, une par relance, propres à cet accord ; reconfirmer n'en ajoute pas.
    await client.post(path).redirects(0)
    const keys = await QueueDedupKey.query().where('key', 'like', 'simulator-follow-up-%')
    assert.sameMembers(
      keys.map(({ key }) => key),
      [`simulator-follow-up-d3:${consent.id}`, `simulator-follow-up-d7:${consent.id}`]
    )
  })

  test('chaque relance porte les liens, dans le corps et les en-têtes', async ({ assert }) => {
    const { messages } = mail.fake()
    const { lead, consent } = await consentingLead()
    for (const step of ['d3', 'd7'] as const) {
      await SendSimulatorNurturingEmail.dispatch({ consentId: consent.id, step, dedupKey: step })
    }
    const sent = messages.sent()
    assert.lengthOf(sent, 2)
    for (const message of sent) {
      const { html, text } = message.toObject().message
      assert.include(String(html), links.unsubscribeUrl(lead))
      assert.include(String(text), links.unsubscribeUrl(lead))
      assert.include(String(html), links.signupUrl(lead))
      assert.include(JSON.stringify(message.toObject().message), 'List-Unsubscribe=One-Click')
    }
  })

  test('refaire la simulation sans cocher retire l’accord, et garde ses dates', async ({
    client,
    assert,
  }) => {
    mail.fake()
    const { consent } = await consentingLead()
    await client.post('/simulator/lead').json(simulation).redirects(0)
    const after = await reload(consent)
    assert.isNotNull(after.withdrawnAt)
    assert.isNotNull(after.confirmedAt)
  })

  test('un accord en attente ou en cours est gardé, un accord terminé en demande un nouveau', async ({
    client,
    assert,
  }) => {
    mail.fake()
    const { consent } = await consentingLead()
    const agree = () =>
      client
        .post('/simulator/lead')
        .json({ ...simulation, followUpConsent: true })
        .redirects(0)
    await agree()
    assert.lengthOf(await SimulatorFollowUpConsent.all(), 1)

    const old = DateTime.now().minus({ months: 3 })
    await consent.merge({ requestedAt: old, confirmedAt: old }).save()
    await agree()
    await agree()
    const pending = await SimulatorFollowUpConsent.query().whereNull('confirmedAt')
    assert.lengthOf(await SimulatorFollowUpConsent.all(), 2)
    assert.lengthOf(pending, 1)
  })

  test('cocher la case après coup renvoie le rapport, avec le lien de confirmation', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await client.post('/simulator/lead').json(simulation).redirects(0)
    for (let i = 0; i < 2; i++) {
      await client
        .post('/simulator/lead')
        .json({ ...simulation, followUpConsent: true })
        .redirects(0)
    }
    const reports = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
    assert.lengthOf(reports, 2)
    assert.include(String(reports[1].toObject().message.html), '/simulator/confirm/')
  })

  test('accord retiré, non confirmé ou antérieur à #1314 : la relance programmée ne part pas', async ({
    assert,
  }) => {
    const { messages } = mail.fake()
    const { consent } = await consentingLead()
    const send = (consentId?: string) =>
      SendSimulatorNurturingEmail.dispatch({ consentId, step: 'd7', dedupKey: 'd7' })
    await consent.merge({ withdrawnAt: DateTime.now() }).save()
    await send(consent.id)
    await consent.merge({ withdrawnAt: null, confirmedAt: null }).save()
    await send(consent.id)
    await send(undefined)
    assert.lengthOf(messages.sent(), 0)
  })

  test('un compte créé entre-temps à cette adresse arrête la relance', async ({ assert }) => {
    const { messages } = mail.fake()
    const { consent } = await consentingLead()
    const send = (dedupKey: string) =>
      SendSimulatorNurturingEmail.dispatch({ consentId: consent.id, step: 'd7', dedupKey })
    await send('a')
    assert.lengthOf(
      messages.sent((message) => message.hasSubject(D7_SUBJECT)),
      1
    )

    await UserFactory.merge({ email: EMAIL }).create()
    await send('b')
    assert.lengthOf(messages.sent(), 1)
  })
})

test.group('Simulateur — désinscription (#1314)', (group) => {
  group.each.setup(() => truncateDb())

  test('le lien demande d’abord, puis désinscrit au POST', async ({ client, assert }) => {
    const { lead, consent } = await consentingLead()
    const contact = DateTime.now().minus({ months: 3 }).startOf('second')
    await SimulatorLead.query().where('id', lead.id).update({ updatedAt: contact.toSQL() })
    const path = pathOf(links.unsubscribeUrl(lead))
    assert.match(path, /^\/fr\/simulator\/unsubscribe\//)

    const page = await client.get(path).withInertia()
    page.assertStatus(200)
    page.assertInertiaComponent('marketing/simulator_follow_up')
    assert.equal(page.inertiaProps.action, path)
    assert.isFalse(page.inertiaProps.done as boolean)
    await consent.refresh()
    assert.isNull(consent.withdrawnAt)

    const done = await client.post(path).form({ 'List-Unsubscribe': 'One-Click' }).redirects(0)
    done.assertStatus(200)
    const withdrawn = await reload(consent)
    assert.isNotNull(withdrawn.withdrawnAt)
    // La preuve de l'accord reste.
    assert.isNotNull(withdrawn.confirmedAt)
    await lead.refresh()
    // Se désinscrire ne prolonge pas la conservation.
    assert.equal(lead.updatedAt.toMillis(), contact.toMillis())
  })

  test('un jeton altéré, ou signé pour l’inscription, est refusé', async ({ client, assert }) => {
    const lead = await SimulatorLeadFactory.merge({
      locale: 'fr',
      yearBuilt: 2015,
      navigationCategory: 'C',
    }).create()
    const consent = await confirmedConsent(lead.id)
    const path = pathOf(links.unsubscribeUrl(lead))
    const signupToken = pathOf(links.signupUrl(lead)).split('/').at(-1)
    for (const url of [
      `${path.slice(0, -4)}XXXX`,
      `/fr/simulator/unsubscribe/${signupToken}`,
      `/fr/simulator/unsubscribe/${links.confirmToken(consent.id)}`,
    ]) {
      const shown = await client.get(url).withInertia()
      shown.assertStatus(404)
      shown.assertInertiaComponent('errors/not_found')
      const posted = await client.post(url)
      posted.assertStatus(404)
    }
    await consent.refresh()
    assert.isNull(consent.withdrawnAt)
  })

  test('un lien de confirmation retiré depuis ne redonne pas l’accord', async ({
    client,
    assert,
  }) => {
    const { lead, consent } = await consentingLead()
    await consent.merge({ confirmedAt: null, withdrawnAt: DateTime.now() }).save()
    const path = pathOf(links.confirmUrl(lead, consent))
    const shown = await client.get(path)
    shown.assertStatus(404)
    const posted = await client.post(path)
    posted.assertStatus(404)
    await consent.refresh()
    assert.isNull(consent.confirmedAt)
  })
})

test.group('Simulateur — inscription depuis un e-mail (#1314)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => mail.restore())

  test('le lien reprend le bateau, créé avec le compte', async ({ client, assert }) => {
    mail.fake()
    await client.post('/simulator/lead').json(simulation).redirects(0)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)

    const opened = await client.get(pathOf(links.signupUrl(lead))).redirects(0)
    opened.assertStatus(302)
    opened.assertHeader('location', '/signup?from=simulator')

    await client.post('/signup').withSession(opened.session()).form(signup).redirects(0)

    const user = await User.findByOrFail('email', EMAIL)
    const boat = await Boat.query().where('organizationId', user.organizationId!).firstOrFail()
    assert.equal(boat.type, 'motorboat')
    assert.equal(boat.lengthM, 8.5)
    assert.equal(boat.yearBuilt, 2015)
    assert.equal(boat.navigationCategory, 'C')
  })

  test('un lead ancien ou un jeton illisible mène à l’inscription simple', async ({
    client,
    assert,
  }) => {
    const { lead } = await consentingLead()
    await lead.merge({ yearBuilt: null, navigationCategory: null }).save()
    assert.equal(pathOf(links.signupUrl(await SimulatorLead.findOrFail(lead.id))), '/signup')

    const response = await client.get('/fr/simulator/signup/faux').redirects(0)
    response.assertHeader('location', '/signup')
    assert.isUndefined(response.session().simulatorBoat)
  })

  const accountLead = () =>
    SimulatorLeadFactory.merge({
      locale: 'fr',
      boatType: 'motorboat',
      lengthM: 8.5,
      yearBuilt: 2015,
      navigationCategory: 'C',
    }).create()

  test('adresse avec un compte : le rapport propose d’ajouter le bateau, pas de s’inscrire', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await UserFactory.merge({ email: EMAIL }).create()
    await client
      .post('/simulator/lead')
      .json({ ...simulation, followUpConsent: true })
      .redirects(0)
    const { html, text } = messages.sent()[0].toObject().message
    assert.include(String(html), 'Ajouter ce bateau à ma flotte')
    assert.include(String(text), 'ajoute ce bateau à ta flotte')
    for (const body of [String(html), String(text)]) {
      assert.notMatch(body, /Crée ton compte|Créer mon compte/)
      // Aucune relance ne partira : rien à confirmer ni à arrêter.
      assert.notInclude(body, '/simulator/confirm/')
      assert.notInclude(body, '/simulator/unsubscribe/')
    }
  })

  test('compte existant, déconnecté : connexion, puis ajout du bateau à la flotte', async ({
    client,
    assert,
  }) => {
    const lead = await accountLead()
    const admin = await createAdminUser()
    await admin.merge({ email: lead.email.toLowerCase(), password: 'Password123!' }).save()

    const opened = await client.get(pathOf(links.signupUrl(lead))).redirects(0)
    opened.assertHeader('location', '/login')
    const login = await client
      .post('/login')
      .withSession(opened.session())
      .form({ email: admin.email, password: 'Password123!' })
      .redirects(0)
    login.assertHeader('location', '/simulator/add-boat')

    const page = await client
      .get('/simulator/add-boat')
      .withSession({ simulatorBoat: opened.session().simulatorBoat })
      .loginAs(admin)
      .withInertia()
    page.assertInertiaComponent('marketing/simulator_add_boat')
    page.assertInertiaPropsContains({ canAddBoat: true })
    assert.isEmpty(await Boat.query().where('organizationId', admin.organizationId!))

    const created = await client
      .post('/boats/from-simulator')
      .withSession({ simulatorBoat: opened.session().simulatorBoat })
      .loginAs(admin)
      .json(opened.session().simulatorBoat)
      .redirects(0)
    const boat = await Boat.query().where('organizationId', admin.organizationId!).firstOrFail()
    created.assertHeader('location', `/boats/${boat.id}`)
    assert.equal(boat.lengthM, 8.5)
    assert.isUndefined(created.session().simulatorBoat)
  })

  test('déjà connecté : directement à l’ajout', async ({ client, assert }) => {
    const lead = await accountLead()
    const response = await client
      .get(pathOf(links.signupUrl(lead)))
      .loginAs(await createAdminUser())
      .redirects(0)
    response.assertHeader('location', '/simulator/add-boat')
    assert.equal(response.session().simulatorBoat.lengthM, 8.5)
  })

  test('sans bateau en session, ou sans le droit d’en créer : tableau de bord', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const empty = await client.get('/simulator/add-boat').loginAs(admin).redirects(0)
    empty.assertHeader('location', '/dashboard')

    const owner = await createBoatOwnerUser(admin.organizationId!)
    const boat = links.resolveSignupToken(
      pathOf(links.signupUrl(await accountLead()))
        .split('/')
        .at(-1)!
    )
    const session = { simulatorBoat: (await boat)!.boat }
    const page = await client
      .get('/simulator/add-boat')
      .withSession(session)
      .loginAs(owner)
      .redirects(0)
    page.assertHeader('location', '/dashboard')
    await client.post('/boats/from-simulator').loginAs(owner).json(session.simulatorBoat)
    assert.isEmpty(await Boat.query().where('organizationId', admin.organizationId!))
  })
})
