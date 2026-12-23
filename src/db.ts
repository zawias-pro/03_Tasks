import Dexie, { type Table } from 'dexie'
import type { LocalTask, OutboxItem } from './model.ts'

class TasksDatabase extends Dexie {
  tasks!: Table<LocalTask, string>
  outbox!: Table<OutboxItem, number>

  constructor() {
    super('03-tasks')
    this.version(1).stores({
      tasks: 'id, workspace, inbox, status, deleted_at, updated',
      outbox: '++seq, taskId, operation',
    })
  }
}

const db = new TasksDatabase()

export { db }
