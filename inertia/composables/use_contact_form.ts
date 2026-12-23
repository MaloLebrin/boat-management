import { useForm } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'
import { draftText, readTypedDraft } from '~/utils/typed_draft'
import type {
  ContactFormInput,
  ContactFormRefusal,
  ContactSubject,
  ContactSubjectOption,
} from '#shared/types/contact'

interface ContactFormOptions {
  /** `id` de la section qui contient le formulaire. */
  anchorId: string
  action: string
  subjects: ContactSubjectOption[]
  fleetSizes: string[]
  /** Le serveur vient d'enregistrer un message (flash). */
  sent: boolean
  /** Envoi natif refusé (#1246), `null` sinon. */
  refusal: ContactFormRefusal | null
}

type ContactDraft = Omit<ContactFormInput, 'subject' | 'fleetSize'> & {
  subject: string | null
  fleetSize: string | null
}

/** Saisie faite dans le HTML du serveur, avant l'hydratation (#1246). */
function readContactDraft(anchorId: string): ContactDraft | null {
  const data = readTypedDraft(`#${anchorId} form`)
  if (!data) return null
  return {
    subject: draftText(data, 'subject') || null,
    firstName: draftText(data, 'firstName'),
    lastName: draftText(data, 'lastName'),
    email: draftText(data, 'email'),
    organization: draftText(data, 'organization'),
    fleetSize: draftText(data, 'fleetSize') || null,
    message: draftText(data, 'message'),
    consent: data.has('consent'),
  }
}

/** État du formulaire de contact public. */
export function useContactForm(options: ContactFormOptions) {
  const shared = useSharedProps()
  const draft = readContactDraft(options.anchorId) ?? options.refusal?.input
  const isSent = ref(options.sent)

  const form = useForm({
    subject: (draft?.subject ?? options.subjects[0]?.value ?? 'demo') as ContactSubject,
    firstName: draft?.firstName ?? '',
    lastName: draft?.lastName ?? '',
    email: draft?.email ?? '',
    organization: draft?.organization ?? '',
    fleetSize: draft?.fleetSize ?? options.fleetSizes[1] ?? options.fleetSizes[0] ?? '',
    message: draft?.message ?? '',
    consent: draft?.consent ?? true,
    locale: shared.value.locale ?? 'en',
  })
  if (options.refusal) form.setError(options.refusal.errors)

  const hasErrors = computed(() => Object.keys(form.errors).length > 0)

  function submit() {
    form.post(options.action, {
      preserveScroll: true,
      onSuccess: () => {
        isSent.value = true
        // Vide les champs même s'ils ont été préremplis : `reset()` les
        // rendrait à la saisie refusée.
        form.firstName = ''
        form.lastName = ''
        form.email = ''
        form.organization = ''
        form.message = ''
      },
    })
  }

  function writeAnother() {
    isSent.value = false
    form.clearErrors()
  }

  return { form, hasErrors, isSent, submit, writeAnother }
}
