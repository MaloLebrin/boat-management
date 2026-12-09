import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Accorde (ou retire avec `--revoke`) l'accès au back-office plateforme
 * `/admin/*` (#1104). C'est la seule façon de poser `users.is_platform_admin` :
 * aucun écran, aucun formulaire.
 *
 * Refuse les comptes démo et anonymisés. Idempotent.
 */
export default class AdminGrant extends BaseCommand {
  static commandName = 'admin:grant'
  static description = "Accorde (ou retire avec --revoke) l'accès au back-office plateforme"

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'E-mail du compte à promouvoir (ou à rétrograder avec --revoke)' })
  declare email: string

  @flags.boolean({ description: "Retire l'accès au lieu de l'accorder" })
  declare revoke: boolean

  async run() {
    const { default: PlatformAdminService } = await import('#services/platform_admin_service')
    const { PlatformAdminIneligibleError, PlatformAdminUserNotFoundError } =
      await import('#exceptions/platform_admin_errors')
    const service = await this.app.container.make(PlatformAdminService)

    try {
      const user = await service.setPlatformAdmin(this.email, !this.revoke)
      this.logger.success(
        this.revoke
          ? `Accès plateforme retiré à ${user.email}.`
          : `Accès plateforme accordé à ${user.email}.`
      )
    } catch (error) {
      if (
        error instanceof PlatformAdminUserNotFoundError ||
        error instanceof PlatformAdminIneligibleError
      ) {
        this.logger.error(error.message)
        this.exitCode = 1
        return
      }
      throw error
    }
  }
}
