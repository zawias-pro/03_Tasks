import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addDaysKey,
  formatOptionalLocalDateTime,
  formatWeekRange,
  fromOptionalLocalDateTimeInput,
  isMondayKey,
  optionalLocalTime,
  toOptionalLocalDateTimeInput,
  weekEndKey,
  weekStartKey,
} from '../src/lib/dates.ts'

test('week helpers use Monday-first local dates and cross-year labels', () => {
  assert.equal(weekStartKey('2026-12-30'), '2026-12-28')
  assert.equal(weekEndKey('2026-12-28'), '2027-01-03')
  assert.equal(isMondayKey('2026-12-28'), true)
  assert.equal(isMondayKey('2026-12-29'), false)
  assert.equal(formatWeekRange('2026-12-28'), '28.12.2026-03.01.2027')
  assert.equal(formatWeekRange('2027-01-04'), '04.01-10.01')
  assert.equal(addDaysKey('2026-12-28', 7), '2027-01-04')
})

test('optional local date time keeps all-day values date-only', () => {
  const allDay = fromOptionalLocalDateTimeInput('2027-02-14')
  const timed = fromOptionalLocalDateTimeInput('2027-02-14T18:30')
  assert.equal(toOptionalLocalDateTimeInput(allDay), '2027-02-14')
  assert.equal(toOptionalLocalDateTimeInput(timed), '2027-02-14T18:30')
  assert.equal(optionalLocalTime(timed), '18:30')
  assert.equal(optionalLocalTime(allDay), '')
  assert.equal(formatOptionalLocalDateTime(timed), '2027-02-14 18:30')
  assert.equal(formatOptionalLocalDateTime(allDay), '2027-02-14')
})
