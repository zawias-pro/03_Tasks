import { db } from '../db.ts'
import { isMondayKey, localDateKey, weekEndKey, weekStartKey } from '../lib/dates.ts'
import { createId } from '../lib/id.ts'
import type { LocalTask } from '../model.ts'
import { enqueue } from '../outbox.ts'

const nowIso = () => new Date().toISOString()

const validatePlanning = (task: LocalTask) => {
  if (task.kind === 'event') return
  if (task.planned_week && !isMondayKey(task.planned_week)) {
    throw new Error('Tydzień planu musi być datą poniedziałku w formacie RRRR-MM-DD.')
  }
  if (task.planned_week && task.available_from) {
    const availableDate = localDateKey(task.available_from)
    if (availableDate && weekEndKey(task.planned_week) < availableDate) {
      throw new Error('Nie można zaplanować tygodnia kończącego się przed datą Od.')
    }
  }
  if (task.today_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(task.today_time)) {
    throw new Error('Godzina Today musi mieć format HH:MM.')
  }
}

const newTask = (workspace: string, title: string): LocalTask => {
  const now = nowIso()
  return {
    id: createId(),
    workspace,
    title: title.trim(),
    description: '',
    status: 'open',
    resolution: '',
    inbox: true,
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
    created: now,
    updated: now,
  }
}

const createTask = async (workspace: string, title: string, overrides: Partial<LocalTask> = {}) => {
  const task = { ...newTask(workspace, title), ...overrides }
  validatePlanning(task)
  await db.transaction('rw', db.tasks, db.outbox, async () => {
    await db.tasks.add(task)
    await enqueue('tasks', 'create', task.id, task)
  })
  return task
}

const updateTask = async (id: string, changes: Partial<LocalTask>) => {
  let updated: LocalTask | undefined
  await db.transaction('rw', db.tasks, db.outbox, async () => {
    const current = await db.tasks.get(id)
    if (!current) throw new Error('Zadanie nie istnieje lokalnie.')
    const stamp = nowIso()
    const nextChanges: Partial<LocalTask> = { ...changes }
    if (changes.status !== undefined) {
      if (changes.status === 'done' && current.status !== 'done') nextChanges.completed_at = stamp
      else if (changes.status !== 'done') nextChanges.completed_at = ''
    }
    if (
      changes.in_today === true &&
      !current.in_today &&
      (changes.kind ?? current.kind ?? 'task') !== 'event' &&
      !current.planned_week &&
      !changes.planned_week
    ) {
      const week = weekStartKey(localDateKey(new Date()))
      const available = localDateKey(changes.available_from ?? current.available_from)
      if (!available || weekEndKey(week) >= available) nextChanges.planned_week = week
    }
    if (changes.reminder_at !== undefined) {
      if (changes.reminder_at !== current.reminder_at) {
        nextChanges.reminder_last_sent_at = ''
        nextChanges.reminder_snoozed_until = ''
      }
      if (!changes.reminder_at) nextChanges.reminder_repeat_minutes = 0
      else if (!(Number(changes.reminder_repeat_minutes) > 0)) nextChanges.reminder_repeat_minutes = 30
    }
    updated = { ...current, ...nextChanges, updated: stamp }
    validatePlanning(updated)
    await db.tasks.put(updated)
    await enqueue('tasks', 'update', updated.id, updated)
  })
  if (!updated) throw new Error('Nie udało się zapisać zadania.')
  return updated
}

const softDeleteTask = (id: string) => updateTask(id, { deleted_at: nowIso() })
const restoreTask = (id: string) => updateTask(id, { deleted_at: '' })

export { createTask, restoreTask, softDeleteTask, updateTask }
