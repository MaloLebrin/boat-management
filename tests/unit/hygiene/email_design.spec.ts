import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EMAIL_COLORS, emailBrandColors, emailTheme } from '#services/email/email_theme'
import { contrastRatio, readableInkOn } from '#shared/helpers/color_contrast'
import type { EmailTableCell } from '#shared/types/email'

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

  test('a color close to the card gets a visible button outline', ({ assert }) => {
    for (const primaryColor of ['#ffffff', '#fff3b0']) {
      const { buttonBorder } = emailBrandColors({ ...branding, primaryColor })
      assert.isAtLeast(contrastRatio(buttonBorder, EMAIL_COLORS.card), 3, primaryColor)
    }
    const dark = emailBrandColors({ ...branding, primaryColor: '#123456' })
    assert.equal(dark.buttonBorder, '#123456')
  })

  test('without a color, the organization keeps the FleetAi palette', ({ assert }) => {
    assert.deepEqual(emailBrandColors({ ...branding, primaryColor: null }), emailBrandColors(null))
  })
})

test.group('Tableaux des e-mails sur mobile (unit)', () => {
  const wrap = (rows: EmailTableCell[][], columns?: string[]) => {
    const limit = emailTheme.wordLimit(rows, columns)
    return rows.map((row) => row.map((cell) => emailTheme.cellWrap(cell, limit)))
  }

  test('ordinary words are never cut', ({ assert }) => {
    const rows = [
      [
        { text: 'Remplacement des anodes', strong: true },
        { text: 'Constellation' },
        { text: '30 septembre 2026' },
      ],
    ]
    assert.deepEqual(wrap(rows, ['Tâche / Task', 'Bateau / Boat', 'Échéance / Due']), [
      ['', '', ''],
    ])
  })

  test('only the cell holding an overlong word may cut it', ({ assert }) => {
    const [row] = wrap([
      [{ text: 'E-mail' }, { text: 'jean-baptiste.delacroix_marchand@exemple-nautique.fr' }],
      [{ text: 'Nom' }, { text: 'Remplacement_anodes_moteur_babord_2026' }],
    ])
    assert.equal(row[0], '')
    assert.include(row[1], 'overflow-wrap:anywhere')
  })

  test('an amount stays on one line', ({ assert }) => {
    assert.deepEqual(wrap([[{ text: 'Total' }, { text: '12 345,00 €', align: 'right' }]]), [
      ['', 'white-space:nowrap;'],
    ])
  })
})

test.group('Chargement de la charte (unit)', () => {
  test('the preload never waits for a booted service', ({ assert }) => {
    for (const file of ['start/view.ts', 'app/services/email/email_theme.ts']) {
      const source = readFileSync(join(ROOT, file), 'utf8')
      assert.notMatch(source, /^import .*services\/main'/m, file)
    }
  })
})
