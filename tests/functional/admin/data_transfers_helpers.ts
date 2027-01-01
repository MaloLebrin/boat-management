import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import DataExport from '#models/data_export'
import PendingImport from '#models/pending_import'
import type User from '#models/user'
import { ADMIN_DATA_TRANSFERS_STALLED_MINUTES } from '#shared/constants/admin'
import type { ClientImportRow } from '#shared/types/csv'

/** Fixtures de l'écran Imports et exports du back-office (#1365). */

/** Contenu client semé partout : il ne doit sortir dans aucune prop ni au journal. */
export const SECRET = 'Donnée-Secrète-Client'

export const LONG_AGO = () =>
  DateTime.now().minus({ minutes: ADMIN_DATA_TRANSFERS_STALLED_MINUTES + 5 })

export function clientRow(lastName: string, email: string | null = null): ClientImportRow {
  return { firstName: SECRET, lastName, email, phone: null } as ClientImportRow
}

export async function createImport(user: User, over: Partial<PendingImport> = {}) {
  return PendingImport.create({
    userId: user.id,
    organizationId: user.organizationId,
    boatId: null,
    type: 'clients',
    rows: [clientRow('Martin', 'martin@example.com'), clientRow('Durand')],
    status: 'failed',
    queuedAt: DateTime.now().minus({ hours: 1 }),
    failedAt: DateTime.now().minus({ minutes: 50 }),
    failureReason: 'unexpected',
    ...over,
  })
}

export async function createStalledImport(user: User) {
  return createImport(user, {
    status: 'queued',
    queuedAt: LONG_AGO(),
    failedAt: null,
    failureReason: null,
  })
}

export async function createExport(user: User, over: Partial<DataExport> = {}) {
  return DataExport.create({
    organizationId: user.organizationId!,
    userId: user.id,
    type: 'invoices',
    params: { from: '2026-01-01', to: '2026-12-31', q: SECRET } as DataExport['params'],
    status: 'failed',
    error: `boom ${SECRET}`,
    expiresAt: DateTime.now().plus({ days: 2 }),
    ...over,
  })
}

/** `updated_at` est posé par le modèle : le vieillissement passe par une requête. */
export async function createStalledExport(user: User) {
  const dataExport = await createExport(user, { status: 'pending', error: null })
  await db
    .from('data_exports')
    .where('id', dataExport.id)
    .update({ updated_at: LONG_AGO().toJSDate() })
  return dataExport
}

export async function insertLiveJob(
  queue: 'imports' | 'exports',
  payload: Record<string, unknown>,
  status = 'pending'
) {
  const id = `job-${queue}-${JSON.stringify(payload)}`
  await db.table('queue_jobs').insert({
    id,
    queue,
    status,
    data: JSON.stringify({ id, name: 'Job', payload, attempts: 0 }),
    score: 1,
  })
}
