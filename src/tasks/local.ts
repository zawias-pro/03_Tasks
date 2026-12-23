import { db } from '../db.ts'
import { createId } from '../lib/id.ts'
import type { LocalTask } from '../model.ts'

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

const enqueue = async (task: LocalTask, operation: 'create' | 'update') => {
  const pendingCreate = await db.outbox
    .where('taskId')
    .equals(task.id)
    .filter((item) => item.operation === 'create')
    .first()
  if (pendingCreate) {
    await db.outbox.update(pendingCreate.seq!, { payload: task, createdAt: nowIso() })
    return
  }
  if (operation === 'update') {
    const pendingUpdate = await db.outbox
      .where('taskId')
      .equals(task.id)
      .filter((item) => item.operation === 'update')
      .first()
    if (pendingUpdate) {
      await db.outbox.update(pendingUpdate.seq!, { payload: task, createdAt: nowIso() })
      return
    }
  }
  await db.outbox.add({
    taskId: task.id,
    operation,
    payload: task,
    createdAt: nowIso(),
  })
}

const createTask = async (workspace: string, title: string) => {
  const task = newTask(workspace, title)
  await db.transaction('rw', db.tasks, db.outbox, async () => {
    await db.tasks.add(task)
    await enqueue(task, 'create')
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
    await enqueue(updated, 'update')
  })
  if (!updated) throw new Error('Nie udało się zapisać zadania.')
  return updated
}

const softDeleteTask = (id: string) => updateTask(id, { deleted_at: nowIso() })
const restoreTask = (id: string) => updateTask(id, { deleted_at: '' })

export { createTask, restoreTask, softDeleteTask, updateTask }
