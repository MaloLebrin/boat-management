import env from '#start/env'
import { defineConfig, services } from '@adonisjs/ally'
import type { InferSocialProviders } from '@adonisjs/ally/types'
import type { HttpContext } from '@adonisjs/core/http'
import { MicrosoftDriver } from '#utils/microsoft_ally_driver'

/**
 * SSO OIDC (#874). Les identifiants viennent exclusivement de l'environnement
 * (`start/env.ts`) ; une paire absente laisse le fournisseur désactivé —
 * `SsoService.enabledProviders()` masque alors son bouton et ses routes le
 * refusent avant d'instancier le driver.
 */
const appUrl = env.get('APP_URL').replace(/\/$/, '')

const allyConfig = defineConfig({
  google: services.google({
    clientId: env.get('GOOGLE_CLIENT_ID') ?? '',
    clientSecret: env.get('GOOGLE_CLIENT_SECRET')?.release() ?? '',
    callbackUrl: `${appUrl}/auth/sso/google/callback`,
    scopes: ['openid', 'userinfo.email', 'userinfo.profile'],
    prompt: 'select_account',
  }),
  microsoft: (ctx: HttpContext) =>
    new MicrosoftDriver(ctx, {
      clientId: env.get('MICROSOFT_CLIENT_ID') ?? '',
      clientSecret: env.get('MICROSOFT_CLIENT_SECRET')?.release() ?? '',
      callbackUrl: `${appUrl}/auth/sso/microsoft/callback`,
      tenant: env.get('MICROSOFT_TENANT') || 'organizations',
    }),
})

export default allyConfig

declare module '@adonisjs/ally/types' {
  interface SocialProviders extends InferSocialProviders<typeof allyConfig> {}
}
