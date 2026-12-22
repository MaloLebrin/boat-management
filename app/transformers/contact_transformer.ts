import { CONTACT_FLEET_SIZES, CONTACT_SUBJECTS } from '#shared/types/contact'
import type { ContactFormInput } from '#shared/types/contact'

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * Saisie du formulaire de contact relue du flash après un refus (#1246). Ces
 * valeurs viennent du visiteur et n'ont pas passé la validation : tout ce qui
 * n'a pas la forme attendue est écarté.
 */
export function toContactFormInput(flashed: Record<string, unknown>): ContactFormInput {
  return {
    subject: CONTACT_SUBJECTS.find((subject) => subject === flashed.subject) ?? null,
    firstName: text(flashed.firstName),
    lastName: text(flashed.lastName),
    email: text(flashed.email),
    organization: text(flashed.organization),
    fleetSize: CONTACT_FLEET_SIZES.find((size) => size === flashed.fleetSize) ?? null,
    message: text(flashed.message),
    // Case cochée : « on » par un envoi natif, `true` par le client Inertia.
    consent: flashed.consent === 'on' || flashed.consent === true,
  }
}
