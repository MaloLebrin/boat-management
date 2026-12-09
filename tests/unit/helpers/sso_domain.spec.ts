import { test } from '@japa/runner'
import {
  SSO_DOMAIN_PATTERN,
  emailDomain,
  isGoogleEmailAuthoritative,
  isMicrosoftConsumerEmailDomain,
  isPublicEmailDomain,
  normalizeSsoDomain,
} from '#shared/constants/sso'

test.group('Domaines SSO (#874)', () => {
  test('normalise la saisie', ({ assert }) => {
    assert.equal(normalizeSsoDomain('  @Port-Exemple.FR. '), 'port-exemple.fr')
  })

  test('extrait le domaine d’une adresse', ({ assert }) => {
    assert.equal(emailDomain('Marin@Port.Example'), 'port.example')
    assert.isNull(emailDomain('sans-arobase'))
    assert.isNull(emailDomain('fin@'))
  })

  test('reconnaît les messageries grand public', ({ assert }) => {
    assert.isTrue(isPublicEmailDomain('gmail.com'))
    assert.isTrue(isPublicEmailDomain('@Outlook.com'))
    assert.isFalse(isPublicEmailDomain('port-exemple.fr'))
  })

  test('le motif accepte un domaine valide et refuse le reste', ({ assert }) => {
    assert.match('port-exemple.fr', SSO_DOMAIN_PATTERN)
    assert.match('mail.groupe.example.com', SSO_DOMAIN_PATTERN)
    assert.notMatch('localhost', SSO_DOMAIN_PATTERN)
    assert.notMatch('-bad.fr', SSO_DOMAIN_PATTERN)
    assert.notMatch('a b.fr', SSO_DOMAIN_PATTERN)
  })
  test('Google ne fait autorité que sur gmail.com ou un compte Workspace (hd)', ({ assert }) => {
    assert.isTrue(isGoogleEmailAuthoritative('marin@gmail.com', null))
    assert.isTrue(isGoogleEmailAuthoritative('marin@port-exemple.fr', 'Port-Exemple.fr'))
    // Domaine secondaire du Workspace : `hd` porte le domaine principal.
    assert.isTrue(isGoogleEmailAuthoritative('marin@port-exemple.fr', 'groupe-exemple.com'))
    assert.isFalse(isGoogleEmailAuthoritative('marin@port-exemple.fr', null))
    assert.isFalse(isGoogleEmailAuthoritative('marin@port-exemple.fr', '  '))
  })

  test('Microsoft personnel : autorité limitée à ses domaines de messagerie', ({ assert }) => {
    assert.isTrue(isMicrosoftConsumerEmailDomain('marin@outlook.fr'))
    assert.isTrue(isMicrosoftConsumerEmailDomain('marin@Hotmail.com'))
    assert.isFalse(isMicrosoftConsumerEmailDomain('marin@port-exemple.fr'))
  })

  test('la liste couvre les grandes messageries européennes', ({ assert }) => {
    for (const domain of ['yahoo.co.uk', 'hotmail.co.uk', 'web.de', 'gmx.net', 'zoho.com']) {
      assert.isTrue(isPublicEmailDomain(domain), domain)
    }
  })
})
