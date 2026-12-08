import vine from '@vinejs/vine'

/**
 * Réglages SSO de l'organisation (#874). Le format du domaine est contrôlé ici ;
 * messagerie grand public, appartenance et unicité le sont par `SsoService`.
 */
export const organizationSsoSettingsValidator = vine.create({
  domain: vine
    .string()
    .trim()
    .toLowerCase()
    .maxLength(253)
    .regex(/^@?(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\.?$/)
    .optional(),
  autoSignup: vine.boolean().optional(),
})
