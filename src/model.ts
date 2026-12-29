export type TaskStatus = 'open' | 'in_progress' | 'done'
export type TaskPriority = 'normal' | 'high'
export type TaskKind = 'task' | 'event'
export type TaskResolution = '' | 'completed' | "won't_do" | 'duplicate'
export type RecurrenceKind = 'none' | 'after_completion' | 'weekdays' | 'day_of_month' | 'yearly'
export type RelationKind = 'relates_to' | 'blocks' | 'follows'
export type RelationChoice = 'relates_to' | 'blocked_by' | 'blocks' | 'follows' | 'followed_by'
export type OutboxCollection = 'tasks' | 'tags' | 'relations' | 'comments'
export type OutboxOperation = 'create' | 'update' | 'delete'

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
  kind: 'task' | 'event'
  tags: string[]
  available_from: string
  due_at: string
  planned_week: string
  today_time: string
  starts_at: string
  ends_at: string
  reminder_at: string
  reminder_repeat_minutes: number
  reminder_last_sent_at: string
  reminder_snoozed_until: string
  recurrence_kind: RecurrenceKind
  recurrence_interval: number
  recurrence_weekdays: string[]
  recurrence_day: number
  recurrence_anchor: string
  completed_at: string
  deleted_at: string
  created: string
  updated: string
}

export type LocalTag = {
  id: string
  workspace: string
  name: string
  color: string
  deleted_at: string
}

export type LocalRelation = {
  id: string
  workspace: string
  from_task: string
  to_task: string
  kind: RelationKind
}

export type LocalComment = {
  id: string
  workspace: string
  task: string
  body: string
  author_kind: string
  author_id: string
  author_name: string
  created: string
}

export type LocalEvent = {
  id: string
  workspace: string
  actor_kind: string
  actor_id: string
  actor_name: string
  source: string
  action: string
  entity: string
  entity_id: string
  before_json: string
  after_json: string
  created: string
}

export type OutboxItem = {
  seq?: number
  collection: OutboxCollection
  entityId: string
  operation: OutboxOperation
  payload: LocalTask | LocalTag | LocalRelation | LocalComment
  createdAt: string
}
