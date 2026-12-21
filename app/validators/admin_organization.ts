import vine from '@vinejs/vine'
import { ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS } from '#shared/constants/admin'
import { APP_LOCALES } from '#shared/helpers/locale_path'
import { FLEET_SIZES, ORGANIZATION_TYPES } from '#shared/types/organization'

/**
 * Gestion d'une organisation, fiche `/admin/organizations/:id` (#1140). Le
 * validateur ne contrôle que la forme ; les règles métier (membre de
 * l'organisation, plafond du plan, date dans la fenêtre admise) sont des
 * `DomainError` levées par `AdminOrganizationManagementService`.
 */

/** Transfert de propriété : le membre qui reçoit le rôle `admin`. */
export const adminOwnershipTransferValidator = vine.create(
  vine.object({
    userId: vine.number().positive().withoutDecimals(),
  })
)

/** Surcharge temporaire du quota IA : plafond mensuel et dernier jour (`YYYY-MM-DD`). */
export const adminAiQuotaOverrideValidator = vine.create(
  vine.object({
    tokensPerMonth: vine.number().withoutDecimals().min(1).max(ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS),
    expiresOn: vine
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/),
  })
)

// Adresse normalisée comme à l'inscription (#1114) : l'invitation et le
// compte créé depuis elle comparent la forme stockée, en minuscules.
const ownerEmail = () => vine.string().trim().toLowerCase().email().maxLength(254)

// Langue de l'e-mail d'invitation (#1172) : celle que lira le responsable.
const invitationLocale = () => vine.enum(APP_LOCALES)

/**
 * Création d'une organisation et invitation de son responsable (#1152) :
 * mêmes bornes que les champs d'organisation de `signupValidator`.
 */
export const adminOrganizationCreateValidator = vine.create(
  vine.object({
    organizationName: vine.string().trim().minLength(2).maxLength(255),
    organizationType: vine.enum(ORGANIZATION_TYPES).nullable().optional(),
    fleetSize: vine.enum(FLEET_SIZES).nullable().optional(),
    email: ownerEmail(),
    locale: invitationLocale(),
  })
)

/** (Ré)invitation du responsable d'une organisation sans membre (#1152). */
export const adminOwnerInvitationValidator = vine.create(
  vine.object({
    email: ownerEmail(),
    locale: invitationLocale(),
  })
)
