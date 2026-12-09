import type { SsoCallbackDriver, SsoProvider, SsoRedirectDriver } from '#shared/types/sso'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Point d'accès unique aux drivers Ally du SSO (#874).
 *
 * Isolé pour que les tests fonctionnels du callback remplacent le driver
 * (`app.container.swap`) sans appeler Google ni Microsoft ; la redirection et
 * le contrôle du `state` restent, eux, testés sur le vrai driver.
 */
export default class SsoDriverResolver {
  callbackDriver(ctx: HttpContext, provider: SsoProvider): SsoCallbackDriver {
    return ctx.ally.use(provider)
  }

  async redirect(ctx: HttpContext, provider: SsoProvider): Promise<void> {
    // Typé par sa seule méthode utile : le projet `inertia/` atteint ce fichier
    // par import transitif sans voir l'augmentation de `config/ally.ts`.
    const driver: SsoRedirectDriver = ctx.ally.use(provider)
    await driver.redirect()
  }
}
