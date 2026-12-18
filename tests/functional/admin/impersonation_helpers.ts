import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { IMPERSONATION_SESSION_KEY } from '#shared/constants/impersonation'
import type { PlatformAdminActionType } from '#shared/types/admin'
import type { ImpersonationSessionState } from '#shared/types/impersonation'
import { createAdminUser } from '#tests/functional/helpers'

/**
 * Outils communs des tests d'impersonation en lecture seule (#1141) :
 * `impersonation.spec.ts` (parcours) et `impersonation_secrets.spec.ts`
 * (secrets masqués, lectures refusées, fin unique).
 */

export const flash = (key: string) => i18nManager.locale('en').t(`flash.admin.impersonation.${key}`)

/** Admin plateforme, 2FA active par défaut. */
export async function createPlatformAdmin(options: { twoFactor?: boolean } = {}): Promise<User> {
  const admin = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  admin.isPlatformAdmin = true
  await admin.save()
  if (options.twoFactor !== false) {
    await User.query()
      .where('id', admin.id)
      .update({ twoFactorSecret: 'data.secret', twoFactorConfirmedAt: DateTime.now().toSQL() })
    await admin.refresh()
  }
  return admin
}

/** Le compte visé, avec son organisation : admin d'une organisation Pro par défaut. */
export async function createTarget(
  create: () => Promise<User> = () => createAdminUser('pro')
): Promise<User> {
  const target = await create()
  target.email = 'cible@example.com'
  await target.save()
  return target
}

export function stateFor(
  admin: User,
  target: User,
  expiresAt: DateTime = DateTime.now().plus({ minutes: 20 })
): Record<string, ImpersonationSessionState> {
  return {
    [IMPERSONATION_SESSION_KEY]: {
      adminUserId: admin.id,
      targetUserId: target.id,
      startedAt: DateTime.now().minus({ minutes: 10 }).toISO()!,
      expiresAt: expiresAt.toISO()!,
    },
  }
}

export interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  metadata: { before: unknown; after: unknown }
}

export function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'metadata')
    .orderBy('id', 'asc')
}

export async function count(table: string, column: string, value: number): Promise<number> {
  const [row] = await db.from(table).where(column, value).count('* as total')
  return Number(row.total)
}
