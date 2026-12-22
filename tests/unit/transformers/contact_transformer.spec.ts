import { test } from '@japa/runner'
import { toContactFormInput, toContactFormRefusal } from '#transformers/contact_transformer'

test.group('toContactFormInput (#1246)', () => {
  test('rend la saisie d’un envoi natif', ({ assert }) => {
    assert.deepEqual(
      toContactFormInput({
        subject: 'pricing',
        firstName: 'Marc',
        lastName: null,
        email: 'pas-un-email',
        fleetSize: '20+',
        message: 'court',
        consent: 'on',
        _csrf: 'jeton',
      }),
      {
        subject: 'pricing',
        firstName: 'Marc',
        lastName: '',
        email: 'pas-un-email',
        organization: '',
        fleetSize: '20+',
        message: 'court',
        consent: true,
      }
    )
  })

  test('écarte ce qui n’a pas la forme attendue', ({ assert }) => {
    const input = toContactFormInput({
      subject: 'inconnu',
      fleetSize: ['1-4'],
      firstName: { a: 1 },
      message: ['x'],
    })
    assert.isNull(input.subject)
    assert.isNull(input.fleetSize)
    assert.equal(input.firstName, '')
    assert.equal(input.message, '')
    assert.isFalse(input.consent)
  })

  test('ne garde que la première erreur de chaque champ', ({ assert }) => {
    const { errors } = toContactFormRefusal({}, [
      { field: 'email', message: 'obligatoire' },
      { field: 'email', message: 'invalide' },
      { field: 'message', message: 'trop court' },
    ])
    assert.deepEqual(errors, { email: 'obligatoire', message: 'trop court' })
  })
})
