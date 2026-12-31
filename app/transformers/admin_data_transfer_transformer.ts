import type {
  AdminDataTransferListRow,
  AdminDataTransferRetry,
  AdminDataTransferRow,
} from '#shared/types/admin'
import { DateTime } from 'luxon'

function iso(date: Date | null): string | null {
  return date === null ? null : DateTime.fromJSDate(date).toISO()
}

/** Relance possible, ou ce qui l'empêche ; `null` : l'état n'appelle aucune relance. */
function retryOf(row: AdminDataTransferListRow): AdminDataTransferRetry | null {
  if (row.state !== 'failed' && row.state !== 'stalled') return null
  if (row.user_id === null) return 'requesterUnavailable'
  return row.state === 'stalled' && row.live_job ? 'jobInQueue' : 'available'
}

/** Ligne de `/admin/data-transfers` (#1365) : métadonnées, jamais de contenu. */
export function toAdminDataTransferRow(row: AdminDataTransferListRow): AdminDataTransferRow {
  return {
    id: row.id,
    type: row.type,
    state: row.state,
    organization:
      row.organization_id === null || row.organization_name === null
        ? null
        : { id: row.organization_id, name: row.organization_name },
    requester:
      row.user_id === null || row.user_email === null
        ? null
        : { id: row.user_id, email: row.user_email },
    rowCount: row.row_count,
    createdAt: iso(row.created_at) ?? '',
    queuedAt: row.state === 'queued' || row.state === 'stalled' ? iso(row.queued_at) : null,
    failedAt: iso(row.failed_at),
    keptUntil: iso(row.kept_until),
    failureReason: row.failure_reason,
    retry: retryOf(row),
  }
}
