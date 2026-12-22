import { test } from '@japa/runner'
import { ESLint } from 'eslint'

/**
 * `text-white` sur `bg-brand` / `bg-accent` (#1189) : illisible en thème sombre,
 * où ces deux jetons s'éclaircissent. La règle vit dans `eslint.config.js` ; ce
 * test vérifie qu'elle voit les écritures du dépôt et rien d'autre.
 */
/** La première lit le template, la seconde le script. */
const RULES = ['vue/no-restricted-syntax', 'no-restricted-syntax']

async function violations(template: string, script = ''): Promise<number> {
  const eslint = new ESLint({ overrideConfigFile: 'eslint.config.js' })
  const code = `<script setup lang="ts">\n${script}\n</script>\n\n<template>\n${template}\n</template>\n`
  const [result] = await eslint.lintText(code, { filePath: 'inertia/components/fixture.vue' })
  return result.messages.filter((message) => RULES.includes(message.ruleId ?? '')).length
}

test.group('Lint — text-white sur bg-brand (#1189)', () => {
  test('refuse {$self}')
    .with([
      '<p class="rounded-full bg-brand text-sm text-white" />',
      '<p class="text-white transition-all bg-brand" />',
      '<p class="text-brand hover:bg-brand hover:text-white" />',
      '<p class="bg-accent text-white" />',
      `<p :class="['px-3', active ? 'bg-brand text-white' : 'bg-surface-muted']" />`,
      '<p :class="`bg-brand text-white ${size}`" />',
    ])
    .run(async ({ assert }, template) => {
      assert.equal(await violations(template), 1)
    })

  test('refuse aussi une classe construite dans le script', async ({ assert }) => {
    assert.equal(await violations('<p :class="pill" />', `const pill = 'bg-brand text-white'`), 1)
  })

  test('accepte {$self}')
    .with([
      '<p class="bg-brand text-on-brand" />',
      '<p class="bg-accent text-on-accent" />',
      '<p class="bg-navy-800 text-white" />',
      '<p class="bg-brand-soft text-brand" />',
    ])
    .run(async ({ assert }, template) => {
      assert.equal(await violations(template), 0)
    })
})
