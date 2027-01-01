import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import i18nManager from '@adonisjs/i18n/services/main'

const LOCALES = ['en', 'fr'] as const

/**
 * Valeurs que chaque règle transmet au fournisseur de messages, en plus de
 * `{field}` — relevées dans VineJS (`field.report(…, meta)`), Lucid
 * (`database.unique`) et `@adonisjs/core` (`file.*`).
 *
 * Un message de `validator.json` ne peut référencer que ces valeurs :
 * `IntlMessageFormat` lève une exception sur une variable absente, et
 * l'utilisateur recevrait une 500 au lieu d'une erreur de validation (#1219).
 * Une règle ajoutée à un validateur entre ici avec ses méta.
 */
const RULE_META: Record<string, string[]> = {
  'required': [],
  'string': [],
  'email': [],
  'database.unique': [],
  'minLength': ['min'],
  'maxLength': ['max'],
  'fixedLength': ['size'],
  'confirmed': ['originalField', 'otherField'],
  'enum': ['choices'],
  'in': ['choices'],
  'number': [],
  'range': ['min', 'max'],
  'min': ['min'],
  'max': ['max'],
  'positive': [],
  'withoutDecimals': [],
  'decimal': ['digits'],
  'regex': [],
  'url': [],
  'startsWith': ['substring'],
  'boolean': [],
  'accepted': [],
  'object': [],
  'array': [],
  'array.minLength': ['min'],
  'array.maxLength': ['max'],
  'distinct': ['fields'],
  'date': [],
  'date.beforeOrEqual': ['expectedValue', 'compare'],
  'date.after': ['expectedValue', 'compare'],
  'date.afterField': ['otherField', 'expectedValue', 'compare'],
  'date.afterOrSameAs': ['otherField', 'expectedValue', 'compare'],
  'file': [],
  'file.size': ['size', 'extnames'],
  'file.extname': ['size', 'extnames'],
}

/** Les plus longues d'abord : `boatIds.array.minLength` relève de `array.minLength`. */
const RULES = Object.keys(RULE_META).sort((a, b) => b.length - a.length)

function validatorJson(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(`resources/lang/${locale}/validator.json`, 'utf8')) as Record<
    string,
    unknown
  >
}

function flatten(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value }
  const entries = Object.entries(value as Record<string, unknown>)
  return Object.assign(
    {},
    ...entries.map(([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key))
  )
}

/** `messages.<rule>` ou `messages.<champ>.<rule>` → `<rule>`. */
function ruleOf(key: string): string | undefined {
  return RULES.find((rule) => key === rule || key.endsWith(`.${rule}`))
}

test.group('validator.json — messages VineJS (#1219)', () => {
  test('en et fr déclarent exactement les mêmes clés', ({ assert }) => {
    const [en, fr] = LOCALES.map((locale) => Object.keys(flatten(validatorJson(locale))).sort())
    assert.deepEqual(fr, en)
  })

  for (const locale of LOCALES) {
    test(`chaque message relève d'une règle connue (${locale})`, ({ assert }) => {
      const messages = flatten(validatorJson(locale).messages)
      const unknown = Object.keys(messages).filter((key) => !ruleOf(key))
      assert.deepEqual(unknown, [], 'règle absente de RULE_META')
    })

    test(`chaque message se formate avec les seules méta de sa règle (${locale})`, ({ assert }) => {
      const i18n = i18nManager.locale(locale)
      const messages = flatten(validatorJson(locale).messages)
      const failures: string[] = []

      for (const [key, message] of Object.entries(messages)) {
        const rule = ruleOf(key)
        if (!rule) continue
        const meta = Object.fromEntries(RULE_META[rule].map((name) => [name, 1]))
        try {
          const formatted = i18n.formatRawMessage(message, { field: 'champ', ...meta })
          if (formatted.includes('{')) failures.push(`${key} : accolade non interpolée`)
        } catch (error) {
          failures.push(`${key} : ${(error as Error).message}`)
        }
      }

      assert.deepEqual(failures, [])
    })

    test(`chaque libellé de champ se formate sans variable (${locale})`, ({ assert }) => {
      const i18n = i18nManager.locale(locale)
      const fields = flatten(validatorJson(locale).fields)
      const failures = Object.entries(fields).flatMap(([key, label]) => {
        try {
          i18n.formatRawMessage(label)
          return []
        } catch (error) {
          return [`${key} : ${(error as Error).message}`]
        }
      })
      assert.deepEqual(failures, [])
    })
  }
})
