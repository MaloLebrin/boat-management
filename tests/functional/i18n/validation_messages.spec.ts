import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { assertFieldErrors, inertiaErrors } from '#tests/support/validation'

/**
 * Les erreurs de `request.validateUsing()` viennent de
 * `resources/lang/<locale>/validator.json` (#1219).
 *
 * Le fournisseur de messages global était créé sans préfixe : `@adonisjs/i18n`
 * cherchait alors sous `validator.shared.*`, absent du fichier, et VineJS
 * retombait sur son anglais par défaut, même pour un visiteur en français.
 */
function signupForm(overrides: Record<string, string> = {}) {
  return {
    firstName: 'Marie',
    lastName: 'Curie',
    email: 'marie@example.com',
    password: 'Password123!',
    organizationName: 'Marina Bleue',
    acceptTerms: 'on',
    ...overrides,
  }
}

test.group('Messages de validation traduits (#1219)', (group) => {
  group.each.setup(() => truncateDb())

  test('en français, un e-mail mal formé renvoie le message de validator.json', async ({
    client,
    assert,
  }) => {
    const response = await client
      .post('/signup')
      .header('Accept-Language', 'fr')
      .form(signupForm({ email: 'pas-un-email' }))
      .redirects(0)

    assertFieldErrors(assert, response, ['email'])
    assert.equal(
      inertiaErrors(response).email[0],
      'Le champ email doit être une adresse email valide.'
    )
  })

  test('en anglais, le même champ renvoie le message anglais de validator.json', async ({
    client,
    assert,
  }) => {
    const response = await client
      .post('/signup')
      .header('Accept-Language', 'en')
      .form(signupForm({ email: 'not-an-email' }))
      .redirects(0)

    assertFieldErrors(assert, response, ['email'])
    assert.equal(inertiaErrors(response).email[0], 'The email must be a valid email address.')
  })

  test('un message propre à un champ prime sur celui de la règle', async ({ client, assert }) => {
    const response = await client
      .post('/signup')
      .header('Accept-Language', 'fr')
      .form(signupForm({ acceptTerms: '' }))
      .redirects(0)

    assertFieldErrors(assert, response, ['acceptTerms'])
    assert.equal(
      inertiaErrors(response).acceptTerms[0],
      'Vous devez accepter les CGU et la politique de confidentialité pour créer un compte.'
    )
  })

  test('une case envoyée mais refusée (`accepted`) a le même message propre au champ', async ({
    client,
    assert,
  }) => {
    const response = await client
      .post('/signup')
      .header('Accept-Language', 'fr')
      .form(signupForm({ acceptTerms: 'off' }))
      .redirects(0)

    assertFieldErrors(assert, response, ['acceptTerms'])
    assert.equal(
      inertiaErrors(response).acceptTerms[0],
      'Vous devez accepter les CGU et la politique de confidentialité pour créer un compte.'
    )
  })

  test('la règle `unique` de Lucid (`database.unique`) est traduite', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: 'marie@example.com' }).create()

    const response = await client
      .post('/signup')
      .header('Accept-Language', 'fr')
      .form(signupForm())
      .redirects(0)

    assertFieldErrors(assert, response, ['email'])
    assert.equal(inertiaErrors(response).email[0], 'La valeur du champ email est déjà utilisée.')
  })

  test('les longueurs interpolent la borne (minLength)', async ({ client, assert }) => {
    const response = await client
      .post('/signup')
      .header('Accept-Language', 'fr')
      .form(signupForm({ organizationName: 'M' }))
      .redirects(0)

    assertFieldErrors(assert, response, ['organizationName'])
    assert.equal(
      inertiaErrors(response).organizationName[0],
      "Le champ nom de l'organisation doit contenir au moins 2 caractères."
    )
  })

  test('sans contournement local, l’invitation boat_owner sans bateau reste traduite en fr', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    admin.locale = 'fr'
    await admin.save()

    const response = await client
      .post('/organization/invitations')
      .loginAs(admin)
      .form({ email: 'owner@example.com', role: 'boat_owner' })
      .redirects(0)

    assertFieldErrors(assert, response, ['boatIds'])
    assert.equal(
      inertiaErrors(response).boatIds[0],
      'Sélectionnez au moins un bateau pour un propriétaire.'
    )
  })
})
