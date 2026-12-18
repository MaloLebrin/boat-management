import { test } from '@japa/runner'
import {
  availableContactMessageActions,
  contactMessageActionTarget,
  contactReplyMailto,
} from '#shared/helpers/contact_message'

/** Traitement d'un message de contact au back-office (#1136). */
test.group('contact_message helpers (#1136)', () => {
  test('chaque action mène à son statut', ({ assert }) => {
    assert.equal(contactMessageActionTarget('handle'), 'handled')
    assert.equal(contactMessageActionTarget('reopen'), 'new')
    assert.equal(contactMessageActionTarget('archive'), 'archived')
  })

  test('la fiche ne propose que les actions qui changent le statut', ({ assert }) => {
    assert.deepEqual(availableContactMessageActions('new'), ['handle', 'archive'])
    assert.deepEqual(availableContactMessageActions('handled'), ['reopen', 'archive'])
    assert.deepEqual(availableContactMessageActions('archived'), ['handle', 'reopen'])
  })

  test('mailto : adresse et objet encodés', ({ assert }) => {
    assert.equal(
      contactReplyMailto('ada@marina.test', 'Re : Démo & tarifs'),
      'mailto:ada@marina.test?subject=Re%20%3A%20D%C3%A9mo%20%26%20tarifs'
    )
    // Un `?` saisi dans l'adresse n'ajoute pas de paramètre au lien.
    assert.notInclude(contactReplyMailto('a?cc=x@y.test', 'Re'), '?cc=')
  })
})
