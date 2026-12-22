import { CONTACT_FLEET_SIZES, CONTACT_SUBJECTS } from '#shared/types/contact'
import type { ContactFormInput, ContactFormRefusal } from '#shared/types/contact'

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * Saisie d'un envoi natif refusé (#1246). Elle n'a pas passé la validation :
 * tout ce qui n'a pas la forme attendue est écarté.
 */
export function toContactFormInput(body: Record<string, unknown>): ContactFormInput {
  return {
    subject: CONTACT_SUBJECTS.find((subject) => subject === body.subject) ?? null,
    firstName: text(body.firstName),
    lastName: text(body.lastName),
    email: text(body.email),
    organization: text(body.organization),
    fleetSize: CONTACT_FLEET_SIZES.find((size) => size === body.fleetSize) ?? null,
    message: text(body.message),
    // Une case cochée vaut « on » dans un envoi natif ; décochée, elle est absente.
    consent: body.consent === 'on',
  }
}

export function toContactFormRefusal(
  body: Record<string, unknown>,
  messages: { field: string; message: string }[]
): ContactFormRefusal {
  const errors: Record<string, string> = {}
  for (const { field, message } of messages) errors[field] ??= message
  return { input: toContactFormInput(body), errors }
}
