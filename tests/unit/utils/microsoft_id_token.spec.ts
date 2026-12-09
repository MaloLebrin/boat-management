import { test } from '@japa/runner'
import { InvalidMicrosoftIdTokenError } from '#exceptions/sso_errors'
import { MICROSOFT_CONSUMERS_TENANT_ID, parseMicrosoftIdToken } from '#utils/microsoft_id_token'

/**
 * Lecture de l'ID token Microsoft (#874) : audience, expiration, émetteur, et
 * surtout la règle « nOAuth » — `email` n'est tenu pour vérifié qu'avec
 * `xms_edov` ou pour un compte personnel.
 */

const CLIENT_ID = 'client-123'
const TENANT = '11111111-2222-3333-4444-555555555555'
const NOW = 1_800_000_000

function token(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'RS256' })}.${encode(payload)}.signature`
}

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    aud: CLIENT_ID,
    exp: NOW + 600,
    iss: `https://login.microsoftonline.com/${TENANT}/v2.0`,
    tid: TENANT,
    oid: 'object-id',
    email: 'Marin@Port.Example',
    name: 'Marin Dupont',
    xms_edov: true,
    ...overrides,
  }
}

const parse = (overrides: Record<string, unknown> = {}) =>
  parseMicrosoftIdToken(token(claims(overrides)), { clientId: CLIENT_ID, nowSeconds: NOW })

test.group('parseMicrosoftIdToken (#874)', () => {
  test('rend tid:oid, l’adresse en minuscules et vérifiée avec xms_edov', ({ assert }) => {
    assert.deepEqual(parse(), {
      subject: `${TENANT}:object-id`,
      email: 'marin@port.example',
      emailVerified: true,
      name: 'Marin Dupont',
    })
  })

  test('sans xms_edov, l’e-mail d’un compte professionnel n’est pas vérifié', ({ assert }) => {
    assert.isFalse(parse({ xms_edov: undefined }).emailVerified)
    assert.isFalse(parse({ xms_edov: false }).emailVerified)
  })

  test('un compte Microsoft personnel est vérifié sur un domaine Microsoft', ({ assert }) => {
    const profile = parse({
      xms_edov: undefined,
      email: 'marin@outlook.fr',
      tid: MICROSOFT_CONSUMERS_TENANT_ID,
      iss: `https://login.microsoftonline.com/${MICROSOFT_CONSUMERS_TENANT_ID}/v2.0`,
    })
    assert.isTrue(profile.emailVerified)
  })

  test('un compte Microsoft personnel sur une adresse tierce n’est pas vérifié', ({ assert }) => {
    // Ancien salarié : compte personnel créé avec son adresse professionnelle.
    const profile = parse({
      xms_edov: undefined,
      email: 'marin@port-exemple.fr',
      tid: MICROSOFT_CONSUMERS_TENANT_ID,
      iss: `https://login.microsoftonline.com/${MICROSOFT_CONSUMERS_TENANT_ID}/v2.0`,
    })
    assert.isFalse(profile.emailVerified)
  })

  test('sans e-mail, rien n’est vérifié', ({ assert }) => {
    const profile = parse({ email: undefined })
    assert.isNull(profile.email)
    assert.isFalse(profile.emailVerified)
  })

  test('refuse une autre audience, un jeton expiré ou un émetteur étranger', ({ assert }) => {
    assert.throws(() => parse({ aud: 'other-app' }), InvalidMicrosoftIdTokenError)
    assert.throws(() => parse({ exp: NOW - 1 }), InvalidMicrosoftIdTokenError)
    assert.throws(
      () => parse({ iss: 'https://login.microsoftonline.com/other/v2.0' }),
      InvalidMicrosoftIdTokenError
    )
    assert.throws(() => parse({ oid: undefined }), InvalidMicrosoftIdTokenError)
  })

  test('refuse un jeton mal formé', ({ assert }) => {
    assert.throws(
      () => parseMicrosoftIdToken('not-a-jwt', { clientId: CLIENT_ID }),
      InvalidMicrosoftIdTokenError
    )
    assert.throws(
      () => parseMicrosoftIdToken('a.!!!.c', { clientId: CLIENT_ID }),
      InvalidMicrosoftIdTokenError
    )
  })
})
