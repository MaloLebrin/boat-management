/**
 * Lecture de l'ID token Microsoft Entra ID (#874).
 *
 * Le jeton arrive **directement** de l'endpoint `/token`, sur TLS, en échange
 * du code : OpenID Connect Core § 3.1.3.7 (point 6) autorise alors à se fier à
 * TLS pour l'émetteur plutôt qu'à vérifier la signature. On contrôle quand même
 * l'audience, l'expiration et la forme de l'émetteur.
 *
 * Point de sécurité (« nOAuth ») : chez Microsoft, la revendication `email` est
 * **modifiable par l'administrateur du locataire** et n'est pas vérifiée. On ne
 * la tient pour vérifiée que si :
 * - `xms_edov` est vrai (« email domain owner verified », revendication
 *   facultative à activer sur l'application), ou
 * - le compte est un compte Microsoft personnel (locataire `consumers`) **et**
 *   l'adresse est sur un domaine de messagerie Microsoft (outlook, hotmail,
 *   live, msn). Un compte personnel peut être créé avec n'importe quelle
 *   adresse tierce, vérifiée une seule fois à la création : un ancien salarié
 *   garderait sinon l'accès par son ancienne adresse professionnelle.
 */

import { InvalidMicrosoftIdTokenError } from '#exceptions/sso_errors'
import { isMicrosoftConsumerEmailDomain } from '#shared/constants/sso'

/** Locataire des comptes Microsoft personnels (MSA). */
export const MICROSOFT_CONSUMERS_TENANT_ID = '9188040d-6c67-4c5b-b112-36a304b66dad'

export interface MicrosoftIdTokenProfile {
  /** `tid:oid` — identifiant stable recommandé par Microsoft. */
  subject: string
  email: string | null
  emailVerified: boolean
  name: string | null
}

function decodePayload(idToken: string): Record<string, unknown> {
  const parts = idToken.split('.')
  if (parts.length !== 3) throw new InvalidMicrosoftIdTokenError('malformed')
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8')
    const payload: unknown = JSON.parse(json)
    if (payload === null || typeof payload !== 'object') {
      throw new InvalidMicrosoftIdTokenError('payload')
    }
    return payload as Record<string, unknown>
  } catch (error) {
    if (error instanceof InvalidMicrosoftIdTokenError) throw error
    throw new InvalidMicrosoftIdTokenError('payload')
  }
}

function stringClaim(claims: Record<string, unknown>, key: string): string | null {
  const value = claims[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function parseMicrosoftIdToken(
  idToken: string,
  options: { clientId: string; nowSeconds?: number }
): MicrosoftIdTokenProfile {
  const claims = decodePayload(idToken)
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)

  if (claims.aud !== options.clientId) throw new InvalidMicrosoftIdTokenError('audience')
  if (typeof claims.exp !== 'number' || claims.exp <= now) {
    throw new InvalidMicrosoftIdTokenError('expired')
  }

  const tid = stringClaim(claims, 'tid')
  const oid = stringClaim(claims, 'oid')
  if (!tid || !oid) throw new InvalidMicrosoftIdTokenError('subject')
  if (claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) {
    throw new InvalidMicrosoftIdTokenError('issuer')
  }

  const email = stringClaim(claims, 'email')?.toLowerCase() ?? null
  const domainOwnerVerified = claims.xms_edov === true || claims.xms_edov === '1'
  const personalAccount =
    tid === MICROSOFT_CONSUMERS_TENANT_ID && email !== null && isMicrosoftConsumerEmailDomain(email)

  return {
    subject: `${tid}:${oid}`,
    email,
    emailVerified: email !== null && (domainOwnerVerified || personalAccount),
    name: stringClaim(claims, 'name'),
  }
}
