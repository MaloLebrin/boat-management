import { test } from '@japa/runner'
import { BOAT_HISTORY_MAX_LIMIT, BOAT_HISTORY_PAGE_SIZE } from '#shared/constants/boat_history'
import {
  boatHistoryLimitParam,
  boatHistoryWindowProp,
  parseBoatHistoryLimit,
  toBoatHistoryWindow,
} from '#shared/helpers/boat_history_window'
import { BOAT_HISTORY_LISTS } from '#shared/types/boat_history'

/** Historiques bornés de la fiche bateau (#1069). */
test.group('Boat history window helpers', () => {
  test('every list has a page size and named URL param / window prop', ({ assert }) => {
    for (const list of BOAT_HISTORY_LISTS) {
      assert.isAbove(BOAT_HISTORY_PAGE_SIZE[list], 0, list)
      assert.equal(boatHistoryLimitParam(list), `${list}Limit`)
      assert.equal(boatHistoryWindowProp(list), `${list}Window`)
    }
  })

  test('parseBoatHistoryLimit falls back to the page size on a missing or tampered value', ({
    assert,
  }) => {
    const page = BOAT_HISTORY_PAGE_SIZE.fuelLogs
    for (const raw of [undefined, null, '', 'abc', '-5', '1.5', '1e3', ['100'], 100]) {
      assert.equal(parseBoatHistoryLimit('fuelLogs', raw), page, String(raw))
    }
    assert.equal(parseBoatHistoryLimit('fuelLogs', '3'), page)
    assert.equal(parseBoatHistoryLimit('fuelLogs', String(page * 2)), page * 2)
    assert.equal(parseBoatHistoryLimit('fuelLogs', '999999999'), BOAT_HISTORY_MAX_LIMIT)
  })

  test('toBoatHistoryWindow steps one page further and stops at the cap', ({ assert }) => {
    const page = BOAT_HISTORY_PAGE_SIZE.incidents

    assert.deepEqual(toBoatHistoryWindow('incidents', page, page, page + 1), {
      limit: page,
      total: page + 1,
      hasMore: true,
      nextLimit: page * 2,
    })
    // Tout l'historique est chargé (lignes toujours visibles comprises).
    assert.isFalse(toBoatHistoryWindow('incidents', page, page + 1, page + 1).hasMore)
    // Au plafond, plus rien à demander.
    const capped = toBoatHistoryWindow('incidents', BOAT_HISTORY_MAX_LIMIT, 10, 99_999)
    assert.equal(capped.nextLimit, BOAT_HISTORY_MAX_LIMIT)
    assert.isFalse(capped.hasMore)
  })
})
