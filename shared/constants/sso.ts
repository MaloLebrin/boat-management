/**
 * Messageries grand public (#874) : aucune organisation ne peut s'approprier
 * leur domaine pour l'inscription SSO — sinon déclarer `gmail.com` ferait
 * entrer n'importe quel compte Google dans l'organisation.
 *
 * Liste de repli, jamais exhaustive : la vraie garde est la vérification DNS
 * du domaine (TXT), prévue dans une étape ultérieure de #874.
 */
export const SSO_PUBLIC_EMAIL_DOMAINS: readonly string[] = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'outlook.fr',
  'outlook.de',
  'outlook.es',
  'outlook.it',
  'outlook.be',
  'outlook.co.uk',
  'hotmail.com',
  'hotmail.fr',
  'hotmail.co.uk',
  'hotmail.de',
  'hotmail.es',
  'hotmail.it',
  'hotmail.be',
  'live.com',
  'live.fr',
  'live.co.uk',
  'live.de',
  'live.be',
  'msn.com',
  'passport.com',
  'yahoo.com',
  'yahoo.fr',
  'yahoo.co.uk',
  'yahoo.de',
  'yahoo.es',
  'yahoo.it',
  'yahoo.be',
  'ymail.com',
  'rocketmail.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'aol.fr',
  'aim.com',
  'proton.me',
  'protonmail.com',
  'protonmail.ch',
  'pm.me',
  'gmx.com',
  'gmx.fr',
  'gmx.de',
  'gmx.net',
  'gmx.at',
  'gmx.ch',
  'web.de',
  't-online.de',
  'freenet.de',
  'mail.com',
  'email.com',
  'mail.ru',
  'yandex.com',
  'yandex.ru',
  'zoho.com',
  'zohomail.com',
  'tutanota.com',
  'tutanota.de',
  'tuta.io',
  'fastmail.com',
  'hey.com',
  'laposte.net',
  'orange.fr',
  'wanadoo.fr',
  'free.fr',
  'sfr.fr',
  'neuf.fr',
  'bbox.fr',
  'numericable.fr',
  'club-internet.fr',
  'aliceadsl.fr',
  'libero.it',
  'virgilio.it',
  'skynet.be',
  'telenet.be',
  'bluewin.ch',
  'qq.com',
  '163.com',
  '126.com',
]

/** Domaine e-mail, sans `@` : au moins un point, labels DNS valides. */
export const SSO_DOMAIN_PATTERN =
  /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

/** Normalise une saisie de domaine : minuscules, sans espace ni `@` de tête. */
export function normalizeSsoDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/\.$/, '')
}

/** Domaine d'une adresse e-mail, normalisé ; `null` si l'adresse n'en a pas. */
export function emailDomain(email: string): string | null {
  const at = email.lastIndexOf('@')
  if (at < 1 || at === email.length - 1) return null
  return normalizeSsoDomain(email.slice(at + 1))
}

export function isPublicEmailDomain(domain: string): boolean {
  return SSO_PUBLIC_EMAIL_DOMAINS.includes(normalizeSsoDomain(domain))
}

/** Domaines dont Google est le fournisseur de messagerie (comptes grand public). */
export const GOOGLE_CONSUMER_EMAIL_DOMAINS: readonly string[] = ['gmail.com', 'googlemail.com']

/**
 * Google ne fait autorité sur une adresse que pour ses propres domaines ou
 * pour un compte Google Workspace (`hd` présent) — recommandation Google
 * « Sign in with Google » (#874). Un compte Workspace ne peut porter qu'une
 * adresse d'un domaine vérifié par l'organisation, alias secondaires compris :
 * `hd` (domaine principal) n'a donc pas à égaler le domaine de l'adresse.
 */
export function isGoogleEmailAuthoritative(email: string, hostedDomain: string | null): boolean {
  const domain = emailDomain(email)
  if (domain === null) return false
  if (GOOGLE_CONSUMER_EMAIL_DOMAINS.includes(domain)) return true
  return hostedDomain !== null && hostedDomain.trim().length > 0
}

/** Domaines de messagerie de Microsoft (comptes personnels). */
export const MICROSOFT_CONSUMER_EMAIL_DOMAINS: readonly string[] = [
  'outlook.com',
  'outlook.fr',
  'outlook.de',
  'outlook.es',
  'outlook.it',
  'outlook.be',
  'outlook.co.uk',
  'hotmail.com',
  'hotmail.fr',
  'hotmail.co.uk',
  'hotmail.de',
  'hotmail.es',
  'hotmail.it',
  'hotmail.be',
  'live.com',
  'live.fr',
  'live.co.uk',
  'live.de',
  'live.be',
  'msn.com',
  'passport.com',
]

/** Microsoft fait autorité sur l'adresse d'un compte personnel seulement sur ses domaines. */
export function isMicrosoftConsumerEmailDomain(email: string): boolean {
  const domain = emailDomain(email)
  return domain !== null && MICROSOFT_CONSUMER_EMAIL_DOMAINS.includes(domain)
}
