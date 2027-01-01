import {
  ADMIN_CATALOG_ALIASES_MAX,
  ADMIN_CATALOG_FIELDS,
  ADMIN_CATALOG_PARENT_KINDS,
  ADMIN_CATALOG_YEAR_MAX,
  ADMIN_CATALOG_YEAR_MIN,
  isSharedCatalogKind,
} from '#shared/constants/admin_catalog'
import { COUNTRY_CODES } from '#shared/constants/countries'
import { PG_INTEGER_MAX } from '#shared/helpers/query'
import {
  ADMIN_CATALOG_KINDS,
  type AdminCatalogField,
  type AdminSharedCatalogKind,
} from '#shared/types/admin_catalog'
import vine from '@vinejs/vine'
import type { DateTime } from 'luxon'

/**
 * Formulaires de l'écran Référentiels (#1362), dérivés de
 * `ADMIN_CATALOG_FIELDS`. Seule la forme est contrôlée ici : doublon, parent
 * absent et période incohérente sont des `DomainError` du service.
 */
const text = (max = 255) => vine.string().trim().minLength(1).maxLength(max)

/** Règle d'un champ. Un champ facultatif accepte `null`, qui le vide. */
function rule(field: AdminCatalogField) {
  switch (field.type) {
    case 'text':
      return field.required ? text(field.maxLength) : text(field.maxLength).nullable().optional()
    case 'url':
      // `http(s)` seulement : l'adresse est rendue en lien chez les clients.
      return vine
        .string()
        .trim()
        .url({ protocols: ['http', 'https'], require_protocol: true })
        .maxLength(2000)
        .nullable()
        .optional()
    case 'date':
      return (
        vine
          .date({ formats: ['YYYY-MM-DD'] })
          .beforeOrEqual('today')
          // Appelé aussi pour `null`, malgré `nullable()`.
          .transform((value: DateTime | null) => value?.toISODate() ?? null)
          .nullable()
          .optional()
      )
    case 'year':
      return vine
        .number()
        .withoutDecimals()
        .range([ADMIN_CATALOG_YEAR_MIN, ADMIN_CATALOG_YEAR_MAX])
        .nullable()
        .optional()
    case 'integer':
      return vine
        .number()
        .withoutDecimals()
        .min(0)
        .max(field.max ?? Number.MAX_SAFE_INTEGER)
        .nullable()
        .optional()
    case 'decimal':
      return vine
        .number()
        .decimal([0, field.digits ?? 2])
        .min(0)
        .max(field.max ?? Number.MAX_SAFE_INTEGER)
        .nullable()
        .optional()
    case 'country':
      return vine.enum(COUNTRY_CODES).nullable().optional()
    case 'boolean':
      return vine.boolean()
    case 'select':
      return field.required
        ? vine.enum(field.options ?? [])
        : vine
            .enum(field.options ?? [])
            .nullable()
            .optional()
    case 'multiselect':
      return vine
        .array(vine.enum(field.options ?? []))
        .minLength(1)
        .distinct()
    case 'aliases':
      return vine.array(text(160)).maxLength(ADMIN_CATALOG_ALIASES_MAX).nullable().optional()
  }
}

function rules(kind: AdminSharedCatalogKind, creating: boolean) {
  return Object.fromEntries(
    ADMIN_CATALOG_FIELDS[kind]
      .filter((field) => creating || !field.createOnly)
      .map((field) => [field.name, rule(field)])
  )
}

function validators(kind: AdminSharedCatalogKind) {
  return {
    /** Le parent n'est demandé que s'il existe : marque d'un modèle, modèle d'une référence. */
    create: vine.create(
      vine.object({
        ...rules(kind, true),
        ...(ADMIN_CATALOG_PARENT_KINDS[kind]
          ? { parentId: vine.number().positive().withoutDecimals().max(PG_INTEGER_MAX) }
          : {}),
      })
    ),
    /** Correction : ni slug, ni parent, ni champ figé à la création. */
    update: vine.create(vine.object(rules(kind, false))),
  }
}

export const adminCatalogValidators = Object.fromEntries(
  ADMIN_CATALOG_KINDS.filter(isSharedCatalogKind).map((kind) => [kind, validators(kind)])
) as Record<AdminSharedCatalogKind, ReturnType<typeof validators>>
