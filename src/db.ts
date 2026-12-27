import Dexie, { type Table } from 'dexie'
import type {
  LocalComment,
  LocalEvent,
  LocalRelation,
  LocalTag,
  LocalTask,
  OutboxItem,
} from './model.ts'

type LegacyOutboxItem = {
  seq?: number
  taskId?: string
  collection?: string
  entityId?: string
  operation: string
  payload: unknown
  createdAt: string
}

class TasksDatabase extends Dexie {
  tasks!: Table<LocalTask, string>
  tags!: Table<LocalTag, string>
  relations!: Table<LocalRelation, string>
  comments!: Table<LocalComment, string>
  events!: Table<LocalEvent, string>
  outbox!: Table<OutboxItem, number>

  constructor() {
    super('03-tasks')
    this.version(1).stores({
      tasks: 'id, workspace, inbox, status, deleted_at, updated',
      outbox: '++seq, taskId, operation',
    })
    this.version(2).stores({
      tasks: 'id, workspace, inbox, status, deleted_at, updated',
      tags: 'id, workspace, name',
      relations: 'id, workspace, from_task, to_task',
      outbox: '++seq, taskId, operation',
    })
    this.version(3)
      .stores({
        tasks: 'id, workspace, inbox, status, deleted_at, updated',
        tags: 'id, workspace, name',
        relations: 'id, workspace, from_task, to_task',
        comments: 'id, workspace, task, created',
        events: 'id, workspace, entity, entity_id, created',
        outbox: '++seq, collection, entityId, operation',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<LegacyOutboxItem>('outbox')
          .toCollection()
          .modify((item) => {
            if (!item.collection) item.collection = 'tasks'
            if (!item.entityId && item.taskId) item.entityId = item.taskId
            delete item.taskId
          })
      })
    this.version(4)
      .stores({
        tasks: 'id, workspace, inbox, status, deleted_at, updated',
        tags: 'id, workspace, name',
        relations: 'id, workspace, from_task, to_task',
        comments: 'id, workspace, task, created',
        events: 'id, workspace, entity, entity_id, created',
        outbox: '++seq, collection, entityId, operation',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<LocalTask>('tasks')
          .toCollection()
          .modify((task) => {
            if (typeof task.completed_at !== 'string') task.completed_at = ''
          })
      })
    this.version(5)
      .stores({
        tasks: 'id, workspace, inbox, status, deleted_at, updated',
        tags: 'id, workspace, name',
        relations: 'id, workspace, from_task, to_task',
        comments: 'id, workspace, task, created',
        events: 'id, workspace, entity, entity_id, created',
        outbox: '++seq, collection, entityId, operation',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<LocalTask>('tasks')
          .toCollection()
          .modify((task) => {
            if (task.kind !== 'event') task.kind = 'task'
          })
      })
    this.version(6)
      .stores({
        tasks: 'id, workspace, inbox, status, deleted_at, updated',
        tags: 'id, workspace, name',
        relations: 'id, workspace, from_task, to_task',
        comments: 'id, workspace, task, created',
        events: 'id, workspace, entity, entity_id, created',
        outbox: '++seq, collection, entityId, operation',
      })
      .upgrade(async (transaction) => {
        const swapLegacyBlocked = (relation: Record<string, unknown>) => {
          if (relation.kind !== 'blocked') return
          const fromTask = relation.from_task
          relation.from_task = relation.to_task
          relation.to_task = fromTask
          relation.kind = 'blocks'
        }
        await transaction
          .table<Record<string, unknown>>('relations')
          .toCollection()
          .modify((relation) => swapLegacyBlocked(relation))
        await transaction
          .table<OutboxItem>('outbox')
          .toCollection()
          .modify((item) => {
            if (item.collection !== 'relations' || !item.payload || typeof item.payload !== 'object') return
            swapLegacyBlocked(item.payload as Record<string, unknown>)
          })
      })
    this.version(7)
      .stores({
        tasks: 'id, workspace, inbox, status, deleted_at, updated',
        tags: 'id, workspace, name',
        relations: 'id, workspace, from_task, to_task',
        comments: 'id, workspace, task, created',
        events: 'id, workspace, entity, entity_id, created',
        outbox: '++seq, collection, entityId, operation',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<LocalTag>('tags')
          .toCollection()
          .modify((tag) => {
            if (typeof tag.deleted_at !== 'string') tag.deleted_at = ''
          })
      })
  }
}

const db = new TasksDatabase()

export { db }
