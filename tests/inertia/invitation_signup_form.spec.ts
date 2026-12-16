import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import InvitationSignupForm from '../../inertia/components/invitations/InvitationSignupForm.vue'

/**
 * Formulaire d'inscription depuis une invitation (#1112). L'email est celui de
 * l'invitation : affiché, jamais envoyé ; les champs envoyés reflètent
 * `registerFromInvitationValidator`.
 */
vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { appT: {}, locale: 'fr' } }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    name: 'MockInertiaLink',
    props: { href: { type: String, required: false } },
    template: '<a :href="href"><slot /></a>',
  },
  Form: {
    name: 'MockInertiaForm',
    props: { action: { type: Object, required: true } },
    template:
      '<form :action="action.url" :method="action.method"><slot :processing="false" :errors="{}" /></form>',
  },
}))

function mountForm() {
  return mount(InvitationSignupForm, {
    props: { email: 'invited@example.com', token: 'plain-token' },
  })
}

/** Noms des champs que le navigateur enverrait. */
function submittedNames(wrapper: ReturnType<typeof mountForm>) {
  return wrapper
    .findAll('input[name]')
    .map((input) => input.attributes('name'))
    .sort()
}

describe('InvitationSignupForm (#1112)', () => {
  test("poste vers la route d'inscription depuis l'invitation", () => {
    const form = mountForm().find('form')

    expect(form.attributes('action')).toBe('/invitations/register')
    expect(form.attributes('method')).toBe('post')
  })

  test("affiche l'email de l'invitation en lecture seule, sans l'envoyer", () => {
    const wrapper = mountForm()
    const email = wrapper.find('#invitationEmail')

    expect((email.element as HTMLInputElement).value).toBe('invited@example.com')
    expect(email.attributes('readonly')).toBeDefined()
    expect(email.attributes('name')).toBeUndefined()
  })

  test('envoie exactement les champs du validator', () => {
    expect(submittedNames(mountForm())).toEqual(
      ['acceptTerms', 'firstName', 'lastName', 'password', 'token'].sort()
    )
  })

  test('transmet le jeton dans un champ caché', () => {
    const token = mountForm().find('input[name="token"]')

    expect(token.attributes('type')).toBe('hidden')
    expect((token.element as HTMLInputElement).value).toBe('plain-token')
  })
})
