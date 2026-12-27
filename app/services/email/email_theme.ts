import { contrastRatio, readableInkOn } from '#shared/helpers/color_contrast'
import { SUPPORTED_EMAIL_LOCALES } from '#shared/constants/email'
import type { BrandingEmailParams } from '#shared/types/branding'
import type { EmailBrandColors, EmailCalloutTone, EmailTableCell } from '#shared/types/email'

/**
 * Charte des e-mails : la palette de `inertia/css/app.css`, recopiée ici parce
 * qu'une messagerie ne lit ni feuille de style ni variable CSS. Exposée aux
 * gabarits Edge sous `theme` (`start/view.ts`) — un gabarit n'écrit donc aucune
 * couleur lui-même (`tests/unit/hygiene/email_design.spec.ts`).
 */
export const EMAIL_COLORS = {
  canvas: '#faf6ee', // cream
  card: '#ffffff',
  muted: '#f4ede0', // paper
  border: '#ebe2d0', // bone
  ink: '#0d1b26', // fg
  inkMuted: '#56697d', // fg-muted
  inkSubtle: '#5f7183', // fg-subtle
  navy: '#0b1d2e', // navy-900
  link: '#1a3a55', // navy-700
  coral: '#e2674f', // coral-500 : filet, jamais sous du texte blanc (3,3:1)
  coralStrong: '#b84233', // coral-700 : bouton, 5,5:1 avec le blanc
} as const

const FONT = "'Source Sans 3','Segoe UI',Arial,Helvetica,sans-serif"

/**
 * Coupe un mot plus long que la ligne (adresse, référence) au lieu d'élargir
 * l'e-mail. `break-word` seul ne suffit pas : la largeur minimale d'une cellule
 * de tableau continue d'y compter le mot entier.
 */
const BREAK_LONG_WORDS = 'overflow-wrap:anywhere;word-break:break-word;'

/** Fond, bord et encre d'un encart : paliers `-50`, `-600` et `-700` de la charte. */
const CALLOUTS: Record<EmailCalloutTone, { background: string; border: string; ink: string }> = {
  info: { background: '#eef3f8', border: '#3d6f9c', ink: '#1a3a55' },
  success: { background: '#e6f3ec', border: '#27856a', ink: '#1f6b54' },
  warning: { background: '#fcf4e0', border: '#b87b1d', ink: '#965e0e' },
  danger: { background: '#fdeee8', border: '#e2674f', ink: '#b84233' },
}

/** Styles en ligne partagés, un par rôle de texte ou de cellule. */
const STYLES = {
  font: `font-family:${FONT};`,
  title: `margin:0 0 16px;color:${EMAIL_COLORS.navy};font-family:${FONT};font-size:24px;line-height:1.3;font-weight:bold;${BREAK_LONG_WORDS}`,
  subtitle: `margin:28px 0 12px;color:${EMAIL_COLORS.navy};font-family:${FONT};font-size:17px;line-height:1.4;font-weight:bold;${BREAK_LONG_WORDS}`,
  text: `margin:0 0 16px;color:${EMAIL_COLORS.ink};font-family:${FONT};font-size:16px;line-height:1.6;${BREAK_LONG_WORDS}`,
  greeting: `margin:0 0 8px;color:${EMAIL_COLORS.inkMuted};font-family:${FONT};font-size:16px;line-height:1.6;${BREAK_LONG_WORDS}`,
  note: `margin:20px 0 0;color:${EMAIL_COLORS.inkSubtle};font-family:${FONT};font-size:14px;line-height:1.5;${BREAK_LONG_WORDS}`,
  footer: `margin:32px 0 0;padding:16px 0 0;border-top:1px solid ${EMAIL_COLORS.border};color:${EMAIL_COLORS.inkSubtle};font-family:${FONT};font-size:13px;line-height:1.6;${BREAK_LONG_WORDS}`,
  footerLink: `color:${EMAIL_COLORS.inkSubtle};text-decoration:underline;`,
  link: `color:${EMAIL_COLORS.link};font-weight:bold;text-decoration:underline;`,
  table: `margin:0 0 24px;border:1px solid ${EMAIL_COLORS.border};border-radius:12px;border-collapse:separate;`,
  headCell: `padding:10px 7px;background-color:${EMAIL_COLORS.muted};color:${EMAIL_COLORS.inkMuted};font-family:${FONT};font-size:13px;line-height:1.4;font-weight:bold;`,
  cell: `padding:12px 7px;border-top:1px solid ${EMAIL_COLORS.border};color:${EMAIL_COLORS.ink};font-family:${FONT};font-size:15px;line-height:1.4;`,
} as const

/** Contraste minimal d'un bouton avec la carte (WCAG 1.4.11). */
const MIN_BUTTON_CONTRAST = 3

/**
 * Couleurs du bandeau et du bouton. En marque blanche, les deux prennent la
 * couleur de l'organisation, avec l'encre qui y reste lisible. Une couleur trop
 * proche du blanc de la carte reçoit un contour, sinon le bouton disparaît.
 */
export function emailBrandColors(branding?: BrandingEmailParams | null): EmailBrandColors {
  const primary = branding?.primaryColor
  if (primary) {
    const ink = readableInkOn(primary)
    const outline =
      contrastRatio(primary, EMAIL_COLORS.card) < MIN_BUTTON_CONTRAST
        ? EMAIL_COLORS.inkSubtle
        : primary
    return {
      header: primary,
      headerInk: ink,
      rule: outline,
      button: primary,
      buttonInk: ink,
      buttonBorder: outline,
    }
  }
  return {
    header: EMAIL_COLORS.navy,
    headerInk: '#ffffff',
    rule: EMAIL_COLORS.coral,
    button: EMAIL_COLORS.coralStrong,
    buttonInk: '#ffffff',
    buttonBorder: EMAIL_COLORS.coralStrong,
  }
}

/** Largeur d'un tableau dans un écran de 375 px, marges de l'e-mail retirées. */
const MOBILE_TABLE_WIDTH = 321
const CELL_PADDING = 14
/** Largeur moyenne d'une minuscule : cellule en gras, normale, précision. */
const CHAR_WIDTH = { strong: 8, regular: 7, detail: 6 }
/** Une capitale est plus large qu'une minuscule. */
const CAPITAL_RATIO = 1.4
/** Un mot n'est pas réduit sous cette largeur (environ huit lettres). */
const MIN_WORD_WIDTH = 60
/** Au-delà (environ vingt lettres), c'est une adresse ou une référence : toujours sécable. */
const MAX_WORD_WIDTH = 160

/** Largeur estimée d'un texte, en pixels. */
function textWidth(text: string, charWidth: number): number {
  const capitals = text.match(/\p{Lu}/gu)?.length ?? 0
  return (text.length + capitals * (CAPITAL_RATIO - 1)) * charWidth
}

const longestWord = (text: string, charWidth: number) =>
  Math.max(...text.split(/[\s-]+/).map((word) => textWidth(word, charWidth)))

const isNoWrap = (cell: EmailTableCell) => cell.align === 'right' && !cell.href

const cellCharWidth = (cell: EmailTableCell) =>
  cell.strong || cell.href ? CHAR_WIDTH.strong : CHAR_WIDTH.regular

const longestWordOf = (cell: EmailTableCell) =>
  Math.max(
    longestWord(cell.text, cellCharWidth(cell)),
    longestWord(cell.detail ?? '', CHAR_WIDTH.detail)
  )

/**
 * Largeur au-delà de laquelle un mot doit pouvoir être coupé pour que le
 * tableau tienne sur un mobile. Les mots courants restent entiers tant qu'il y
 * a la place ; sinon, on raccourcit les plus longs d'abord.
 */
function wordLimit(rows: EmailTableCell[][], columns: string[] = []): number {
  /** Par colonne : `fixed` ne se coupe pas (en-tête, montant), `word` se coupe. */
  const widths = columns.map((column) => ({
    fixed: longestWord(column, CHAR_WIDTH.regular),
    word: 0,
  }))
  for (const row of rows) {
    row.forEach((cell, index) => {
      const width = (widths[index] ??= { fixed: 0, word: 0 })
      if (isNoWrap(cell)) {
        width.fixed = Math.max(width.fixed, textWidth(cell.text, cellCharWidth(cell)))
      } else {
        width.word = Math.max(width.word, longestWordOf(cell))
      }
    })
  }
  const available = MOBILE_TABLE_WIDTH - widths.length * CELL_PADDING
  const fits = (limit: number) =>
    widths.reduce((sum, { fixed, word }) => sum + Math.max(fixed, Math.min(word, limit)), 0) <=
    available

  let limit = MAX_WORD_WIDTH
  while (limit > MIN_WORD_WIDTH && !fits(limit)) limit--
  return limit
}

/** Retour à la ligne d'une cellule : `limit` vient de `wordLimit`. */
function cellWrap(cell: EmailTableCell, limit: number): string {
  if (isNoWrap(cell)) return 'white-space:nowrap;'
  return longestWordOf(cell) > limit ? BREAK_LONG_WORDS : ''
}

/**
 * Signature du pied : une langue si l'e-mail en a une, les deux sinon. Le
 * service i18n attend le démarrage de l'application : importé en tête de
 * fichier, il ferait de `start/view.ts` un preload à risque (`adonisrc.ts`).
 */
async function tagline(lang?: string): Promise<string> {
  const { default: i18nManager } = await import('@adonisjs/i18n/services/main')
  return SUPPORTED_EMAIL_LOCALES.filter((locale) => !lang || locale === lang)
    .map((locale) => i18nManager.locale(locale).t('emails.layout.tagline'))
    .join(' / ')
}

/** Objet `theme` lu par les gabarits et fragments de `resources/views/emails`. */
export const emailTheme = {
  colors: EMAIL_COLORS,
  styles: STYLES,
  callout: (tone: EmailCalloutTone) => CALLOUTS[tone],
  ink: (tone?: EmailCalloutTone) => (tone ? CALLOUTS[tone].ink : EMAIL_COLORS.ink),
  breakLongWords: BREAK_LONG_WORDS,
  brand: emailBrandColors,
  wordLimit,
  cellWrap,
  tagline,
}
