import { decoratorsCollection } from '@japa/browser-client'
import type { PluginFn } from '@japa/runner/types'

/**
 * Fait attendre la session par `context.loginAs()` (#1373).
 *
 * Le décorateur d'@adonisjs/auth appelle `context.setSession()` sans `await` :
 * `visit()` pouvait partir avant la pose du cookie, donc en anonyme (404 sur
 * `/admin/*`, `/login` ailleurs). À enregistrer après `sessionBrowserClient` et
 * `authBrowserClient`, dont il enveloppe les méthodes.
 */
export function awaitBrowserLogin(): PluginFn {
  return () => {
    decoratorsCollection.register({
      context(context) {
        const setSession = context.setSession
        const loginAs = context.loginAs
        let sessionReady: Promise<void> = Promise.resolve()

        context.setSession = (values) => {
          sessionReady = setSession(values)
          return sessionReady
        }

        context.loginAs = async (...args) => {
          await loginAs(...args)
          await sessionReady
        }
      },
    })
  }
}
