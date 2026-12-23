export type TaskStatus = 'open' | 'in_progress' | 'done'
export type TaskPriority = 'normal' | 'high'
export type TaskResolution = '' | 'completed' | "won't_do" | 'duplicate'

export type LocalTask = {
  id: string
  workspace: string
  title: string
  description: string
  status: TaskStatus
  resolution: TaskResolution
  inbox: boolean
  in_today: boolean
  priority: TaskPriority
  tags: string[]
  available_from: string
  due_at: string
  reminder_at: string
  reminder_repeat_minutes: number
  recurrence_kind: string
  recurrence_interval: number
  recurrence_weekdays: string[]
  recurrence_day: number
  recurrence_anchor: string
  deleted_at: string
  created: string
  updated: string
}

export type RelationKind = 'relates_to' | 'follows' | 'blocked'

export type LocalTag = {
  id: string
  workspace: string
  name: string
  color: string
}

export type LocalRelation = {
  id: string
  workspace: string
  from_task: string
  to_task: string
  kind: RelationKind
}

export type OutboxItem = {
  seq?: number
  taskId: string
  operation: 'create' | 'update'
  payload: LocalTask
  createdAt: string
}
