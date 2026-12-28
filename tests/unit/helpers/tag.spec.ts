import { test } from '@japa/runner'
import { TAG_COLORS, TAG_NAME_MAX_LENGTH } from '#shared/constants/tags'
import { cleanTagName, defaultTagColor, normalizeTagName, rankTagNames } from '#shared/helpers/tag'

test.group('Tags — normalisation des noms (#1157)', () => {
  test('cleanTagName rogne et réduit les espaces internes', ({ assert }) => {
    assert.equal(cleanTagName('  à   commander  '), 'à commander')
    assert.equal(cleanTagName('\tHivernage\n'), 'Hivernage')
  })

  test('normalizeTagName ignore la casse, les accents et les espaces superflus', ({ assert }) => {
    assert.equal(normalizeTagName('Urgent'), 'urgent')
    assert.equal(normalizeTagName(' URGENT '), 'urgent')
    assert.equal(normalizeTagName('Été  2027'), 'ete 2027')
    assert.equal(normalizeTagName('À commander'), normalizeTagName('a commander'))
  })

  test('normalizeTagName garde la ponctuation : « sous-garantie » ≠ « sous garantie »', ({
    assert,
  }) => {
    assert.notEqual(normalizeTagName('sous-garantie'), normalizeTagName('sous garantie'))
  })

  test('normalizeTagName ne rallonge pas un nom : 40 syllabes hangul restent 40', ({ assert }) => {
    const name = '한'.repeat(TAG_NAME_MAX_LENGTH)
    assert.lengthOf(normalizeTagName(name), TAG_NAME_MAX_LENGTH)
    assert.equal(normalizeTagName('Café'), 'cafe')
  })

  test('defaultTagColor est stable et ne dépend que du nom normalisé', ({ assert }) => {
    const color = defaultTagColor('Hivernage')
    assert.include(TAG_COLORS, color)
    assert.equal(defaultTagColor('hivernage'), color)
    assert.equal(defaultTagColor('  HIVERNAGE '), color)
  })
})

test.group('Noms de tag proches (#1330)', () => {
  test('la faute de frappe et le pluriel remontent le bon tag en premier', ({ assert }) => {
    const names = ['À commander', 'Garantie', 'Hivernage', 'Urgent']
    assert.equal(rankTagNames('hivrnage', names)[0], 'Hivernage')
    assert.equal(rankTagNames('GARANTIES', names)[0], 'Garantie')
    assert.equal(rankTagNames('a commander', names)[0], 'À commander')
  })

  test('sans rapport, tous les noms restent, dans leur ordre', ({ assert }) => {
    assert.deepEqual(rankTagNames('zz', ['b', 'a', '']), ['b', 'a', ''])
    assert.deepEqual(rankTagNames('', ['b', 'a']), ['b', 'a'])
  })
})
