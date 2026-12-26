import i18nManager from '@adonisjs/i18n/services/main'
import type { I18n } from '@adonisjs/i18n'
import { SUPPORTED_EMAIL_LOCALES } from '#shared/constants/email'
import type { BilingualCopyOptions, BilingualEmailCopy } from '#shared/types/email'

/** Une valeur par langue, réunies par « / » — une seule fois si elles sont égales. */
export function joinLocales(translate: (i18n: I18n) => string): string {
  const values = SUPPORTED_EMAIL_LOCALES.map((locale) => translate(i18nManager.locale(locale)))
  return [...new Set(values)].join(' / ')
}

/**
 * Textes d'un e-mail bilingue, lus sous `emails.<key>` dans les deux langues :
 * `subject`, `title`, `body` (paragraphes séparés par une ligne vide), `cta`,
 * et au besoin `alert` (encart rouge) et `note` (précision sous le bouton).
 */
export function bilingualCopy(key: string, options: BilingualCopyOptions): BilingualEmailCopy {
  const copies = SUPPORTED_EMAIL_LOCALES.map((locale) => {
    const i18n = i18nManager.locale(locale)
    const values = options.values?.(i18n) ?? {}
    const optional = (part: string) =>
      i18n.hasMessage(`emails.${key}.${part}`) ? i18n.t(`emails.${key}.${part}`, values) : null
    return {
      lang: locale,
      subject: i18n.t(`emails.${key}.subject`, values),
      greeting: options.name ? i18n.t('emails.layout.greeting', { name: options.name }) : null,
      title: i18n.t(`emails.${key}.title`, values),
      paragraphs: i18n.t(`emails.${key}.body`, values).split('\n\n'),
      alert: optional('alert'),
      note: optional('note'),
      cta: i18n.t(`emails.${key}.cta`, values),
    }
  })

  const subjects = copies.map((copy) => copy.subject).join(' / ')
  const text = [
    ...copies.map((copy) =>
      [copy.greeting, copy.title, ...copy.paragraphs, copy.alert, copy.note]
        .filter(Boolean)
        .join('\n\n')
    ),
    options.textLines?.join('\n'),
    options.ctaUrl,
  ]
    .filter(Boolean)
    .join('\n\n')

  return {
    subject: options.signature ? `${subjects} — ${options.signature}` : subjects,
    text,
    view: {
      copies,
      preheader: copies[0].paragraphs[0],
      ctaUrl: options.ctaUrl,
      ctaLabel: [...new Set(copies.map((copy) => copy.cta))].join(' / '),
    },
  }
}
