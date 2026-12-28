import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import Boat from '#models/boat'
import SimulatorLead from '#models/simulator_lead'
import User from '#models/user'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { UserFactory } from '#database/factories/user_factory'
import SendSimulatorNurturingEmail from '#jobs/send_simulator_nurturing_email'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import { createAdminUser } from '#tests/functional/helpers'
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
  return SimulatorLeadFactory.merge({
    email: EMAIL,
    locale: 'fr',
    followUpConsentAt: DateTime.now(),
  }).create()
}

test.group('Simulateur — accord et envoi (#1314)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => mail.restore())

  test('sans accord : le rapport seul, sans lien de désinscription', async ({ client, assert }) => {
    const { messages } = mail.fake()
    await client.post('/simulator/lead').json(simulation).redirects(0)

    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    assert.isNull(lead.followUpConsentAt)
    assert.lengthOf(messages.sent(), 1)
    const [report] = messages.sent((message) => message.hasSubject(REPORT_SUBJECT))
    const { html, text } = report.toObject().message
    assert.notInclude(String(html), '/simulator/unsubscribe/')
    assert.notInclude(String(text), '/simulator/unsubscribe/')
  })

  test('avec accord : chaque e-mail porte le lien, dans le corps et les en-têtes', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await client
      .post('/simulator/lead')
      .json({ ...simulation, followUpConsent: true })
      .redirects(0)
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    assert.isNotNull(lead.followUpConsentAt)

    await SendSimulatorNurturingEmail.dispatch({ leadId: lead.id, step: 'd3', dedupKey: 'd3' })
    await SendSimulatorNurturingEmail.dispatch({ leadId: lead.id, step: 'd7', dedupKey: 'd7' })

    const sent = messages.sent()
    assert.isAtLeast(sent.length, 3)
    for (const message of sent) {
      const { html, text } = message.toObject().message
      assert.include(String(html), links.unsubscribeUrl(lead))
      assert.include(String(text), links.unsubscribeUrl(lead))
      assert.include(String(html), links.signupUrl(lead))
      assert.include(JSON.stringify(message.toObject().message), 'List-Unsubscribe=One-Click')
    }
  })

  test('refaire la simulation sans cocher retire l’accord', async ({ client, assert }) => {
    mail.fake()
    const post = (extra: object) =>
      client
        .post('/simulator/lead')
        .json({ ...simulation, ...extra })
        .redirects(0)
    await post({ followUpConsent: true })
    await post({})
    const lead = await SimulatorLead.findByOrFail('email', EMAIL)
    assert.isNull(lead.followUpConsentAt)
  })

  test('changer d’avis sur les relances ne renvoie pas le même rapport', async ({
    client,
    assert,
  }) => {
    const { messages } = mail.fake()
    await client.post('/simulator/lead').json(simulation).redirects(0)
    await client
      .post('/simulator/lead')
      .json({ ...simulation, followUpConsent: true })
      .redirects(0)
    assert.lengthOf(
      messages.sent((message) => message.hasSubject(REPORT_SUBJECT)),
      1
    )
  })

  test('accord retiré ou jamais donné : la relance déjà programmée ne part pas', async ({
    assert,
  }) => {
    const { messages } = mail.fake()
    const lead = await consentingLead()
    await lead.merge({ followUpConsentAt: null }).save()
    await SendSimulatorNurturingEmail.dispatch({ leadId: lead.id, step: 'd7', dedupKey: 'd7' })
    assert.lengthOf(messages.sent(), 0)
  })

  test('un compte créé entre-temps à cette adresse arrête la relance', async ({ assert }) => {
    const { messages } = mail.fake()
    const lead = await consentingLead()
    await SendSimulatorNurturingEmail.dispatch({ leadId: lead.id, step: 'd7', dedupKey: 'a' })
    assert.lengthOf(
      messages.sent((message) => message.hasSubject(D7_SUBJECT)),
      1
    )

    await UserFactory.merge({ email: EMAIL }).create()
    await SendSimulatorNurturingEmail.dispatch({ leadId: lead.id, step: 'd7', dedupKey: 'b' })
    assert.lengthOf(messages.sent(), 1)
  })
})

test.group('Simulateur — désinscription (#1314)', (group) => {
  group.each.setup(() => truncateDb())

  test('le lien demande d’abord, puis désinscrit au POST', async ({ client, assert }) => {
    const lead = await consentingLead()
    const contact = DateTime.now().minus({ months: 3 }).startOf('second')
    await SimulatorLead.query().where('id', lead.id).update({ updatedAt: contact.toSQL() })
    const path = pathOf(links.unsubscribeUrl(lead))
    assert.match(path, /^\/fr\/simulator\/unsubscribe\//)

    const page = await client.get(path).withInertia()
    page.assertStatus(200)
    page.assertInertiaComponent('marketing/simulator_unsubscribe')
    assert.equal(page.inertiaProps.action, path)
    assert.isFalse(page.inertiaProps.done as boolean)
    await lead.refresh()
    assert.isNotNull(lead.followUpConsentAt)

    const done = await client.post(path).form({ 'List-Unsubscribe': 'One-Click' }).redirects(0)
    done.assertStatus(200)
    await lead.refresh()
    assert.isNull(lead.followUpConsentAt)
    // Se désinscrire ne prolonge pas la conservation.
    assert.equal(lead.updatedAt.toMillis(), contact.toMillis())
  })

  test('un jeton altéré, ou signé pour l’inscription, est refusé', async ({ client, assert }) => {
    const lead = await SimulatorLeadFactory.merge({
      locale: 'fr',
      yearBuilt: 2015,
      navigationCategory: 'C',
      followUpConsentAt: DateTime.now(),
    }).create()
    const path = pathOf(links.unsubscribeUrl(lead))
    const signupToken = pathOf(links.signupUrl(lead)).split('/').at(-1)
    for (const url of [`${path.slice(0, -4)}XXXX`, `/fr/simulator/unsubscribe/${signupToken}`]) {
      const shown = await client.get(url)
      shown.assertStatus(404)
      const posted = await client.post(url)
      posted.assertStatus(404)
    }
    await lead.refresh()
    assert.isNotNull(lead.followUpConsentAt)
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
    const lead = await consentingLead()
    await lead.merge({ yearBuilt: null, navigationCategory: null }).save()
    assert.equal(pathOf(links.signupUrl(await SimulatorLead.findOrFail(lead.id))), '/signup')

    const response = await client.get('/fr/simulator/signup/faux').redirects(0)
    response.assertHeader('location', '/signup')
    assert.isUndefined(response.session().simulatorBoat)
  })

  test('déjà connecté : retour au tableau de bord, sans bateau en session', async ({
    client,
    assert,
  }) => {
    const lead = await SimulatorLeadFactory.merge({
      yearBuilt: 2015,
      navigationCategory: 'C',
    }).create()
    const admin = await createAdminUser()
    const response = await client
      .get(pathOf(links.signupUrl(lead)))
      .loginAs(admin)
      .redirects(0)
    response.assertHeader('location', '/dashboard')
    assert.isUndefined(response.session().simulatorBoat)
  })
})
