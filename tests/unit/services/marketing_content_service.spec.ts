import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import MarketingContentService from '#services/marketing_content_service'
import MarketingPricingTableService from '#services/marketing_pricing_table_service'
import type { MarketingI18n } from '#shared/types/marketing'

/**
 * Contenu marketing en données (#1067). Les fixtures `props_snapshot` figent
 * le rendu ; ici on garde le format lui-même : une directive mal orthographiée
 * ou une clé i18n absente d'une locale doit échouer en test, pas rendre la clé
 * brute sur la page publique.
 */
const CONTENT_DIR = new URL('../../../resources/content/marketing/', import.meta.url)
const LANG_DIR = new URL('../../../resources/lang/', import.meta.url)

const DIRECTIVES = new Set([
  '$t',
  '$key',
  '$lit',
  '$ref',
  '$price',
  '$list',
  '$quota',
  '$flagRow',
  '$audit',
  '$legal',
  '$tel',
  '$mailto',
  '$contactSubjects',
])
const PARAM_SETS = new Set(['pricing', 'diagnosis', 'year'])

function documents(): Array<[string, unknown]> {
  return readdirSync(CONTENT_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => [file, JSON.parse(readFileSync(new URL(file, CONTENT_DIR), 'utf8'))])
}

function walk(node: unknown, visit: (value: Record<string, unknown>) => void) {
  if (Array.isArray(node)) return node.forEach((child) => walk(child, visit))
  if (node === null || typeof node !== 'object') return
  visit(node as Record<string, unknown>)
  Object.values(node).forEach((child) => walk(child, visit))
}

function hasKey(dictionary: unknown, key: string): boolean {
  let value = dictionary
  for (const segment of key.split('.')) {
    if (value === null || typeof value !== 'object' || !(segment in value)) return false
    value = (value as Record<string, unknown>)[segment]
  }
  return typeof value === 'string'
}

test.group('MarketingContentService — contenu en données', () => {
  test('chaque document n’emploie que des directives et jeux de paramètres connus', ({
    assert,
  }) => {
    const found = documents()
    assert.lengthOf(found, 10)
    for (const [file, doc] of found) {
      walk(doc, (value) => {
        const first = Object.keys(value)[0]
        if (!first?.startsWith('$')) return
        assert.isTrue(DIRECTIVES.has(first), `${file} : directive inconnue ${first}`)
        for (const set of (value.with as string[] | undefined) ?? []) {
          assert.isTrue(PARAM_SETS.has(set), `${file} : jeu de paramètres inconnu ${set}`)
        }
      })
    }
  })

  test('toute clé i18n lue par les pages existe en français et en anglais', ({ assert }) => {
    const keys = new Set<string>()
    const i18n: MarketingI18n = {
      locale: 'fr',
      t: (key) => {
        keys.add(key)
        return key
      },
    }
    const service = new MarketingContentService(new MarketingPricingTableService())
    service.homePage(i18n)
    service.pricingPage(i18n)
    service.aboutPage(i18n)
    service.guidePage(i18n)
    service.privacyPage(i18n)
    service.termsPage(i18n)
    service.legalNoticePage(i18n)
    service.salesTermsPage(i18n)
    service.helpPage(i18n)
    service.contactPage(i18n)

    assert.isAbove(keys.size, 500)
    for (const locale of ['fr', 'en']) {
      const dictionary = {
        marketing: JSON.parse(readFileSync(new URL(`${locale}/marketing.json`, LANG_DIR), 'utf8')),
      }
      const missing = [...keys].filter((key) => !hasKey(dictionary, key))
      assert.deepEqual(missing, [], `clés absentes de ${locale}/marketing.json`)
    }
  })
})
