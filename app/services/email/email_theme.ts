import i18nManager from '@adonisjs/i18n/services/main'
import { readableInkOn } from '#shared/helpers/color_contrast'
import { SUPPORTED_EMAIL_LOCALES } from '#shared/constants/email'
import type { BrandingEmailParams } from '#shared/types/branding'
import type { EmailBrandColors, EmailCalloutTone } from '#shared/types/email'
import env from '#start/env'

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
  title: `margin:0 0 16px;color:${EMAIL_COLORS.navy};font-family:${FONT};font-size:24px;line-height:1.3;font-weight:bold;`,
  subtitle: `margin:28px 0 12px;color:${EMAIL_COLORS.navy};font-family:${FONT};font-size:17px;line-height:1.4;font-weight:bold;`,
  text: `margin:0 0 16px;color:${EMAIL_COLORS.ink};font-family:${FONT};font-size:16px;line-height:1.6;`,
  greeting: `margin:0 0 8px;color:${EMAIL_COLORS.inkMuted};font-family:${FONT};font-size:16px;line-height:1.6;`,
  note: `margin:20px 0 0;color:${EMAIL_COLORS.inkSubtle};font-family:${FONT};font-size:14px;line-height:1.5;`,
  footer: `margin:32px 0 0;padding:16px 0 0;border-top:1px solid ${EMAIL_COLORS.border};color:${EMAIL_COLORS.inkSubtle};font-family:${FONT};font-size:13px;line-height:1.6;`,
  footerLink: `color:${EMAIL_COLORS.inkSubtle};text-decoration:underline;`,
  link: `color:${EMAIL_COLORS.link};font-weight:bold;text-decoration:underline;`,
  table: `margin:0 0 24px;border:1px solid ${EMAIL_COLORS.border};border-radius:12px;border-collapse:separate;`,
  headCell: `padding:10px;background-color:${EMAIL_COLORS.muted};color:${EMAIL_COLORS.inkMuted};font-family:${FONT};font-size:13px;line-height:1.4;font-weight:bold;`,
  cell: `padding:12px 10px;border-top:1px solid ${EMAIL_COLORS.border};color:${EMAIL_COLORS.ink};font-family:${FONT};font-size:15px;line-height:1.4;overflow-wrap:break-word;`,
} as const

/**
 * Couleurs du bandeau et du bouton. En marque blanche, les deux prennent la
 * couleur de l'organisation, avec l'encre qui y reste lisible.
 */
export function emailBrandColors(branding?: BrandingEmailParams | null): EmailBrandColors {
  const primary = branding?.primaryColor
  if (primary) {
    const ink = readableInkOn(primary)
    return { header: primary, headerInk: ink, rule: primary, button: primary, buttonInk: ink }
  }
  return {
    header: EMAIL_COLORS.navy,
    headerInk: '#ffffff',
    rule: EMAIL_COLORS.coral,
    button: EMAIL_COLORS.coralStrong,
    buttonInk: '#ffffff',
  }
}

/** Signature du pied : une langue si l'e-mail en a une, les deux sinon. */
function tagline(lang?: string): string {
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
  brand: emailBrandColors,
  /** Logo de l'en-tête, en PNG : Gmail et Outlook n'affichent pas le SVG. */
  logoUrl: `${env.get('APP_URL')}/email-logo.png`,
  tagline,
}
