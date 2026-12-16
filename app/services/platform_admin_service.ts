import { normalizeEmail } from '#shared/helpers/email'
import User from '#models/user'
import DemoService from '#services/demo_service'
import {
  PlatformAdminIneligibleError,
  PlatformAdminUserNotFoundError,
} from '#exceptions/platform_admin_errors'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'

/**
 * Accès au back-office plateforme (#1104). Seule porte d'écriture de
 * `users.is_platform_admin` : la commande `admin:grant`.
 */
@inject()
export default class PlatformAdminService {
  constructor(private demoService: DemoService) {}

  /**
   * Accorde l'accès. Refuse un compte démo (réinitialisé, public) et un compte
   * anonymisé (purgé). Un retrait (`revoke`) reste possible sur tout compte :
   * il ne peut que fermer un accès.
   */
  async setPlatformAdmin(email: string, granted: boolean): Promise<User> {
    const user = await User.query().where('email', normalizeEmail(email)).first()
    if (!user) throw new PlatformAdminUserNotFoundError(email)

    if (granted) {
      if (this.demoService.isDemoUser(user.email)) {
        throw new PlatformAdminIneligibleError(user.email, 'demo')
      }
      if (user.anonymizedAt !== null) {
        throw new PlatformAdminIneligibleError(user.email, 'anonymized')
      }
    }

    user.isPlatformAdmin = granted
    await user.save()
    logger.info({ userId: user.id, granted }, 'PlatformAdminService: platform admin access changed')
    return user
  }
}
