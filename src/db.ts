import Dexie, { type Table } from 'dexie'
import type { LocalRelation, LocalTag, LocalTask, OutboxItem } from './model.ts'

class TasksDatabase extends Dexie {
  tasks!: Table<LocalTask, string>
  tags!: Table<LocalTag, string>
  relations!: Table<LocalRelation, string>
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
  }
}

const db = new TasksDatabase()

export { db }
