import { test } from '@japa/runner'
import { ESLint } from 'eslint'

/**
 * `preventDefault()` dans le `@submit` d'un `<Form>` Inertia (#1288) : sans
 * effet sur l'envoi, une suppression refusée partait quand même. La règle vit
 * dans `eslint.config.js` ; ce test vérifie qu'elle voit ce motif et laisse
 * passer le `<form>` natif.
 */
async function violations(template: string): Promise<number> {
  const eslint = new ESLint({ overrideConfigFile: 'eslint.config.js' })
  const code = `<template>\n${template}\n</template>\n`
  const [result] = await eslint.lintText(code, { filePath: 'inertia/components/fixture.vue' })
  return result.messages.filter((message) => message.ruleId === 'vue/no-restricted-syntax').length
}

test.group('Lint — preventDefault dans un <Form> Inertia (#1288)', () => {
  test('refuse {$self}')
    .with([
      '<Form @submit="(e) => { if (!ask()) e.preventDefault() }" />',
      '<Form @submit="$event.preventDefault()" />',
      '<Form v-on:submit="$event.preventDefault()" />',
      '<Form @submit.prevent="send" />',
    ])
    .run(async ({ assert }, template) => {
      assert.equal(await violations(template), 1)
    })

  test('accepte {$self}')
    .with([
      '<Form :on-before="() => ask()" />',
      '<Form @submit="close" />',
      '<form @submit.prevent="send" />',
      '<form @submit="$event.preventDefault()" />',
      '<Form><button @click.prevent="open" /></Form>',
    ])
    .run(async ({ assert }, template) => {
      assert.equal(await violations(template), 0)
    })
})
