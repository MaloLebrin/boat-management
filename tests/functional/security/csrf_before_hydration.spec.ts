import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import SessionMiddleware from '@adonisjs/session/session_middleware'
import { errors as shieldErrors } from '@adonisjs/shield'
import ShieldMiddleware from '@adonisjs/shield/shield_middleware'
import InertiaMiddleware from '#middleware/inertia_middleware'
import MarketingContentService from '#services/marketing_content_service'
import { contactMessageValidator } from '#validators/contact'
import i18nManager from '@adonisjs/i18n/services/main'

/**
 * Formulaire soumis avant l'hydratation (#1197) : le navigateur poste lui-même
 * le HTML du serveur, sans l'en-tête `X-XSRF-TOKEN` du client Inertia. Sans
 * champ `_csrf` dans ce HTML, Shield répondait 419.
 *
 * `start/kernel.ts` retire Shield du pipeline en test : on rejoue ici les vrais
 * middlewares et le vrai rendu SSR, puis le POST natif sur la même session.
 */
const CSRF_SECRET_KEY = 'csrf-secret'

const PAGES: { component: string; action: string; props: object }[] = [
  { component: 'auth/login', action: '/login', props: {} },
  { component: 'auth/signup', action: '/signup', props: {} },
  { component: 'auth/forgot_password', action: '/forgot-password', props: {} },
  { component: 'auth/reset_password', action: '/reset-password', props: { token: 'jeton' } },
  { component: 'auth/two_factor_challenge', action: '/login/2fa', props: {} },
  {
    component: 'auth/verify_email',
    action: '/verify-email/resend',
    props: { email: 'marie@example.com', isVerified: false },
  },
  {
    component: 'notifications/unsubscribe',
    action: '/notifications/unsubscribe/1',
    props: { action: '/notifications/unsubscribe/1', target: 'fleet', done: false },
  },
  {
    component: 'reports/digest_unsubscribe',
    action: '/reports/digest/unsubscribe/1',
    props: { action: '/reports/digest/unsubscribe/1', kind: 'weekly', done: false },
  },
  {
    component: 'notifications/lifecycle_unsubscribe',
    action: '/emails/lifecycle/unsubscribe/1',
    props: { action: '/emails/lifecycle/unsubscribe/1', done: false },
  },
  {
    component: 'marketing/simulator_follow_up',
    action: '/fr/simulator/unsubscribe/1',
    props: { intent: 'unsubscribe', action: '/fr/simulator/unsubscribe/1', done: false },
  },
  {
    component: 'invitations/accept',
    action: '/invitations/register',
    props: {
      error: null,
      token: 'jeton',
      isAuthenticated: false,
      accountExists: false,
      invitation: {
        email: 'marie@example.com',
        orgName: 'Marina Bleue',
        role: 'member',
        invitedByName: null,
      },
    },
  },
]

async function renderPage(component: string, props: object, headers: Record<string, string> = {}) {
  const ctx = await testUtils.createHttpContext()
  ctx.request.request.method = 'GET'
  ctx.request.request.url = '/page'
  Object.assign(ctx.request.request.headers, headers)

  const session = await app.container.make(SessionMiddleware)
  const shield = await app.container.make(ShieldMiddleware)
  const inertia = await app.container.make(InertiaMiddleware)

  let output: unknown
  let secret = ''
  await session.handle(ctx, () =>
    shield.handle(ctx, () =>
      inertia.handle(ctx, async () => {
        output = await ctx.inertia.render(component as never, props as never)
        secret = ctx.session.get(CSRF_SECRET_KEY)
      })
    )
  )
  return { output, secret }
}

/** Le `<form>` tel que le navigateur le poste sans JavaScript. */
function nativeForm(html: string, action: string): string {
  const forms = html.match(/<form\b[\s\S]*?<\/form>/g) ?? []
  return forms.find((form) => form.includes(`action="${action}"`)) ?? ''
}

async function postNatively(action: string, secret: string, body: Record<string, string>) {
  const ctx = await testUtils.createHttpContext()
  ctx.request.request.method = 'POST'
  ctx.request.request.url = action
  ctx.route = { pattern: action } as typeof ctx.route
  ctx.request.setInitialBody(body)

  const session = await app.container.make(SessionMiddleware)
  const shield = await app.container.make(ShieldMiddleware)
  let reached = false
  await session.handle(ctx, async () => {
    ctx.session.put(CSRF_SECRET_KEY, secret)
    await shield.handle(ctx, async () => {
      reached = true
    })
  })
  return reached
}

test.group("CSRF — formulaire soumis avant l'hydratation (#1197)", () => {
  for (const { component, action, props } of PAGES) {
    test(`${component} : le POST natif du HTML serveur passe Shield`, async ({ assert }) => {
      const { output, secret } = await renderPage(component, props)
      const form = nativeForm(String(output), action)
      assert.include(form, 'method="post"')

      const token = form.match(/<input type="hidden" name="_csrf" value="([^"]+)"/)?.[1]
      assert.isString(token, `champ _csrf absent du formulaire de ${component}`)
      assert.isTrue(await postNatively(action, secret, { _csrf: token! }))
    })
  }

  test('marketing/contact : le POST natif passe Shield et chaque champ a un nom (#1246)', async ({
    assert,
  }) => {
    const content = await app.container.make(MarketingContentService)
    const { output, secret } = await renderPage('marketing/contact', {
      t: content.contactPage(i18nManager.locale('fr')),
      contactSent: false,
      contactRefusal: null,
    })
    const form = nativeForm(String(output), '/contact#contact-form')
    assert.include(form, 'method="post"')
    for (const field of Object.keys(contactMessageValidator.schema.getProperties())) {
      assert.include(form, `name="${field}"`)
    }

    const token = form.match(/<input type="hidden" name="_csrf" value="([^"]+)"/)?.[1]
    assert.isString(token)
    assert.isTrue(await postNatively('/contact', secret, { _csrf: token! }))
  })

  test('la protection reste entière : jeton absent ou étranger à la session refusé', async ({
    assert,
  }) => {
    const { secret } = await renderPage('auth/login', {})
    const other = await renderPage('auth/login', {})
    const foreign = String(other.output).match(/name="_csrf" value="([^"]+)"/)?.[1]
    assert.isString(foreign)

    await assert.rejects(() => postNatively('/login', secret, {}), shieldErrors.E_BAD_CSRF_TOKEN)
    await assert.rejects(
      () => postNatively('/login', secret, { _csrf: foreign! }),
      shieldErrors.E_BAD_CSRF_TOKEN
    )
  })

  test('une visite Inertia ne reçoit pas le jeton en prop', async ({ assert }) => {
    const { output } = await renderPage('auth/login', {}, { 'x-inertia': 'true' })
    const page = output as { props: Record<string, unknown> }
    assert.property(page.props, 'locale')
    assert.isUndefined(page.props.csrfToken)
  })
})
