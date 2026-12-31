import type { RecordModel } from 'pocketbase'
import { db } from './db.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import type {
  LocalComment,
  LocalEvent,
  LocalRelation,
  LocalTag,
  LocalTask,
  OutboxOperation,
  RecurrenceKind,
  RelationKind,
  TaskKind,
  TaskPriority,
  TaskResolution,
  TaskStatus,
} from './model.ts'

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

const normalizeRecurrence = (value: unknown): RecurrenceKind => {
  if (value === 'after_completion' || value === 'weekdays' || value === 'day_of_month' || value === 'yearly') {
    return value
  }
  return 'none'
}

const normalizeRelationKind = (value: unknown): RelationKind => {
  if (value === 'blocks' || value === 'follows') return value
  return 'relates_to'
}

const normalizeKind = (value: unknown): TaskKind => (value === 'event' ? 'event' : 'task')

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
    kind: normalizeKind(raw.kind),
    tags: list(raw.tags),
    available_from: str(raw.available_from),
    due_at: str(raw.due_at),
    planned_week: str(raw.planned_week),
    today_time: str(raw.today_time),
    starts_at: str(raw.starts_at),
    ends_at: str(raw.ends_at),
    reminder_at: str(raw.reminder_at),
    reminder_repeat_minutes: num(raw.reminder_repeat_minutes),
    reminder_last_sent_at: str(raw.reminder_last_sent_at),
    reminder_snoozed_until: str(raw.reminder_snoozed_until),
    recurrence_kind: normalizeRecurrence(raw.recurrence_kind),
    recurrence_interval: num(raw.recurrence_interval),
    recurrence_weekdays: list(raw.recurrence_weekdays),
    recurrence_day: num(raw.recurrence_day),
    recurrence_anchor: str(raw.recurrence_anchor),
    completed_at: str(raw.completed_at),
    deleted_at: str(raw.deleted_at),
    created: str(raw.created),
    updated: str(raw.updated),
  }
}

const normalizeTag = (record: RecordModel): LocalTag => {
  const raw = record as unknown as Record<string, unknown>
  return {
    id: str(raw.id),
    workspace: str(raw.workspace),
    name: str(raw.name),
    color: str(raw.color),
    deleted_at: str(raw.deleted_at),
  }
}

const normalizeRelation = (record: RecordModel): LocalRelation => {
  const raw = record as unknown as Record<string, unknown>
  if (raw.kind === 'blocked') {
    return {
      id: str(raw.id),
      workspace: str(raw.workspace),
      from_task: str(raw.to_task),
      to_task: str(raw.from_task),
      kind: 'blocks',
    }
  }
  return {
    id: str(raw.id),
    workspace: str(raw.workspace),
    from_task: str(raw.from_task),
    to_task: str(raw.to_task),
    kind: normalizeRelationKind(raw.kind),
  }
}

const normalizeComment = (record: RecordModel): LocalComment => {
  const raw = record as unknown as Record<string, unknown>
  return {
    id: str(raw.id),
    workspace: str(raw.workspace),
    task: str(raw.task),
    body: str(raw.body),
    author_kind: str(raw.author_kind),
    author_id: str(raw.author_id),
    author_name: str(raw.author_name),
    created: str(raw.created),
  }
}

const normalizeEvent = (record: RecordModel): LocalEvent => {
  const raw = record as unknown as Record<string, unknown>
  return {
    id: str(raw.id),
    workspace: str(raw.workspace),
    actor_kind: str(raw.actor_kind),
    actor_id: str(raw.actor_id),
    actor_name: str(raw.actor_name),
    source: str(raw.source),
    action: str(raw.action),
    entity: str(raw.entity),
    entity_id: str(raw.entity_id),
    before_json: str(raw.before_json),
    after_json: str(raw.after_json),
    created: str(raw.created),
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
  kind: task.kind || 'task',
  tags: task.tags,
  available_from: task.available_from,
  due_at: task.due_at,
  planned_week: task.planned_week || '',
  today_time: task.today_time || '',
  starts_at: task.starts_at || '',
  ends_at: task.ends_at || '',
  reminder_at: task.reminder_at,
  reminder_repeat_minutes: task.reminder_repeat_minutes,
  reminder_snoozed_until: task.reminder_snoozed_until,
  recurrence_kind: task.recurrence_kind,
  recurrence_interval: task.recurrence_interval,
  recurrence_weekdays: task.recurrence_weekdays,
  recurrence_day: task.recurrence_day,
  recurrence_anchor: task.recurrence_anchor,
  completed_at: task.completed_at || '',
  deleted_at: task.deleted_at,
})

const isStatus = (error: unknown, status: number) =>
  typeof error === 'object' && error !== null && 'status' in error && (error as { status?: number }).status === status

const sameRecord = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)

const createWithId = async (
  collection: 'tasks' | 'tags' | 'task_relations' | 'comments',
  data: { id: string } & Record<string, unknown>,
) => {
  try {
    return await pb.collection(collection).create(data)
  } catch (error) {
    if (!isStatus(error, 400)) throw error
    try {
      const existing = await pb.collection(collection).getOne(data.id)
      if (collection === 'tasks') {
        const fields: Record<string, unknown> = {}
        for (const [key, value] of Object.entries(data)) {
          if (key !== 'id' && key !== 'workspace') fields[key] = value
        }
        return await pb.collection('tasks').update(data.id, fields)
      }
      return existing
    } catch {
      throw error
    }
  }
}

const runSync = async (workspaceId: string): Promise<SyncResult> => {
  if (!pb.authStore.isValid) return { ok: false, error: 'Brak zalogowania.' }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { ok: false, error: 'Offline.' }

  try {
    let pushed = 0
    for (;;) {
      const item = await db.outbox.orderBy('seq').first()
      if (!item || item.seq === undefined) break
      const operation: OutboxOperation = item.operation
      if (item.collection === 'tasks') {
        const payload = item.payload as LocalTask
        if (operation === 'create') {
          const created = await createWithId('tasks', {
            id: payload.id,
            workspace: payload.workspace,
            ...editFields(payload),
          })
          await db.tasks.put(normalizeRemote(created))
        } else if (operation === 'update') {
          const updated = await pb.collection('tasks').update(payload.id, editFields(payload))
          await db.tasks.put(normalizeRemote(updated))
        }
      } else if (item.collection === 'tags') {
        const payload = item.payload as LocalTag
        if (operation === 'create') {
          const created = await createWithId('tags', {
            id: payload.id,
            workspace: payload.workspace,
            name: payload.name,
            color: payload.color,
            deleted_at: payload.deleted_at || '',
          })
          await db.tags.put(normalizeTag(created))
        } else if (operation === 'update') {
          const updated = await pb.collection('tags').update(payload.id, {
            name: payload.name,
            color: payload.color,
            deleted_at: payload.deleted_at || '',
          })
          await db.tags.put(normalizeTag(updated))
        }
      } else if (item.collection === 'relations') {
        const payload = item.payload as LocalRelation
        if (operation === 'create') {
          const created = await createWithId('task_relations', {
            id: payload.id,
            workspace: payload.workspace,
            from_task: payload.from_task,
            to_task: payload.to_task,
            kind: payload.kind,
          })
          await db.relations.put(normalizeRelation(created))
        } else if (operation === 'delete') {
          try {
            await pb.collection('task_relations').delete(payload.id)
          } catch (error) {
            if (!isStatus(error, 404)) throw error
          }
        }
      } else if (item.collection === 'comments') {
        const payload = item.payload as LocalComment
        if (operation === 'create') {
          const created = await createWithId('comments', {
            id: payload.id,
            workspace: payload.workspace,
            task: payload.task,
            body: payload.body,
          })
          await db.comments.put(normalizeComment(created))
        }
      }
      await db.outbox.delete(item.seq)
      pushed += 1
    }

    const remote = await pb.collection('tasks').getFullList({
      filter: `workspace = "${workspaceId}"`,
      sort: '-updated',
    })
    const remoteTags = await pb.collection('tags').getFullList({
      filter: `workspace = "${workspaceId}"`,
      sort: 'name',
    })
    const remoteRelations = await pb.collection('task_relations').getFullList({
      filter: `workspace = "${workspaceId}"`,
    })
    const remoteComments = await pb.collection('comments').getFullList({
      filter: `workspace = "${workspaceId}"`,
      sort: 'created',
    })
    const localEvents = await db.events.where('workspace').equals(workspaceId).toArray()
    const latestEventCreated = localEvents.reduce(
      (latest, event) => (event.created > latest ? event.created : latest),
      '',
    )
    const remoteEvents = await pb.collection('events').getFullList({
      filter: latestEventCreated
        ? `workspace = "${workspaceId}" && created >= "${latestEventCreated}"`
        : `workspace = "${workspaceId}"`,
      sort: '-created',
    })
    const pendingIds = new Set((await db.outbox.toArray()).map((item) => item.entityId))
    let pulled = 0
    await db.transaction(
      'rw',
      db.tasks,
      db.tags,
      db.relations,
      db.comments,
      db.events,
      async () => {
        const localTasks = new Map(
          (await db.tasks.where('workspace').equals(workspaceId).toArray()).map((task) => [task.id, task]),
        )
        for (const record of remote) {
          if (pendingIds.has(record.id)) continue
          const next = normalizeRemote(record)
          if (sameRecord(localTasks.get(next.id), next)) continue
          await db.tasks.put(next)
          pulled += 1
        }

        const remoteTagIds = new Set(remoteTags.map((record) => record.id))
        await db.tags
          .where('workspace')
          .equals(workspaceId)
          .filter((tag) => !pendingIds.has(tag.id) && !remoteTagIds.has(tag.id))
          .delete()
        const localTags = new Map(
          (await db.tags.where('workspace').equals(workspaceId).toArray()).map((tag) => [tag.id, tag]),
        )
        for (const record of remoteTags) {
          if (pendingIds.has(record.id)) continue
          const next = normalizeTag(record)
          if (sameRecord(localTags.get(next.id), next)) continue
          await db.tags.put(next)
          pulled += 1
        }

        const remoteRelationIds = new Set(remoteRelations.map((record) => record.id))
        await db.relations
          .where('workspace')
          .equals(workspaceId)
          .filter((relation) => !pendingIds.has(relation.id) && !remoteRelationIds.has(relation.id))
          .delete()
        const localRelations = new Map(
          (await db.relations.where('workspace').equals(workspaceId).toArray()).map((relation) => [
            relation.id,
            relation,
          ]),
        )
        for (const record of remoteRelations) {
          if (pendingIds.has(record.id)) continue
          const next = normalizeRelation(record)
          if (sameRecord(localRelations.get(next.id), next)) continue
          await db.relations.put(next)
          pulled += 1
        }

        const remoteCommentIds = new Set(remoteComments.map((record) => record.id))
        await db.comments
          .where('workspace')
          .equals(workspaceId)
          .filter((comment) => !pendingIds.has(comment.id) && !remoteCommentIds.has(comment.id))
          .delete()
        const localComments = new Map(
          (await db.comments.where('workspace').equals(workspaceId).toArray()).map((comment) => [
            comment.id,
            comment,
          ]),
        )
        for (const record of remoteComments) {
          if (pendingIds.has(record.id)) continue
          const next = normalizeComment(record)
          if (sameRecord(localComments.get(next.id), next)) continue
          await db.comments.put(next)
          pulled += 1
        }

        if (!latestEventCreated) {
          const remoteEventIds = new Set(remoteEvents.map((record) => record.id))
          const staleEventIds = localEvents
            .filter((event) => !remoteEventIds.has(event.id))
            .map((event) => event.id)
          if (staleEventIds.length > 0) await db.events.bulkDelete(staleEventIds)
        }
        const localEventMap = new Map(
          (await db.events.where('workspace').equals(workspaceId).toArray()).map((event) => [event.id, event]),
        )
        const changedEvents = remoteEvents
          .map((record) => normalizeEvent(record))
          .filter((event) => !sameRecord(localEventMap.get(event.id), event))
        if (changedEvents.length > 0) {
          await db.events.bulkPut(changedEvents)
          pulled += changedEvents.length
        }
      },
    )
    return { ok: true, pushed, pulled }
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}

const syncNow = (workspaceId: string): Promise<SyncResult> => {
  if (activeSync) return activeSync
  const runQueue = async () => {
    let result = await runSync(workspaceId)
    while (result.ok && (await db.outbox.count()) > 0) {
      result = await runSync(workspaceId)
    }
    return result
  }
  const run = runQueue().finally(() => {
    if (activeSync === run) activeSync = null
  })
  activeSync = run
  return run
}

export { normalizeRelation, normalizeTag, syncNow }
