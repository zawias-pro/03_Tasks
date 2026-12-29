import assert from 'node:assert/strict'
import test from 'node:test'
import { formatCadenceSchedule, nextCadenceSchedule } from '../src/tasks/cadence.ts'

const base = {
  recurrenceKind: 'none',
  recurrenceInterval: 0,
  recurrenceWeekdays: [],
  recurrenceDay: 0,
  recurrenceAnchor: '',
  availableFrom: '',
  dueAt: '',
  reminderAt: '',
  reminderRepeatMinutes: 0,
}

test('none recurrence has no next task', () => {
  assert.equal(nextCadenceSchedule({ ...base }, '2026-01-10'), null)
})

test('after completion shifts start, deadline and reminder from the source schedule', () => {
  const preview = nextCadenceSchedule(
    {
      ...base,
      recurrenceKind: 'after_completion',
      recurrenceInterval: 7,
      availableFrom: '2026-01-01',
      dueAt: '2026-01-05',
      reminderAt: '2026-01-04T09:00',
      reminderRepeatMinutes: 30,
    },
    '2026-01-10',
  )
  assert.deepEqual(preview, {
    kind: 'task',
    availableFrom: '2026-01-17',
    dueAt: '2026-01-21',
    startsAt: '',
    endsAt: '',
    reminderAt: '2026-01-20T09:00',
    reminderRepeatMinutes: 30,
  })
})

test('after completion without schedule fields creates only a start date', () => {
  const preview = nextCadenceSchedule(
    { ...base, recurrenceKind: 'after_completion', recurrenceInterval: 3 },
    '2026-01-10',
  )
  assert.deepEqual(preview, {
    kind: 'task',
    availableFrom: '2026-01-13',
    dueAt: '',
    startsAt: '',
    endsAt: '',
    reminderAt: '',
    reminderRepeatMinutes: 0,
  })
})

test('weekdays skip to the next selected weekday after completion or future deadline', () => {
  const fromCompletion = nextCadenceSchedule(
    { ...base, recurrenceKind: 'weekdays', recurrenceWeekdays: ['mon', 'wed', 'fri'] },
    '2026-01-10',
  )
  assert.equal(fromCompletion?.availableFrom, '2026-01-12')

  const afterDeadline = nextCadenceSchedule(
    { ...base, recurrenceKind: 'weekdays', recurrenceWeekdays: ['mon'], dueAt: '2026-01-16' },
    '2026-01-10',
  )
  assert.equal(afterDeadline?.availableFrom, '2026-01-19')
  assert.equal(afterDeadline?.dueAt, '2026-01-19')
})

test('day of month clamps short months and respects the source deadline', () => {
  const preview = nextCadenceSchedule(
    {
      ...base,
      recurrenceKind: 'day_of_month',
      recurrenceDay: 31,
      availableFrom: '2026-01-31',
      dueAt: '2026-01-31',
    },
    '2026-01-31',
  )
  assert.equal(preview?.availableFrom, '2026-02-28')
  assert.equal(preview?.dueAt, '2026-02-28')
})

test('yearly anchor can land this year without a deadline and next year after the current one', () => {
  const thisYear = nextCadenceSchedule(
    { ...base, recurrenceKind: 'yearly', recurrenceAnchor: '04-30' },
    '2026-01-10',
  )
  assert.equal(thisYear?.availableFrom, '2026-04-30')

  const nextYear = nextCadenceSchedule(
    { ...base, recurrenceKind: 'yearly', recurrenceAnchor: '04-30', dueAt: '2026-04-30' },
    '2026-01-10',
  )
  assert.equal(nextYear?.availableFrom, '2027-04-30')
  assert.equal(nextYear?.dueAt, '2027-04-30')
})

test('reminder defaults to a 30 minute repeat and preview formats all schedule fields', () => {
  const preview = nextCadenceSchedule(
    { ...base, recurrenceKind: 'after_completion', recurrenceInterval: 1, reminderAt: '2026-01-10T08:15' },
    '2026-01-10',
  )
  assert.equal(preview?.reminderRepeatMinutes, 30)
  assert.equal(preview?.reminderAt, '2026-01-11T08:15')
  assert.equal(
    formatCadenceSchedule(preview),
    'Od: 2026-01-11\nDeadline: brak\nPrzypomnienie: 2026-01-11 08:15 (co 30 min)',
  )
})

test('event cadence shifts start and end preserving optional local times', () => {
  const preview = nextCadenceSchedule(
    {
      ...base,
      kind: 'event',
      recurrenceKind: 'after_completion',
      recurrenceInterval: 7,
      startsAt: '2026-01-10T18:00',
      endsAt: '2026-01-12T20:30',
    },
    '2026-01-10',
  )
  assert.deepEqual(preview, {
    kind: 'event',
    availableFrom: '',
    dueAt: '',
    startsAt: '2026-01-17T18:00',
    endsAt: '2026-01-19T20:30',
    reminderAt: '',
    reminderRepeatMinutes: 0,
  })
  assert.equal(
    formatCadenceSchedule(preview),
    'Początek: 2026-01-17 18:00\nKoniec: 2026-01-19 20:30\nPrzypomnienie: brak',
  )
})

test('all-day event cadence stays date-only', () => {
  const preview = nextCadenceSchedule(
    {
      ...base,
      kind: 'event',
      recurrenceKind: 'after_completion',
      recurrenceInterval: 1,
      startsAt: '2026-01-10',
    },
    '2026-01-10',
  )
  assert.equal(preview?.startsAt, '2026-01-11')
  assert.equal(preview?.endsAt, '')
})
