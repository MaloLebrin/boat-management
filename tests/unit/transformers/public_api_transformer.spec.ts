import { test } from '@japa/runner'
import { ApiInvalidCursorError } from '#exceptions/api_errors'
import { toApiTokenRow } from '#transformers/public_api_transformer'
import type { ApiTokenDbRow } from '#shared/types/public_api'
import { decodeCursor, encodeCursor, toPageParams } from '#services/public_api_service'
import { API_PAGE_DEFAULT_LIMIT, API_PAGE_MAX_LIMIT } from '#shared/constants/public_api'

function row(overrides: Partial<ApiTokenDbRow> = {}): ApiTokenDbRow {
  return {
    id: 7,
    name: 'Port',
    abilities: '["read:boats","read:invoices"]',
    created_at: new Date('2026-12-01T10:00:00Z'),
    last_used_at: null,
    expires_at: null,
    creator_full_name: 'Alice Skipper',
    creator_email: 'alice@example.com',
    ...overrides,
  }
}

test.group('toApiTokenRow (#873)', () => {
  test('ne rend jamais le hash et relit les portées connues', ({ assert }) => {
    const result = toApiTokenRow(row({ abilities: '["read:boats","*","write:everything"]' }))
    assert.deepEqual(result.scopes, ['read:boats'])
    assert.notProperty(result, 'hash')
    assert.equal(result.createdByName, 'Alice Skipper')
    assert.isFalse(result.expired)
  })

  test('marque un jeton expiré, tolère des abilities illisibles', ({ assert }) => {
    const now = new Date('2026-12-08T00:00:00Z')
    const expired = toApiTokenRow(row({ expires_at: '2026-12-07T00:00:00Z' }), now)
    assert.isTrue(expired.expired)
    assert.deepEqual(toApiTokenRow(row({ abilities: 'pas du json' })).scopes, [])
    assert.equal(toApiTokenRow(row({ creator_full_name: null })).createdByName, 'alice@example.com')
  })
})

test.group('Pagination de /api/v1 (#873)', () => {
  test('le curseur fait l’aller-retour, un curseur forgé ne se décode pas', ({ assert }) => {
    assert.equal(decodeCursor(encodeCursor(42)), 42)
    assert.isNull(decodeCursor('pas-un-curseur'))
    assert.isNull(decodeCursor(encodeCursor(-1)))
    assert.isNull(decodeCursor(undefined))
  })

  test('un curseur présent mais illisible lève ApiInvalidCursorError', ({ assert }) => {
    assert.throws(() => toPageParams({ cursor: 'pas-un-curseur' }), ApiInvalidCursorError)
    assert.isNull(toPageParams({ cursor: '' }).cursor)
    assert.equal(toPageParams({ cursor: encodeCursor(7) }).cursor, 7)
  })

  test('limit est borné, une valeur invalide prend le défaut', ({ assert }) => {
    assert.equal(toPageParams({}).limit, API_PAGE_DEFAULT_LIMIT)
    assert.equal(toPageParams({ limit: '5' }).limit, 5)
    assert.equal(toPageParams({ limit: '100000' }).limit, API_PAGE_MAX_LIMIT)
    assert.equal(toPageParams({ limit: '-3' }).limit, API_PAGE_DEFAULT_LIMIT)
    assert.equal(toPageParams({ limit: 'abc' }).limit, API_PAGE_DEFAULT_LIMIT)
  })
})
