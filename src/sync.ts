import type { RecordModel } from 'pocketbase'
import { db } from './db.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import type { LocalTask, TaskPriority, TaskResolution, TaskStatus } from './model.ts'

type SyncResult =
  | { ok: true; pushed: number; pulled: number }
  | { ok: false; error: string }

let activeSync: Promise<SyncResult> | null = null

const str = (value: unknown) => (typeof value === 'string' ? value : '')
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const list = (value: unknown) => (Array.isArray(value) ? value.map((item) => String(item)) : [])

const normalizeStatus = (value: unknown): TaskStatus => {
  if (value === 'in_progress' || value === 'done') return value
  return 'open'
}

const normalizeResolution = (value: unknown): TaskResolution => {
  if (value === 'completed' || value === "won't_do" || value === 'duplicate') return value
  return ''
}

const normalizePriority = (value: unknown): TaskPriority => (value === 'high' ? 'high' : 'normal')

const normalizeRemote = (record: RecordModel): LocalTask => {
  const raw = record as unknown as Record<string, unknown>
  return {
    id: str(raw.id),
    workspace: str(raw.workspace),
    title: str(raw.title),
    description: str(raw.description),
    status: normalizeStatus(raw.status),
    resolution: normalizeResolution(raw.resolution),
    inbox: raw.inbox === true,
    in_today: raw.in_today === true,
    priority: normalizePriority(raw.priority),
    tags: list(raw.tags),
    available_from: str(raw.available_from),
    due_at: str(raw.due_at),
    reminder_at: str(raw.reminder_at),
    reminder_repeat_minutes: num(raw.reminder_repeat_minutes),
    recurrence_kind: str(raw.recurrence_kind) || 'none',
    recurrence_interval: num(raw.recurrence_interval),
    recurrence_weekdays: list(raw.recurrence_weekdays),
    recurrence_day: num(raw.recurrence_day),
    recurrence_anchor: str(raw.recurrence_anchor),
    deleted_at: str(raw.deleted_at),
    created: str(raw.created),
    updated: str(raw.updated),
  }
}

const editFields = (task: LocalTask) => ({
  title: task.title,
  description: task.description,
  status: task.status,
  resolution: task.resolution,
  inbox: task.inbox,
  in_today: task.in_today,
  priority: task.priority,
  deleted_at: task.deleted_at,
})

const isStatus = (error: unknown, status: number) =>
  typeof error === 'object' && error !== null && 'status' in error && (error as { status?: number }).status === status

const runSync = async (workspaceId: string): Promise<SyncResult> => {
  if (!pb.authStore.isValid) return { ok: false, error: 'Brak zalogowania.' }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { ok: false, error: 'Offline.' }

  try {
    const tasks = pb.collection('tasks')
    let pushed = 0
    for (;;) {
      const item = await db.outbox.orderBy('seq').first()
      if (!item || item.seq === undefined) break
      const payload = item.payload
      if (item.operation === 'create') {
        try {
          const created = await tasks.create({
            id: payload.id,
            workspace: payload.workspace,
            ...editFields(payload),
          })
          await db.tasks.put(normalizeRemote(created))
        } catch (error) {
          if (!isStatus(error, 400)) throw error
          let existing: RecordModel | null = null
          try {
            existing = await tasks.getOne(payload.id)
          } catch {
            existing = null
          }
          if (!existing) throw error
          await db.tasks.put(normalizeRemote(existing))
        }
      } else {
        const updated = await tasks.update(payload.id, editFields(payload))
        await db.tasks.put(normalizeRemote(updated))
      }
      await db.outbox.delete(item.seq)
      pushed += 1
    }

    const remote = await tasks.getFullList({
      filter: `workspace = "${workspaceId}"`,
      sort: '-updated',
    })
    const pendingIds = new Set((await db.outbox.toArray()).map((item) => item.taskId))
    let pulled = 0
    await db.transaction('rw', db.tasks, async () => {
      for (const record of remote) {
        if (pendingIds.has(record.id)) continue
        await db.tasks.put(normalizeRemote(record))
        pulled += 1
      }
    })
    return { ok: true, pushed, pulled }
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}

const syncNow = (workspaceId: string): Promise<SyncResult> => {
  if (activeSync) return activeSync
  activeSync = runSync(workspaceId).finally(() => {
    activeSync = null
  })
  return activeSync
}

export { normalizeRemote, syncNow }
