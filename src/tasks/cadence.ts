import { localDateKey, toLocalDateTimeInput } from '../lib/dates.ts'
import type { LocalTask, RecurrenceKind } from '../model.ts'

type CadenceScheduleInput = {
  recurrenceKind: RecurrenceKind
  recurrenceInterval: number
  recurrenceWeekdays: string[]
  recurrenceDay: number
  recurrenceAnchor: string
  availableFrom: string
  dueAt: string
  reminderAt: string
  reminderRepeatMinutes: number
}

type CadencePreview = {
  availableFrom: string
  dueAt: string
  reminderAt: string
  reminderRepeatMinutes: number
}

const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/
const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const keyToUtc = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

const utcToKey = (value: number) => new Date(value).toISOString().slice(0, 10)

const addDays = (key: string, days: number) => utcToKey(keyToUtc(key) + days * 86400000)

const daysBetween = (from: string, to: string) => Math.round((keyToUtc(to) - keyToUtc(from)) / 86400000)

const weekdayOf = (key: string) => weekdays[new Date(keyToUtc(key)).getUTCDay()]

const daysInMonth = (year: number, monthIndex: number) => new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()

const laterKey = (left: string, right: string) => (left > right ? left : right)

const nextCadenceSchedule = (input: CadenceScheduleInput, completedDateKey: string): CadencePreview | null => {
  if (input.recurrenceKind === 'none' || !dateKeyPattern.test(completedDateKey)) return null
  const sourceStart = dateKeyPattern.test(input.availableFrom) ? input.availableFrom : ''
  const sourceDeadline = dateKeyPattern.test(input.dueAt) ? input.dueAt : ''
  const baseKey = laterKey(completedDateKey, sourceDeadline)
  let nextStart = ''

  if (input.recurrenceKind === 'after_completion') {
    const interval = input.recurrenceInterval > 0 ? Math.floor(input.recurrenceInterval) : 1
    nextStart = addDays(completedDateKey, interval)
  } else if (input.recurrenceKind === 'weekdays') {
    const wanted = input.recurrenceWeekdays.filter((item) => weekdays.includes(item))
    if (wanted.length > 0) {
      for (let offset = 1; offset <= 7; offset += 1) {
        const candidate = addDays(baseKey, offset)
        if (wanted.includes(weekdayOf(candidate))) {
          nextStart = candidate
          break
        }
      }
    }
    if (!nextStart) nextStart = addDays(baseKey, 7)
  } else if (input.recurrenceKind === 'day_of_month') {
    const day = Math.min(31, input.recurrenceDay > 0 ? Math.floor(input.recurrenceDay) : 1)
    const baseDate = new Date(keyToUtc(baseKey))
    let year = baseDate.getUTCFullYear()
    let month = baseDate.getUTCMonth()
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const candidate = utcToKey(Date.UTC(year, month, Math.min(day, daysInMonth(year, month))))
      if (candidate > baseKey) {
        nextStart = candidate
        break
      }
      month += 1
      if (month > 11) {
        month = 0
        year += 1
      }
    }
  } else if (input.recurrenceKind === 'yearly') {
    const match = /^(\d{2})-(\d{2})$/.exec(input.recurrenceAnchor)
    let month = match ? Number(match[1]) : 1
    let day = match ? Number(match[2]) : 1
    if (month < 1 || month > 12) month = 1
    if (day < 1 || day > 31) day = 1
    let year = new Date(keyToUtc(baseKey)).getUTCFullYear()
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const monthIndex = month - 1
      const candidate = utcToKey(Date.UTC(year, monthIndex, Math.min(day, daysInMonth(year, monthIndex))))
      if (candidate > baseKey) {
        nextStart = candidate
        break
      }
      year += 1
    }
  }

  if (!nextStart) return null
  const anchor = sourceStart || sourceDeadline || completedDateKey
  const nextDeadline = sourceDeadline ? addDays(nextStart, daysBetween(anchor, sourceDeadline)) : ''
  let nextReminder = ''
  let nextRepeat = 0
  const reminderDate = input.reminderAt.slice(0, 10)
  const reminderTime = input.reminderAt.slice(11, 16)
  if (dateKeyPattern.test(reminderDate) && /^\d{2}:\d{2}$/.test(reminderTime)) {
    const reminderOffset = daysBetween(anchor, reminderDate)
    nextReminder = `${addDays(nextStart, reminderOffset)}T${reminderTime}`
    nextRepeat = input.reminderRepeatMinutes > 0 ? Math.floor(input.reminderRepeatMinutes) : 30
  }
  return {
    availableFrom: nextStart,
    dueAt: nextDeadline,
    reminderAt: nextReminder,
    reminderRepeatMinutes: nextRepeat,
  }
}

const cadenceInputFromTask = (task: LocalTask): CadenceScheduleInput => ({
  recurrenceKind: task.recurrence_kind ?? 'none',
  recurrenceInterval: task.recurrence_interval,
  recurrenceWeekdays: task.recurrence_weekdays ?? [],
  recurrenceDay: task.recurrence_day,
  recurrenceAnchor: task.recurrence_anchor ?? '',
  availableFrom: localDateKey(task.available_from),
  dueAt: localDateKey(task.due_at),
  reminderAt: toLocalDateTimeInput(task.reminder_at),
  reminderRepeatMinutes: task.reminder_repeat_minutes,
})

const formatCadenceSchedule = (preview: CadencePreview | null) => {
  if (!preview) return 'Kadencja nie utworzy następnego zadania.'
  const reminder = preview.reminderAt
    ? `${preview.reminderAt.replace('T', ' ')} (co ${preview.reminderRepeatMinutes} min)`
    : 'brak'
  return [
    `Od: ${preview.availableFrom || 'brak'}`,
    `Deadline: ${preview.dueAt || 'brak'}`,
    `Przypomnienie: ${reminder}`,
  ].join('\n')
}

export { cadenceInputFromTask, formatCadenceSchedule, nextCadenceSchedule }
export type { CadencePreview, CadenceScheduleInput }
