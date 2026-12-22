import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import ContactFormSection from '../../inertia/components/marketing/contact/ContactFormSection.vue'
import ContactChannelsSection from '../../inertia/components/marketing/contact/ContactChannelsSection.vue'

const mockFormPost = vi.hoisted(() => vi.fn())
const mockForm = vi.hoisted(() => ({
  subject: 'demo',
  firstName: '',
  lastName: '',
  email: '',
  organization: '',
  fleetSize: '5-20',
  message: '',
  consent: true,
  locale: 'fr',
  errors: {} as Record<string, string>,
  processing: false,
  post: mockFormPost,
  reset: vi.fn(),
  setError: vi.fn((errors: Record<string, string>) => {
    mockForm.errors = errors
  }),
  clearErrors: vi.fn(),
}))

const pageErrors = vi.hoisted(() => ({}) as Record<string, string>)

vi.mock('@inertiajs/vue3', () => ({
  useForm: (initial: object) => Object.assign(mockForm, initial),
  usePage: () => ({ props: { appT: {}, locale: 'fr', errors: pageErrors } }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    name: 'MockInertiaLink',
    props: { href: { type: String, required: false } },
    template: '<a data-link :href="href"><slot /></a>',
  },
}))

vi.mock('~/components/base/BaseButton.vue', () => ({
  default: {
    template:
      '<button :type="type" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
    props: ['type', 'variant', 'size', 'disabled', 'href', 'route'],
  },
}))

const formProps = {
  anchorId: 'contact-form',
  action: '/contact',
  eyebrow: 'FORMULAIRE',
  title: 'Écris-nous.',
  subjectLabel: 'Sujet',
  subjects: [
    { value: 'demo', label: 'Demo' },
    { value: 'pricing', label: 'Tarifs' },
  ],
  fleetSizes: ['1-4', '5-20', '20+'],
  firstNameLabel: 'Prénom *',
  firstNamePlaceholder: 'Marc',
  lastNameLabel: 'Nom *',
  lastNamePlaceholder: 'Lefèvre',
  emailLabel: 'Email pro *',
  emailPlaceholder: 'marc@marina-bleue.fr',
  orgLabel: 'Organisation',
  orgPlaceholder: 'Marina Bleue',
  fleetSizeLabel: 'Taille de flotte',
  messageLabel: 'Message',
  messagePlaceholder: 'Quelques mots…',
  privacyText: "J'accepte…",
  privacyLinkLabel: 'Politique de confidentialité',
  submitLabel: 'Envoyer',
  sendingLabel: 'Envoi…',
  successTitle: 'Message envoyé.',
  successBody: 'On te répond sous 4 heures.',
  successNewLabel: 'Écrire un autre message',
  errorGeneric: "L'envoi a échoué.",
  responseTime: 'Réponse garantie sous 4 heures.',
  otherMeansTitle: 'AUTRES MOYENS',
  sidebarContacts: [
    { icon: '✉', label: 'hello@fleetai.fr', sub: 'général', href: 'mailto:hello@fleetai.fr' },
  ],
  ctaTitle: 'Teste FleetAi',
  ctaSubtitle: 'Plan Starter gratuit à vie',
  ctaButton: 'Créer mon organisation',
  sent: false,
  previousInput: null,
}

describe('ContactFormSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockForm.errors = {}
    mockForm.processing = false
  })

  test('submits to the contact route instead of being a dead anchor', async () => {
    const wrapper = mount(ContactFormSection, { props: formProps })

    await wrapper.find('form').trigger('submit')

    expect(mockFormPost).toHaveBeenCalledWith(
      '/contact',
      expect.objectContaining({ preserveScroll: true })
    )
  })

  test('renders a real submit button, not a link', () => {
    const wrapper = mount(ContactFormSection, { props: formProps })
    const submit = wrapper.findAll('button').find((b) => b.text() === 'Envoyer')

    expect(submit).toBeDefined()
    expect(submit!.attributes('type')).toBe('submit')
  })

  test('shows field errors and the generic error line', () => {
    mockForm.errors = { email: 'Email invalide' }
    const wrapper = mount(ContactFormSection, { props: formProps })

    expect(wrapper.text()).toContain('Email invalide')
    expect(wrapper.text()).toContain("L'envoi a échoué.")
  })

  test('renders the confirmation panel when the server flagged the message as sent', () => {
    const wrapper = mount(ContactFormSection, { props: { ...formProps, sent: true } })

    expect(wrapper.text()).toContain('Message envoyé.')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  test('the browser can send the form by itself before hydration (#1246)', () => {
    const wrapper = mount(ContactFormSection, { props: formProps })
    const form = wrapper.find('form')

    expect(form.attributes('method')).toBe('post')
    expect(form.attributes('action')).toBe('/contact#contact-form')
    expect(wrapper.find<HTMLInputElement>('input[name="locale"]').element.value).toBe('fr')
    expect(wrapper.find<HTMLInputElement>('input[name="fleetSize"]:checked').element.value).toBe(
      '5-20'
    )
    // Masquée par `.reveal`, la section resterait invisible sans JavaScript.
    expect(wrapper.find('section').classes()).not.toContain('reveal')
  })

  test('restores the input and errors of a refused native submission (#1246)', () => {
    pageErrors.message = 'Message trop court'
    const wrapper = mount(ContactFormSection, {
      props: {
        ...formProps,
        previousInput: {
          subject: 'pricing' as const,
          firstName: 'Marc',
          lastName: '',
          email: 'marc@marina-bleue.fr',
          organization: '',
          fleetSize: '20+' as const,
          message: 'court',
          consent: false,
        },
      },
    })
    delete pageErrors.message

    expect(wrapper.text()).toContain('Message trop court')
    expect(wrapper.find<HTMLInputElement>('#contact-first-name').element.value).toBe('Marc')
    expect(wrapper.find<HTMLTextAreaElement>('#contact-message').element.value).toBe('court')
    expect(wrapper.find<HTMLInputElement>('input[name="subject"]:checked').element.value).toBe(
      'pricing'
    )
    expect(wrapper.find<HTMLInputElement>('input[name="consent"]').element.checked).toBe(false)
  })

  test('sidebar contacts are mailto links', () => {
    const wrapper = mount(ContactFormSection, { props: formProps })

    expect(wrapper.find('a[href="mailto:hello@fleetai.fr"]').exists()).toBe(true)
  })
})

describe('ContactChannelsSection', () => {
  const items = [
    {
      icon: '✦',
      title: 'Démo en accès libre',
      desc: 'Flotte de démo, sans inscription',
      cta: 'Lancer la démo',
      tone: 'navy',
      href: '/demo',
      kind: 'demo' as const,
    },
    {
      icon: '▶',
      title: 'Tester',
      desc: 'Plan Starter gratuit',
      cta: 'Créer mon compte',
      tone: 'coral',
      href: '/signup',
      kind: 'internal' as const,
    },
    {
      icon: '👤',
      title: 'Support',
      desc: 'sous 4h',
      cta: 'support@fleetai.fr',
      href: 'mailto:support@fleetai.fr',
      kind: 'external' as const,
    },
  ]

  test('every CTA card is actionable, not a decorative paragraph', () => {
    const wrapper = mount(ContactChannelsSection, { props: { items } })

    expect(wrapper.find('button[type="button"]').exists()).toBe(true)
    expect(wrapper.find('a[href="mailto:support@fleetai.fr"]').exists()).toBe(true)
    expect(wrapper.find('[data-link][href="/signup"]').exists()).toBe(true)
  })

  test('the demo card launches the self-guided demo session via POST', async () => {
    const wrapper = mount(ContactChannelsSection, { props: { items } })

    const demoCard = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Lancer la démo'))
    expect(demoCard).toBeDefined()
    await demoCard!.trigger('click')

    expect(mockFormPost).toHaveBeenCalledWith('/demo')
  })
})
