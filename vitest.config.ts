import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * Un run `--shard=i/n` ne voit qu'une partie des tests : ses seuils de couverture
 * échoueraient toujours (~35 % de lignes par shard sur 3). Les seuils ne
 * s'appliquent donc qu'à un run complet, ou à la fusion des shards
 * (`vitest --merge-reports --coverage`, job `test-frontend` de la CI) — #860.
 */
const isShardRun = process.argv.some((arg) => arg.startsWith('--shard'))

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    include: ['tests/inertia/**/*.spec.ts'],
    setupFiles: ['tests/inertia/setup.ts'],
    coverage: {
      provider: 'v8',
      reportsDirectory: 'coverage/frontend',
      // `json-summary` alimente le résumé de job de la CI (#860).
      reporter: ['text', 'html', 'json-summary'],
      include: ['inertia/**/*.{ts,vue}'],
      // `tests/**` : sans lui, les mocks de `tests/inertia/__mocks__` entraient dans le calcul.
      exclude: ['inertia/**/*.d.ts', '**/*.spec.ts', 'tests/**'],
      // Seuils plancher (#860), posés juste sous la couverture mesurée sur `main`
      // le 2026-12-08 (lignes 70,2 %, composables 89,7 %). Un recul les fait
      // échouer ; on les MONTE quand la couverture monte, on ne les baisse
      // jamais — voir docs/dev/testing.md, « Couverture ».
      thresholds: isShardRun
        ? undefined
        : {
            'lines': 69,
            'statements': 68,
            'functions': 58,
            'branches': 63,
            'inertia/composables/**': { lines: 88, statements: 86, functions: 88, branches: 78 },
          },
    },
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./inertia', import.meta.url)),
      '@generated': fileURLToPath(new URL('./.adonisjs/client', import.meta.url)),
      'virtual:pwa-register/vue': fileURLToPath(
        new URL('./tests/inertia/__mocks__/virtual_pwa_register.ts', import.meta.url)
      ),
    },
  },
})
