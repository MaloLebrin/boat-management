import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import PasswordResetToken from '#models/password_reset_token'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import db from '@adonisjs/lucid/services/db'

/**
 * Casse des adresses de compte (#1114) : `users.email` est stocké en
 * minuscules, et chaque saisie l'est avant d'être comparée. Avant, la
 * connexion comparait à l'identique : `Marie@Example.com` ne se connectait
 * pas sur le compte `marie@example.com`.
 */

const STORED = 'marie@example.com'
const TYPED = '  Marie@Example.COM '

function signupForm(email: string) {
  return {
    firstName: 'Marie',
    lastName: 'Curie',
    email,
    password: 'Password123!',
    organizationName: 'Marina Bleue',
    acceptTerms: 'on',
  }
}

test.group('Email case — login, reset, signup (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('logs in whatever the case typed', async ({ client }) => {
    await UserFactory.merge({ email: STORED }).create()

    const response = await client
      .post('/login')
      .form({ email: TYPED, password: 'Password123!' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/dashboard')
  })

  test('issues a reset token whatever the case typed', async ({ client, assert }) => {
    await UserFactory.merge({ email: STORED }).create()

    await client.post('/forgot-password').form({ email: TYPED }).redirects(0)

    assert.lengthOf(await PasswordResetToken.query().where('email', STORED), 1)
  })

  test('signup stores the address in lower case', async ({ client, assert }) => {
    await client.post('/signup').form(signupForm(TYPED))

    const user = await User.findByOrFail('email', STORED)
    assert.equal(user.email, STORED)
  })

  test('signup refuses an address taken under another case, without a 500', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: STORED }).create()

    const response = await client.post('/signup').form(signupForm(TYPED)).redirects(0)

    response.assertStatus(302)
    assert.notInclude(response.header('location') ?? '', '/dashboard')
    assert.lengthOf(await User.query().where('email', STORED), 1)
  })
})

test.group('Email case — database constraint (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('the model stores the canonical form', async ({ assert }) => {
    const user = await UserFactory.merge({ email: ' Nina@Example.com' }).create()

    assert.equal(user.email, 'nina@example.com')
  })

  test('no write, even outside the model, can store an upper-case address', async ({ assert }) => {
    const user = await UserFactory.create()

    await assert.rejects(
      () => db.from('users').where('id', user.id).update({ email: 'Nina@Example.com' }),
      /users_email_lowercase/
    )
  })
})
