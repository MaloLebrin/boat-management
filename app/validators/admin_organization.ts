import vine from '@vinejs/vine'
import { ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS, ADMIN_OFFER_DURATIONS } from '#shared/constants/admin'
import { APP_LOCALES } from '#shared/helpers/locale_path'
import { FLEET_SIZES, ORGANIZATION_TYPES } from '#shared/types/organization'
import { PLAN_ADDONS, PLAN_MODULES } from '#shared/types/plan'
import { MAX_ADDON_QUANTITY } from '#validators/billing'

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

const paidPlan = () => vine.enum(['pro', 'enterprise'] as const)
const offerDuration = () => vine.enum(ADMIN_OFFER_DURATIONS)

/** Abonnement offert : plan et durée. */
export const adminSubscriptionOfferValidator = vine.create(
  vine.object({ planTier: paidPlan(), duration: offerDuration() })
)

/** Changement de plan d'un abonnement en cours. */
export const adminPlanChangeValidator = vine.create(vine.object({ planTier: paidPlan() }))

/** Mois offerts sur un abonnement en cours. */
export const adminFreePeriodValidator = vine.create(vine.object({ duration: offerDuration() }))

/** Module ou add-on offert : 0 le retire. */
export const adminGrantedModuleValidator = vine.create(
  vine.object({
    module: vine.enum([...PLAN_MODULES, ...PLAN_ADDONS]),
    quantity: vine.number().withoutDecimals().min(0).max(MAX_ADDON_QUANTITY),
  })
)
