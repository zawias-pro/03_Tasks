import assert from 'node:assert/strict'
import test from 'node:test'
import { sidebarWeekKeys, taskOverlapsWeek, taskWeekOccurrence } from '../src/tasks/weeks.ts'

const localMidnight = (dateKey) => new Date(`${dateKey}T00:00:00`).toISOString()

const baseTask = {
  id: 'task-1',
  workspace: 'ws',
  title: 'Test',
  description: '',
  status: 'open',
  resolution: '',
  inbox: false,
  in_today: false,
  priority: 'normal',
  kind: 'task',
  tags: [],
  available_from: '',
  due_at: '',
  planned_week: '',
  today_time: '',
  starts_at: '',
  ends_at: '',
  reminder_at: '',
  reminder_repeat_minutes: 0,
  reminder_last_sent_at: '',
  reminder_snoozed_until: '',
  recurrence_kind: 'none',
  recurrence_interval: 0,
  recurrence_weekdays: [],
  recurrence_day: 0,
  recurrence_anchor: '',
  completed_at: '',
  deleted_at: '',
  created: '2027-01-01T00:00:00.000Z',
  updated: '2027-01-01T00:00:00.000Z',
}

const task = (overrides = {}) => ({ ...baseTask, ...overrides })

test('task schedule ranges overlap every matching week', () => {
  const longTask = task({
    available_from: localMidnight('2027-01-05'),
    due_at: localMidnight('2027-02-05'),
  })
  assert.equal(taskOverlapsWeek(longTask, '2027-01-04'), true)
  assert.equal(taskOverlapsWeek(longTask, '2027-01-18'), true)
  assert.equal(taskOverlapsWeek(longTask, '2027-02-01'), true)
  assert.equal(taskOverlapsWeek(longTask, '2026-12-28'), false)
  assert.equal(taskOverlapsWeek(longTask, '2027-02-08'), false)
  assert.equal(taskWeekOccurrence(longTask, '2027-01-18'), 'auto')

  const dueOnly = task({ due_at: localMidnight('2027-01-13') })
  assert.equal(taskWeekOccurrence(dueOnly, '2027-01-11'), 'auto')
  assert.equal(taskWeekOccurrence(dueOnly, '2027-01-18'), null)
})

test('events use start and end dates for week membership', () => {
  const event = task({
    kind: 'event',
    starts_at: localMidnight('2027-01-14'),
    ends_at: localMidnight('2027-01-16'),
  })
  assert.equal(taskWeekOccurrence(event, '2027-01-11'), 'auto')
  assert.equal(taskWeekOccurrence(event, '2027-01-18'), null)
})

test('manual week assignment wins over automatic schedule membership', () => {
  const manual = task({
    planned_week: '2027-01-11',
    available_from: localMidnight('2027-01-12'),
    due_at: localMidnight('2027-01-14'),
  })
  assert.equal(taskWeekOccurrence(manual, '2027-01-11'), 'manual')
  assert.equal(taskWeekOccurrence(task({ deleted_at: '2027-01-01T00:00:00.000Z', planned_week: '2027-01-11' }), '2027-01-11'), null)
})

test('sidebar weeks include past open weeks, current week, three future weeks and skip done past weeks', () => {
  const tasks = [
    task({ id: 'past-open', planned_week: '2026-12-21' }),
    task({ id: 'past-done', planned_week: '2026-12-14', status: 'done' }),
    task({
      id: 'range',
      available_from: localMidnight('2027-01-05'),
      due_at: localMidnight('2027-02-05'),
    }),
  ]
  assert.deepEqual(sidebarWeekKeys(tasks, '2027-01-11'), [
    '2026-12-21',
    '2027-01-04',
    '2027-01-11',
    '2027-01-18',
    '2027-01-25',
    '2027-02-01',
  ])
})

test('single schedule endpoints and invalid ranges', () => {
  const availableOnly = task({ available_from: localMidnight('2027-01-05') })
  assert.equal(taskWeekOccurrence(availableOnly, '2027-01-04'), 'auto')
  assert.equal(taskWeekOccurrence(availableOnly, '2027-01-11'), null)

  const eventStartOnly = task({ kind: 'event', starts_at: localMidnight('2027-01-14') })
  assert.equal(taskWeekOccurrence(eventStartOnly, '2027-01-11'), 'auto')

  const eventEndOnly = task({ kind: 'event', ends_at: localMidnight('2027-01-16') })
  assert.equal(taskWeekOccurrence(eventEndOnly, '2027-01-11'), null)

  const inverted = task({
    available_from: localMidnight('2027-01-20'),
    due_at: localMidnight('2027-01-05'),
  })
  assert.equal(taskWeekOccurrence(inverted, '2027-01-18'), null)
})

test('sidebar includes manually planned future weeks and ignores events for week entries', () => {
  const tasks = [
    task({ id: 'far-future', planned_week: '2027-03-15' }),
    task({ id: 'old-event', kind: 'event', starts_at: localMidnight('2026-11-10') }),
  ]
  const keys = sidebarWeekKeys(tasks, '2027-01-11')
  assert.equal(keys.includes('2027-03-15'), true)
  assert.equal(keys.includes('2026-11-09'), false)
  assert.deepEqual(keys.slice(0, 4), ['2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01'])
})

test('very long schedule keeps recent past weeks under the cap', () => {
  const tasks = [
    task({
      id: 'very-long',
      available_from: localMidnight('2010-01-04'),
      due_at: localMidnight('2027-01-04'),
    }),
  ]
  const keys = sidebarWeekKeys(tasks, '2027-01-11')
  assert.equal(keys.includes('2027-01-04'), true)
  assert.ok(keys.length <= 526, `unexpected week count ${keys.length}`)
})
