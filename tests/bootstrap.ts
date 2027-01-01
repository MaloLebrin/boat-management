import { assert } from '@japa/assert'
import app from '@adonisjs/core/services/app'
import type { Config } from '@japa/runner/types'
import { pluginAdonisJS } from '@japa/plugin-adonisjs'
import { dbAssertions } from '@adonisjs/lucid/plugins/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { apiClient } from '@japa/api-client'
import { authApiClient } from '@adonisjs/auth/plugins/api_client'
import { sessionApiClient } from '@adonisjs/session/plugins/api_client'
import { inertiaApiClient } from '@adonisjs/inertia/plugins/api_client'
import { browserClient } from '@japa/browser-client'
import { authBrowserClient } from '@adonisjs/auth/plugins/browser_client'
import { sessionBrowserClient } from '@adonisjs/session/plugins/browser_client'
import { chromium } from 'playwright'
import { clearProcessCaches } from '#utils/process_cache'
import { awaitBrowserLogin } from '#tests/support/browser_login'
import { blockedOutboundAttempts, installNetworkGuard } from '#tests/support/network_guard'

/**
 * Aucun appel réseau sortant pendant les tests (#1070) : seule la boucle
 * locale (et l'hôte de la base) reste joignable. Un service externe se
 * remplace par un fake — voir `tests/support/network_guard.ts`.
 */
installNetworkGuard()

/**
 * Escape hatch for environments where the Playwright-managed Chromium download
 * is unavailable (e.g. a preinstalled system Chromium). When set,
 * PLAYWRIGHT_CHROMIUM_EXECUTABLE points the browser launcher at that binary.
 * Left unset in CI, where `playwright install chromium` fetches the matching
 * browser.
 */
const chromiumExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE

/**
 * This file is imported by the "bin/test.ts" entrypoint file
 */

/**
 * Configure Japa plugins in the plugins array.
 * Learn more - https://japa.dev/docs/runner-config#plugins-optional
 */
export const plugins: Config['plugins'] = [
  assert(),
  pluginAdonisJS(app),
  dbAssertions(app),
  apiClient({
    baseURL: `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`,
  }),
  sessionApiClient(app),
  authApiClient(app),
  inertiaApiClient(app),
  // Browser (e2e) client — only launches Playwright for the "browser" suite.
  // sessionBrowserClient + authBrowserClient expose context.loginAs(user) so
  // e2e tests can authenticate programmatically (web session) instead of
  // replaying the login form on every test.
  browserClient({
    runInSuites: ['browser'],
    ...(chromiumExecutable
      ? {
          launcher: (options) =>
            chromium.launch({ ...options, executablePath: chromiumExecutable }),
        }
      : {}),
  }),
  sessionBrowserClient(app),
  authBrowserClient(app),
  awaitBrowserLogin(),
]

/**
 * Configure lifecycle function to run before and after all the
 * tests.
 *
 * The setup functions are executed before all the tests
 * The teardown functions are executed after all the tests
 */
export const runnerHooks: Required<Pick<Config, 'setup' | 'teardown'>> = {
  setup: [
    async () => {
      await testUtils.db().migrate()
    },
  ],
  teardown: [
    () => {
      // Un test peut avaler l'erreur du garde (service tolérant aux pannes) :
      // la liste reste visible en fin de run, pour qu'on ajoute le fake manquant.
      const attempts = blockedOutboundAttempts()
      if (attempts.length === 0) return
      const unique = [...new Set(attempts)]
      process.stderr.write(
        `\n[network-guard] ${attempts.length} connexion(s) sortante(s) refusée(s) : ${unique.join(', ')}\n`
      )
    },
  ],
}

/**
 * Compile le bundle SSR Inertia une fois, avant le premier test.
 *
 * Le dev server Vite transforme `inertia/ssr.ts` — et toutes les pages, que le
 * glob charge en `eager` — au premier rendu. Sur un runner de CI, ce premier
 * rendu prend déjà ~27 s pour un délai de 30 s par test fonctionnel : le
 * premier test d'un shard qui rend une page échouait au hasard
 * (`signup_throttle`, `module_gating`…). Payé ici, dans un hook de suite sans
 * délai, le coût ne retombe plus sur un test ; les rendus suivants réutilisent
 * les transformations du dev server.
 */
async function warmInertiaSsr() {
  const vite = await app.container.make('vite')
  if (!vite.getDevServer()) return
  const { default: inertiaConfig } = await import('#config/inertia')
  const runner = await vite.createModuleRunner()
  try {
    await runner.import(inertiaConfig.ssr.entrypoint)
  } finally {
    await runner.close()
  }
}

/**
 * Configure suites by tapping into the test suite instance.
 * Learn more - https://japa.dev/docs/test-suites#lifecycle-hooks
 */
export const configureSuite: Config['configureSuite'] = (suite) => {
  // Les caches du process (catalogues, #1063) ne survivent pas d'un test à
  // l'autre : une base vidée ou réensemencée ne doit pas être masquée.
  suite.onGroup((group) => group.each.setup(() => clearProcessCaches()))
  suite.onTest((testCase) => testCase.setup(() => clearProcessCaches()))

  if (['browser', 'functional', 'e2e'].includes(suite.name)) {
    // HTTP tests: the server runs in-process but handlers use separate DB connections,
    // so global transactions are invisible to them — use truncate instead.
    suite.setup(() => testUtils.httpServer().start())
    suite.setup(() => warmInertiaSsr())
  } else if (suite.name === 'integration') {
    suite.setup(() => testUtils.db().withGlobalTransaction())
  }
  // unit: no DB setup
}
