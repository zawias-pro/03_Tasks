import { db } from '../db.ts'
import { createId } from '../lib/id.ts'
import type { LocalTask } from '../model.ts'
import { enqueue } from '../outbox.ts'

const nowIso = () => new Date().toISOString()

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
    tags: [],
    available_from: '',
    due_at: '',
    reminder_at: '',
    reminder_repeat_minutes: 0,
    reminder_last_sent_at: '',
    reminder_snoozed_until: '',
    recurrence_kind: 'none',
    recurrence_interval: 0,
    recurrence_weekdays: [],
    recurrence_day: 0,
    recurrence_anchor: '',
    deleted_at: '',
    created: now,
    updated: now,
  }
}

const createTask = async (workspace: string, title: string, overrides: Partial<LocalTask> = {}) => {
  const task = { ...newTask(workspace, title), ...overrides }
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
    updated = { ...current, ...changes, updated: nowIso() }
    await db.tasks.put(updated)
    await enqueue('tasks', 'update', updated.id, updated)
  })
  if (!updated) throw new Error('Nie udało się zapisać zadania.')
  return updated
}

const softDeleteTask = (id: string) => updateTask(id, { deleted_at: nowIso() })
const restoreTask = (id: string) => updateTask(id, { deleted_at: '' })

export { createTask, restoreTask, softDeleteTask, updateTask }
