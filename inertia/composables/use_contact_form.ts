import { useForm } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'
import type { ContactFormInput, ContactSubject, ContactSubjectOption } from '#shared/types/contact'

interface ContactFormOptions {
  action: string
  subjects: ContactSubjectOption[]
  fleetSizes: string[]
  /** Le serveur vient d'enregistrer un message (flash). */
  sent: boolean
  /** Saisie d'un envoi natif refusé (#1246), `null` sinon. */
  previousInput: ContactFormInput | null
}

/**
 * État du formulaire de contact public. Après un envoi natif refusé, la page
 * est rendue à neuf : la saisie et les erreurs sont reprises des props.
 */
export function useContactForm(options: ContactFormOptions) {
  const shared = useSharedProps()
  const previous = options.previousInput
  const isSent = ref(options.sent)

  const form = useForm({
    subject: (previous?.subject ?? options.subjects[0]?.value ?? 'demo') as ContactSubject,
    firstName: previous?.firstName ?? '',
    lastName: previous?.lastName ?? '',
    email: previous?.email ?? '',
    organization: previous?.organization ?? '',
    fleetSize: previous?.fleetSize ?? options.fleetSizes[1] ?? options.fleetSizes[0] ?? '',
    message: previous?.message ?? '',
    consent: previous?.consent ?? true,
    locale: shared.value.locale ?? 'en',
  })
  if (previous) form.setError(shared.value.errors ?? {})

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
