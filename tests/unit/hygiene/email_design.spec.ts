import { test } from '@japa/runner'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import edge from 'edge.js'
import { EMAIL_COLORS, emailBrandColors, emailTheme } from '#services/email/email_theme'
import { contrastRatio, readableInkOn } from '#shared/helpers/color_contrast'

const ROOT = new URL('../../../', import.meta.url).pathname
const EMAILS_DIR = join(ROOT, 'resources/views/emails')

const templates = readdirSync(EMAILS_DIR)
  .filter((file) => file.endsWith('.edge'))
  .map((file) => ({ file, source: readFileSync(join(EMAILS_DIR, file), 'utf8') }))

const offenders = (pattern: RegExp, only = templates) =>
  only.filter(({ source }) => pattern.test(source)).map(({ file }) => file)

/** Seuil AA du texte courant. */
const AA = 4.5

test.group('Charte des e-mails (unit)', () => {
  test('templates take their colors from the theme, never a raw one', ({ assert }) => {
    assert.isAbove(templates.length, 30)
    assert.deepEqual(offenders(/#[0-9a-f]{3,8}\b(?=['";])/i), [])
  })

  test('the button is always the shared fragment', ({ assert }) => {
    const pages = templates.filter(({ file }) => file !== '_button.edge')
    assert.deepEqual(offenders(/display:inline-block/, pages), [])
  })

  test('every email uses the shared layout', ({ assert }) => {
    const emails = templates.filter(({ file }) => !file.startsWith('_'))
    assert.deepEqual(
      emails.filter(({ source }) => !source.includes("@component('emails/_layout'")),
      []
    )
  })

  test('email colors are those of the application', ({ assert }) => {
    const css = readFileSync(join(ROOT, 'inertia/css/app.css'), 'utf8').toLowerCase()
    const callouts = (['info', 'success', 'warning', 'danger'] as const).flatMap((tone) =>
      Object.values(emailTheme.callout(tone))
    )
    const missing = [...Object.values(EMAIL_COLORS), ...callouts].filter(
      (color) => !css.includes(color)
    )
    assert.deepEqual(missing, [])
  })

  test('text stays readable on its background', ({ assert }) => {
    const { card, canvas, muted, ink, inkMuted, inkSubtle, link } = EMAIL_COLORS
    for (const color of [ink, inkMuted, inkSubtle, link]) {
      assert.isAtLeast(contrastRatio(color, card), AA, color)
    }
    assert.isAtLeast(contrastRatio(inkMuted, canvas), AA)
    assert.isAtLeast(contrastRatio(inkMuted, muted), AA)
    for (const tone of ['info', 'success', 'warning', 'danger'] as const) {
      const { ink: text, background } = emailTheme.callout(tone)
      assert.isAtLeast(contrastRatio(text, background), AA, tone)
      assert.isAtLeast(contrastRatio(text, card), AA, tone)
    }
    const brand = emailBrandColors()
    assert.isAtLeast(contrastRatio(brand.buttonInk, brand.button), AA)
    assert.isAtLeast(contrastRatio(brand.headerInk, brand.header), AA)
  })
})

test.group('Marque blanche des e-mails (unit)', () => {
  const branding = { appName: 'Ponant', logoUrl: null }

  test('header and button take the organization color, with a readable ink', ({ assert }) => {
    const dark = emailBrandColors({ ...branding, primaryColor: '#123456' })
    assert.equal(dark.header, '#123456')
    assert.equal(dark.button, '#123456')
    assert.equal(dark.buttonInk, '#ffffff')

    const pale = emailBrandColors({ ...branding, primaryColor: '#fff3b0' })
    assert.equal(pale.buttonInk, readableInkOn('#fff3b0'))
    assert.notEqual(pale.buttonInk, '#ffffff')
  })

  test('without a color, the organization keeps the FleetAi palette', ({ assert }) => {
    assert.deepEqual(emailBrandColors({ ...branding, primaryColor: null }), emailBrandColors(null))
  })

  test('the FleetAi logo sits in the header, never in a white-label one', async ({ assert }) => {
    const render = (props: object) =>
      edge.renderRaw(
        "@component('emails/_layout', { branding })\n@slot('content')\nx\n@end\n@end",
        props
      )
    const fleetAi = await render({ branding: null })
    assert.include(fleetAi, `src="${emailTheme.logoUrl}"`)
    assert.isTrue(existsSync(join(ROOT, 'public', new URL(emailTheme.logoUrl).pathname)))

    const named = await render({ branding: { ...branding, primaryColor: null } })
    assert.notInclude(named, emailTheme.logoUrl)
    assert.include(named, 'Ponant')

    const logoUrl = 'https://example.com/ponant.png'
    const logo = await render({ branding: { ...branding, logoUrl, primaryColor: null } })
    assert.notInclude(logo, emailTheme.logoUrl)
    assert.include(logo, logoUrl)
  })
})
