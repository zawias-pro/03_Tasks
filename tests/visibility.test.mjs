import assert from 'node:assert/strict'
import test from 'node:test'
import { DONE_VISIBLE_MS, isDoneExpired } from '../src/lib/visibility.ts'

const now = Date.parse('2026-12-24T12:00:00.000Z')

test('done tasks stay visible for 24 hours and then expire', () => {
  assert.equal(isDoneExpired({ status: 'open', completed_at: '' }, now), false)
  assert.equal(isDoneExpired({ status: 'done', completed_at: new Date(now - DONE_VISIBLE_MS + 1000).toISOString() }, now), false)
  assert.equal(isDoneExpired({ status: 'done', completed_at: new Date(now - DONE_VISIBLE_MS).toISOString() }, now), true)
  assert.equal(isDoneExpired({ status: 'done', completed_at: '' }, now), true)
  assert.equal(isDoneExpired({ status: 'done', completed_at: 'not-a-date' }, now), true)
  assert.equal(isDoneExpired({ status: 'done', completed_at: '2026-12-24 11:00:00.000Z' }, now), false)
})
