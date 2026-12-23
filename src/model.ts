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

export type OutboxItem = {
  seq?: number
  taskId: string
  operation: 'create' | 'update'
  payload: LocalTask
  createdAt: string
}
