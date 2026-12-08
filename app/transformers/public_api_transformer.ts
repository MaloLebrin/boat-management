import type Boat from '#models/boat'
import { toBoatOwnerSummary } from '#transformers/boat_transformer'
import { isApiTokenScope, type ApiTokenRow, type ApiV1Boat } from '#shared/types/public_api'

/**
 * Formatage de l'API publique v1 (#873). Les ressources reprennent les
 * transformers des écrans (`toMaintenanceTask`, `toBoatReservationRow`,
 * `toInvoiceRow`, `toClientRow`) : l'API expose les mêmes DTO que l'UI. Seul
 * le bateau a sa forme propre, bâtie sur `toBoatOwnerSummary`.
 */

export function toApiBoat(boat: Boat): ApiV1Boat {
  return {
    ...toBoatOwnerSummary(boat),
    status: boat.status,
    yearBuilt: boat.yearBuilt,
    createdAt: boat.createdAt?.toISO() ?? null,
    updatedAt: boat.updatedAt?.toISO() ?? null,
  }
}

/** Ligne brute de `auth_access_tokens`, jointe à son créateur. */
export interface ApiTokenDbRow {
  id: number
  name: string | null
  abilities: string
  created_at: Date | string | null
  last_used_at: Date | string | null
  expires_at: Date | string | null
  creator_full_name: string | null
  creator_email: string | null
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

function parseScopes(abilities: string): ApiTokenRow['scopes'] {
  let parsed: unknown
  try {
    parsed = JSON.parse(abilities)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter((s): s is ApiTokenRow['scopes'][number] => {
    return typeof s === 'string' && isApiTokenScope(s)
  })
}

export function toApiTokenRow(row: ApiTokenDbRow, now: Date = new Date()): ApiTokenRow {
  const expiresAt = toIso(row.expires_at)
  return {
    id: Number(row.id),
    name: row.name ?? '',
    scopes: parseScopes(row.abilities),
    createdAt: toIso(row.created_at),
    lastUsedAt: toIso(row.last_used_at),
    expiresAt,
    expired: expiresAt !== null && new Date(expiresAt).getTime() <= now.getTime(),
    createdByName: row.creator_full_name || row.creator_email || null,
  }
}
