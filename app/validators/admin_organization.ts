import vine from '@vinejs/vine'
import { ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS } from '#shared/constants/admin'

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
