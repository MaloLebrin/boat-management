/**
 * Messageries grand public (#874) : aucune organisation ne peut s'approprier
 * leur domaine pour l'inscription SSO — sinon déclarer `gmail.com` ferait
 * entrer n'importe quel compte Google dans l'organisation.
 */
export const SSO_PUBLIC_EMAIL_DOMAINS: readonly string[] = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'outlook.fr',
  'hotmail.com',
  'hotmail.fr',
  'live.com',
  'live.fr',
  'msn.com',
  'yahoo.com',
  'yahoo.fr',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'gmx.fr',
  'laposte.net',
  'orange.fr',
  'wanadoo.fr',
  'free.fr',
  'sfr.fr',
  'neuf.fr',
  'bbox.fr',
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
