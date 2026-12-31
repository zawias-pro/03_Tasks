import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  formatLocalDate,
  formatLocalDateTime,
  formatOptionalLocalDateTime,
  addDaysKey,
  formatWeekRange,
  fromOptionalLocalDateTimeInput,
  localDateKey,
  toLocalDateTimeInput,
  toOptionalLocalDateTimeInput,
  weekEndKey,
  weekStartKey,
} from '../lib/dates.ts'
import { errorMessage } from '../lib/errors.ts'
import type {
  LocalComment,
  LocalEvent,
  LocalRelation,
  LocalTag,
  LocalTask,
  RecurrenceKind,
  RelationChoice,
  TaskKind,
  TaskPriority,
  TaskResolution,
  TaskStatus,
} from '../model.ts'
import { statusDot, statusLabel, tagTone } from '../ui.ts'
import { formatCadenceSchedule, nextCadenceSchedule } from './cadence.ts'
import { DatePicker } from './DatePicker.tsx'
import { relationChoices } from './relationKinds.ts'

type Props = {
  task: LocalTask
  allTags: LocalTag[]
  relations: LocalRelation[]
  allTasks: LocalTask[]
  comments: LocalComment[]
  events: LocalEvent[]
  onClose: () => void
  onSave: (id: string, changes: Partial<LocalTask>) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onRestore: (id: string) => Promise<void>
  onCreateTag: (name: string) => Promise<LocalTag>
  onCreateRelation: (fromTask: string, toTask: string, kind: RelationChoice) => Promise<void>
  onDeleteRelation: (id: string) => Promise<void>
  onCreateFollowUp: (task: LocalTask, title: string) => Promise<LocalTask>
  onCreateComment: (taskId: string, body: string) => Promise<void>
  onOpenTask: (id: string, revealInInbox?: boolean) => void
}

type DetailField =
  | 'title'
  | 'description'
  | 'status'
  | 'resolution'
  | 'priority'
  | 'kind'
  | 'dueAt'
  | 'availableFrom'
  | 'plannedWeek'
  | 'todayTime'
  | 'startsAt'
  | 'endsAt'
  | 'reminderAt'
  | 'reminderRepeat'
  | 'cadence'

type Draft = {
  title: string
  description: string
  status: TaskStatus
  resolution: TaskResolution
  priority: TaskPriority
  kind: TaskKind
  inbox: boolean
  inToday: boolean
  tags: string[]
  availableFrom: string
  dueAt: string
  plannedWeek: string
  todayTime: string
  startsAt: string
  endsAt: string
  reminderAt: string
  reminderRepeat: string
  recurrenceKind: RecurrenceKind
  recurrenceInterval: string
  recurrenceWeekdays: string[]
  recurrenceDay: string
  recurrenceAnchor: string
}

const fieldClass =
  'w-full min-w-0 max-w-full rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15'
const inlineFieldClass =
  'min-w-0 flex-1 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-right text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15'
const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted'
const secondaryButton =
  'rounded-xl border border-line bg-panel px-3.5 py-2 text-sm font-medium text-muted transition hover:border-ink/20 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50'

const resolutionLabels: Record<Exclude<TaskResolution, ''>, string> = {
  completed: 'Wykonane',
  "won't_do": 'Odrzucone (won\'t do)',
  duplicate: 'Duplikat',
}

const priorityLabels: Record<TaskPriority, string> = {
  normal: 'Standardowy',
  high: 'Wysoki',
}

const kindLabels: Record<TaskKind, string> = {
  task: 'Zadanie',
  event: 'Wydarzenie',
}

const recurrenceSummary = (draft: Draft) => {
  if (draft.recurrenceKind === 'none') return 'Brak'
  if (draft.recurrenceKind === 'after_completion') {
    const interval = Number(draft.recurrenceInterval) > 0 ? Math.floor(Number(draft.recurrenceInterval)) : 1
    return `Co ${interval} ${interval === 1 ? 'dzień' : 'dni'} po ukończeniu`
  }
  if (draft.recurrenceKind === 'weekdays') {
    const selected = weekdayOptions
      .filter(([id]) => draft.recurrenceWeekdays.includes(id))
      .map(([, label]) => label)
    return selected.length > 0 ? `W dni: ${selected.join(', ')}` : 'W wybrane dni tygodnia'
  }
  if (draft.recurrenceKind === 'day_of_month') {
    const day = Number(draft.recurrenceDay) > 0 ? Math.floor(Number(draft.recurrenceDay)) : 1
    return `Dzień ${day} miesiąca`
  }
  return `Co rok: ${draft.recurrenceAnchor.trim() || '01-01'}`
}

const weekdayOptions = [
  ['mon', 'pn'],
  ['tue', 'wt'],
  ['wed', 'śr'],
  ['thu', 'cz'],
  ['fri', 'pt'],
  ['sat', 'sb'],
  ['sun', 'nd'],
]

const toDateInput = (value: string) => localDateKey(value)

const fromDateInput = (value: string) => {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

const fromLocalInput = (value: string) => {
  if (!value) return ''
  return new Date(value).toISOString()
}

const draftFromTask = (task: LocalTask): Draft => ({
  title: task.title,
  description: task.description,
  status: task.status,
  resolution: task.resolution,
  priority: task.priority,
  kind: task.kind ?? 'task',
  inbox: task.inbox,
  inToday: task.in_today,
  tags: task.tags ?? [],
  availableFrom: toDateInput(task.available_from),
  dueAt: toDateInput(task.due_at),
  plannedWeek: task.planned_week || '',
  todayTime: task.today_time || '',
  startsAt: toOptionalLocalDateTimeInput(task.starts_at),
  endsAt: toOptionalLocalDateTimeInput(task.ends_at),
  reminderAt: toLocalDateTimeInput(task.reminder_at),
  reminderRepeat: String(task.reminder_repeat_minutes > 0 ? task.reminder_repeat_minutes : ''),
  recurrenceKind: task.recurrence_kind ?? 'none',
  recurrenceInterval: String(task.recurrence_interval > 0 ? task.recurrence_interval : ''),
  recurrenceWeekdays: task.recurrence_weekdays ?? [],
  recurrenceDay: String(task.recurrence_day > 0 ? task.recurrence_day : ''),
  recurrenceAnchor: task.recurrence_anchor ?? '',
})

const cadenceInputFromDraft = (draft: Draft) => {
  let reminderRepeatMinutes = 0
  if (draft.reminderAt) reminderRepeatMinutes = Number(draft.reminderRepeat) > 0 ? Number(draft.reminderRepeat) : 30
  return {
    kind: draft.kind,
    recurrenceKind: draft.recurrenceKind,
    recurrenceInterval: Number(draft.recurrenceInterval) > 0 ? Number(draft.recurrenceInterval) : 0,
    recurrenceWeekdays: draft.recurrenceWeekdays,
    recurrenceDay: Number(draft.recurrenceDay) > 0 ? Number(draft.recurrenceDay) : 0,
    recurrenceAnchor: draft.recurrenceAnchor.trim(),
    availableFrom: draft.kind === 'event' ? '' : draft.availableFrom,
    dueAt: draft.kind === 'event' ? '' : draft.dueAt,
    startsAt: draft.kind === 'event' ? draft.startsAt : '',
    endsAt: draft.kind === 'event' ? draft.endsAt : '',
    reminderAt: draft.reminderAt,
    reminderRepeatMinutes,
  }
}

const changesFromDraft = (draft: Draft): Partial<LocalTask> => {
  let repeatValue = 0
  if (draft.reminderAt) repeatValue = Number(draft.reminderRepeat) > 0 ? Number(draft.reminderRepeat) : 30
  const event = draft.kind === 'event'
  return {
    title: draft.title.trim(),
    description: draft.description,
    status: draft.status,
    resolution: draft.status === 'done' ? draft.resolution || 'completed' : '',
    priority: draft.priority,
    kind: draft.kind,
    inbox: draft.inbox,
    in_today: event ? false : draft.inToday,
    tags: draft.tags,
    available_from: event ? '' : fromDateInput(draft.availableFrom),
    due_at: event ? '' : fromDateInput(draft.dueAt),
    planned_week: event || !draft.plannedWeek ? '' : draft.plannedWeek,
    today_time: event || !draft.inToday || !draft.todayTime ? '' : draft.todayTime,
    starts_at: event ? fromOptionalLocalDateTimeInput(draft.startsAt) : '',
    ends_at: event ? fromOptionalLocalDateTimeInput(draft.endsAt) : '',
    reminder_at: fromLocalInput(draft.reminderAt),
    reminder_repeat_minutes: repeatValue,
    recurrence_kind: draft.recurrenceKind,
    recurrence_interval: Number(draft.recurrenceInterval) > 0 ? Number(draft.recurrenceInterval) : 0,
    recurrence_weekdays: draft.recurrenceKind === 'weekdays' ? draft.recurrenceWeekdays : [],
    recurrence_day: Number(draft.recurrenceDay) > 0 ? Number(draft.recurrenceDay) : 0,
    recurrence_anchor: draft.recurrenceKind === 'yearly' ? draft.recurrenceAnchor.trim() : '',
  }
}

const relationText = (relation: LocalRelation, taskId: string, otherTitle: string) => {
  if (relation.kind === 'relates_to') return `Powiązane z: ${otherTitle}`
  if (relation.kind === 'blocks') {
    return relation.from_task === taskId ? `Blokuje: ${otherTitle}` : `Jest blokowane przez: ${otherTitle}`
  }
  return relation.from_task === taskId ? `Następuje po: ${otherTitle}` : `Poprzedza: ${otherTitle}`
}

const eventLabel = (event: LocalEvent) => {
  if (event.action === 'tasks.create') return 'Utworzono zadanie'
  if (event.action === 'tasks.update') return 'Zmieniono zadanie'
  if (event.action === 'task.delete') return 'Usunięto zadanie'
  if (event.action === 'task.restore') return 'Przywrócono zadanie'
  if (event.action === 'comments.create') return 'Dodano komentarz'
  if (event.action === 'task_relations.create') return 'Dodano relację'
  if (event.action === 'task_relations.delete') return 'Usunięto relację'
  if (event.action === 'cadence.created') return 'Utworzono następne zadanie (kadencja)'
  if (event.action === 'tags.create') return 'Utworzono tag'
  if (event.action === 'tags.update') return 'Zmieniono tag'
  if (event.action === 'tag.delete' || event.action === 'tags.delete') return 'Usunięto tag'
  if (event.action === 'tag.restore') return 'Przywrócono tag'
  return event.action
}

type EventChange = {
  label: string
  before?: string
  after?: string
  text?: string
}

const statusHistoryLabels: Record<string, string> = {
  open: 'Otwarte',
  in_progress: 'W trakcie',
  done: 'Zrobione',
}
const resolutionHistoryLabels: Record<string, string> = {
  completed: 'Wykonane',
  "won't_do": "Odrzucone (won't do)",
  duplicate: 'Duplikat',
}
const priorityHistoryLabels: Record<string, string> = {
  normal: 'Standardowy',
  high: 'Wysoki',
}
const kindHistoryLabels: Record<string, string> = {
  task: 'Zadanie',
  event: 'Wydarzenie',
}
const recurrenceHistoryLabels: Record<string, string> = {
  none: 'Brak',
  after_completion: 'Co N dni po ukończeniu',
  weekdays: 'W wybrane dni tygodnia',
  day_of_month: 'W wybrany dzień miesiąca',
  yearly: 'Co rok w dacie MM-DD',
}
const weekdayHistoryLabels: Record<string, string> = {
  mon: 'pn',
  tue: 'wt',
  wed: 'śr',
  thu: 'cz',
  fri: 'pt',
  sat: 'sb',
  sun: 'nd',
}

const parseSnapshot = (raw: string) => {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>
  } catch {
    return null
  }
  return null
}

const snapshotText = (value: unknown) => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return value.map((item) => String(item)).join(', ')
  return JSON.stringify(value)
}

const shortValue = (value: unknown, max = 70) => {
  const text = snapshotText(value)
  if (!text) return 'brak'
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

const dateHistoryValue = (value: unknown) => {
  const text = snapshotText(value)
  return text ? formatLocalDateTime(text) : 'brak'
}

const dueHistoryValue = (value: unknown) => {
  const text = snapshotText(value)
  return text ? formatLocalDate(text) : 'brak'
}

const availableHistoryValue = (value: unknown) => {
  const text = snapshotText(value)
  return text ? formatLocalDate(text) : 'brak'
}

const eventDateHistoryValue = (value: unknown) => {
  const text = snapshotText(value)
  return text ? formatOptionalLocalDateTime(text) : 'brak'
}

const booleanHistoryValue = (value: unknown) => {
  if (value === true) return 'Tak'
  if (value === false) return 'Nie'
  return 'brak'
}

const actorHistoryLabel = (event: LocalEvent) => {
  if (event.actor_kind === 'bot') return `${event.actor_name || event.actor_kind} (bot)`
  if (event.actor_kind === 'system') return 'System'
  return event.actor_name || event.actor_kind || 'Nieznany'
}

const eventChanges = (event: LocalEvent, tags: LocalTag[], tasks: LocalTask[], taskId: string): EventChange[] => {
  if (event.action === 'cadence.created') {
    const snapshot = parseSnapshot(event.after_json)
    if (!snapshot) return []
    const changes: EventChange[] = []
    const nextTitle = snapshotText(snapshot.title)
    if (nextTitle) changes.push({ label: 'Następne zadanie', text: nextTitle })
    const itemKind = snapshotText(snapshot.kind) === 'event' ? 'event' : 'task'
    if (itemKind === 'event') {
      const startsAt = snapshotText(snapshot.starts_at)
      changes.push({ label: 'Początek', text: startsAt ? formatOptionalLocalDateTime(startsAt) : 'brak' })
      const endsAt = snapshotText(snapshot.ends_at)
      changes.push({ label: 'Koniec', text: endsAt ? formatOptionalLocalDateTime(endsAt) : 'brak' })
    } else {
      const availableFrom = snapshotText(snapshot.available_from)
      changes.push({ label: 'Od', text: availableFrom ? formatLocalDate(availableFrom) : 'brak' })
      const dueAt = snapshotText(snapshot.due_at)
      changes.push({ label: 'Deadline', text: dueAt ? formatLocalDate(dueAt) : 'brak' })
    }
    const reminderAt = snapshotText(snapshot.reminder_at)
    const reminderRepeat = Number(snapshotText(snapshot.reminder_repeat_minutes))
    changes.push({
      label: 'Przypomnienie',
      text: reminderAt
        ? `${formatLocalDateTime(reminderAt)}${reminderRepeat > 0 ? ` (co ${reminderRepeat} min)` : ''}`
        : 'brak',
    })
    return changes
  }
  if (event.action === 'task_relations.create' || event.action === 'task_relations.delete') {
    const snapshot = parseSnapshot(event.action === 'task_relations.create' ? event.after_json : event.before_json)
    if (!snapshot) return []
    const fromTask = snapshotText(snapshot.from_task)
    const toTask = snapshotText(snapshot.to_task)
    if (!fromTask || !toTask) return []
    const kindRaw = snapshotText(snapshot.kind)
    const kind = kindRaw === 'blocks' || kindRaw === 'follows' ? kindRaw : 'relates_to'
    const otherId = fromTask === taskId ? toTask : fromTask
    const otherTitle = tasks.find((candidate) => candidate.id === otherId)?.title ?? otherId
    const relation: LocalRelation = {
      id: event.entity_id,
      workspace: event.workspace,
      from_task: fromTask,
      to_task: toTask,
      kind,
    }
    return [{ label: 'Relacja', text: relationText(relation, taskId, otherTitle) }]
  }
  if (event.action !== 'tasks.update') return []
  const before = parseSnapshot(event.before_json)
  const after = parseSnapshot(event.after_json)
  if (!before || !after) return []
  if (!before.kind) before.kind = 'task'
  if (!after.kind) after.kind = 'task'

  const changes: EventChange[] = []
  const fields: Array<{ key: string; label: string; format: (value: unknown) => string }> = [
    { key: 'title', label: 'Tytuł', format: (value) => shortValue(value, 60) },
    { key: 'kind', label: 'Typ', format: (value) => kindHistoryLabels[snapshotText(value)] ?? shortValue(value) },
    { key: 'description', label: 'Opis', format: (value) => shortValue(value, 80) },
    { key: 'status', label: 'Status', format: (value) => statusHistoryLabels[snapshotText(value)] ?? shortValue(value) },
    {
      key: 'resolution',
      label: 'Rozwiązanie',
      format: (value) => resolutionHistoryLabels[snapshotText(value)] ?? shortValue(value),
    },
    { key: 'priority', label: 'Priorytet', format: (value) => priorityHistoryLabels[snapshotText(value)] ?? shortValue(value) },
    { key: 'inbox', label: 'Inbox', format: booleanHistoryValue },
    { key: 'in_today', label: 'Today', format: booleanHistoryValue },
    { key: 'available_from', label: 'Od', format: availableHistoryValue },
    { key: 'due_at', label: 'Deadline', format: dueHistoryValue },
    {
      key: 'planned_week',
      label: 'Tydzień',
      format: (value) => {
        const text = snapshotText(value)
        return text ? formatWeekRange(text) : 'brak'
      },
    },
    { key: 'today_time', label: 'Godzina w Today', format: (value) => snapshotText(value) || 'brak' },
    { key: 'starts_at', label: 'Początek', format: eventDateHistoryValue },
    { key: 'ends_at', label: 'Koniec', format: eventDateHistoryValue },
    { key: 'reminder_at', label: 'Przypomnienie', format: dateHistoryValue },
    {
      key: 'reminder_repeat_minutes',
      label: 'Powtarzaj co (min)',
      format: (value) => {
        const count = Number(snapshotText(value))
        return count > 0 ? `co ${count} min` : 'brak'
      },
    },
    {
      key: 'recurrence_kind',
      label: 'Kadencja',
      format: (value) => recurrenceHistoryLabels[snapshotText(value)] ?? shortValue(value),
    },
    {
      key: 'recurrence_interval',
      label: 'Interwał kadencji',
      format: (value) => {
        const count = Number(snapshotText(value))
        return count > 0 ? `co ${count} dni` : 'brak'
      },
    },
    {
      key: 'recurrence_weekdays',
      label: 'Dni tygodnia',
      format: (value) => {
        if (!Array.isArray(value) || value.length === 0) return 'brak'
        return value.map((item) => weekdayHistoryLabels[String(item)] ?? String(item)).join(', ')
      },
    },
    {
      key: 'recurrence_day',
      label: 'Dzień miesiąca',
      format: (value) => {
        const day = Number(snapshotText(value))
        return day > 0 ? String(day) : 'brak'
      },
    },
    { key: 'recurrence_anchor', label: 'Data roczna', format: (value) => shortValue(value, 10) },
  ]

  for (const field of fields) {
    const oldText = field.format(before[field.key])
    const newText = field.format(after[field.key])
    if (oldText !== newText) changes.push({ label: field.label, before: oldText, after: newText })
  }

  const tagName = (id: string) => {
    const found = tags.find((tag) => tag.id === id)
    return found ? `#${found.name}` : id
  }
  const oldTags = Array.isArray(before.tags) ? before.tags.map(String) : []
  const newTags = Array.isArray(after.tags) ? after.tags.map(String) : []
  const oldSet = new Set(oldTags)
  const newSet = new Set(newTags)
  const added = [...newSet].filter((id) => !oldSet.has(id)).map(tagName)
  const removed = [...oldSet].filter((id) => !newSet.has(id)).map(tagName)
  if (added.length > 0 || removed.length > 0) {
    const parts: string[] = []
    if (added.length > 0) parts.push(`dodano ${added.join(', ')}`)
    if (removed.length > 0) parts.push(`usunięto ${removed.join(', ')}`)
    changes.push({ label: 'Tagi', text: parts.join('; ') })
  }

  return changes
}

const CloseIcon = ({ className = 'size-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
  </svg>
)

const CheckIcon = ({ className = 'size-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className={className} aria-hidden="true">
    <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const SearchIcon = ({ className = 'size-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" strokeLinecap="round" />
  </svg>
)

const TaskEditor = ({
  task,
  allTags,
  relations,
  allTasks,
  comments,
  events,
  onClose,
  onSave,
  onDelete,
  onRestore,
  onCreateTag,
  onCreateRelation,
  onDeleteRelation,
  onCreateFollowUp,
  onCreateComment,
  onOpenTask,
}: Props) => {
  const [draft, setDraft] = useState<Draft>(() => draftFromTask(task))
  const [todayKey] = useState(() => localDateKey(new Date()))
  const draftRef = useRef<Draft>(draft)
  const lastSavedRef = useRef(JSON.stringify(changesFromDraft(draftFromTask(task))))
  const saveTimer = useRef<number | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [editingField, setEditingField] = useState<DetailField | null>(null)
  const [historyExpanded, setHistoryExpanded] = useState(false)
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  const [tagPickerSelection, setTagPickerSelection] = useState<string[]>([])
  const [tagQuery, setTagQuery] = useState('')
  const [tagName, setTagName] = useState('')
  const [tagBusy, setTagBusy] = useState(false)
  const [relationKind, setRelationKind] = useState<RelationChoice>('relates_to')
  const [relationTarget, setRelationTarget] = useState('')
  const [relationQuery, setRelationQuery] = useState('')
  const [relationFormOpen, setRelationFormOpen] = useState(false)
  const [relationBusy, setRelationBusy] = useState(false)
  const [followUpTitle, setFollowUpTitle] = useState('')
  const [followUpFormOpen, setFollowUpFormOpen] = useState(false)
  const [followUpBusy, setFollowUpBusy] = useState(false)
  const [commentBody, setCommentBody] = useState('')
  const [commentFormOpen, setCommentFormOpen] = useState(false)
  const [commentBusy, setCommentBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [planningNotice, setPlanningNotice] = useState('')
  const [completionPrompt, setCompletionPrompt] = useState<{
    resolution: Exclude<TaskResolution, ''>
    completedDateKey: string
  } | null>(null)
  const pendingRelationDraft = Boolean(relationTarget)

  useEffect(
    () => () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    },
    [],
  )

  useEffect(() => {
    if (!pendingRelationDraft) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [pendingRelationDraft])

  const persistNow = async () => {
    const current = draftRef.current
    if (!current.title.trim()) return
    const changes = changesFromDraft(current)
    const signature = JSON.stringify(changes)
    if (signature === lastSavedRef.current) return
    setSaveState('saving')
    setError('')
    try {
      await onSave(task.id, changes)
      lastSavedRef.current = signature
      setSaveState('saved')
    } catch (caught) {
      setSaveState('error')
      setError(errorMessage(caught))
    }
  }

  const queuePersist = () => {
    const next = saveQueue.current.then(() => persistNow())
    saveQueue.current = next.catch(() => {})
    return next
  }

  const clearTimer = () => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
  }

  const updateDraft = (updater: (current: Draft) => Draft, immediate = true) => {
    const next = updater(draftRef.current)
    draftRef.current = next
    setDraft(next)
    clearTimer()
    if (!next.title.trim()) return
    if (immediate) {
      void queuePersist()
    } else {
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null
        void queuePersist()
      }, 500)
    }
  }

  const flushPending = async () => {
    clearTimer()
    await queuePersist()
  }

  const confirmDiscardPendingRelation = () =>
    !pendingRelationDraft ||
    window.confirm('Wybrano zadanie do relacji, ale jej nie dodano. Odrzucić zmiany?')

  const flushAndClose = async () => {
    if (!confirmDiscardPendingRelation()) return
    await flushPending()
    onClose()
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (completionPrompt) {
        setCompletionPrompt(null)
        return
      }
      if (task.deleted_at) {
        onClose()
        return
      }
      void flushAndClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  const isDeleted = Boolean(task.deleted_at)
  const taskRelations = relations.filter((relation) => relation.from_task === task.id || relation.to_task === task.id)
  const otherTasks = allTasks.filter((candidate) => candidate.id !== task.id && !candidate.deleted_at)
  const relationSearch = relationQuery.trim().toLocaleLowerCase('pl')
  const relationMatches = relationSearch
    ? otherTasks
        .filter((candidate) =>
          [candidate.title, candidate.description].some((text) =>
            (text ?? '').toLocaleLowerCase('pl').includes(relationSearch),
          ),
        )
        .sort(
          (left, right) =>
            Number(left.status === 'done') - Number(right.status === 'done') ||
            right.created.localeCompare(left.created),
        )
    : []
  const sortedTags = [...allTags].sort((left, right) => left.name.localeCompare(right.name, 'pl'))
  const activeSortedTags = sortedTags.filter((tag) => !tag.deleted_at)
  const openTagCounts = new Map<string, number>()
  for (const candidate of allTasks) {
    if (candidate.deleted_at || candidate.status === 'done') continue
    for (const tagId of new Set(candidate.tags ?? [])) {
      openTagCounts.set(tagId, (openTagCounts.get(tagId) ?? 0) + 1)
    }
  }
  const pickerTags = [...activeSortedTags].sort(
    (left, right) =>
      (openTagCounts.get(right.id) ?? 0) - (openTagCounts.get(left.id) ?? 0) ||
      left.name.localeCompare(right.name, 'pl'),
  )
  const selectedTagList = sortedTags.filter((tag) => draft.tags.includes(tag.id))
  const tagSearch = tagQuery.trim().toLocaleLowerCase('pl')
  const filteredTags = pickerTags.filter(
    (tag) => !tagSearch || tag.name.toLocaleLowerCase('pl').includes(tagSearch),
  )
  const sortedComments = [...comments].sort((left, right) => left.created.localeCompare(right.created))
  const sortedEvents = [...events].sort((left, right) => right.created.localeCompare(left.created))
  const visibleEvents = historyExpanded ? sortedEvents.slice(0, 40) : sortedEvents.slice(0, 5)
  const hiddenHistoryCount = Math.min(sortedEvents.length, 40) - 5
  const selectedTarget = relationTarget ? otherTasks.find((candidate) => candidate.id === relationTarget) ?? null : null
  const completionPreview =
    completionPrompt && completionPrompt.resolution === 'completed'
      ? nextCadenceSchedule(cadenceInputFromDraft(draft), completionPrompt.completedDateKey)
      : null

  const openTagPicker = () => {
    setTagPickerSelection([...draftRef.current.tags])
    setTagQuery('')
    setTagName('')
    setTagPickerOpen(true)
  }

  const togglePickerTag = (id: string) => {
    setTagPickerSelection((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const confirmTagPicker = () => {
    updateDraft((current) => ({ ...current, tags: tagPickerSelection }))
    setTagPickerOpen(false)
  }

  const handleAddTag = async () => {
    const name = tagName.trim()
    if (!name || tagBusy) return
    setTagBusy(true)
    setError('')
    try {
      const tag = await onCreateTag(name)
      setTagName('')
      setTagPickerSelection((current) => (current.includes(tag.id) ? current : [...current, tag.id]))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setTagBusy(false)
    }
  }

  const handleStatus = (value: TaskStatus) => {
    if (value === 'done' && draftRef.current.status !== 'done') {
      setEditingField(null)
      setCompletionPrompt({ resolution: 'completed', completedDateKey: localDateKey(new Date()) })
      return
    }
    updateDraft((current) => ({
      ...current,
      status: value,
      resolution: value === 'done' ? current.resolution || 'completed' : '',
    }))
    setEditingField(null)
  }

  const confirmCompletion = () => {
    if (!completionPrompt) return
    const resolution = completionPrompt.resolution
    setCompletionPrompt(null)
    updateDraft((current) => ({ ...current, status: 'done', resolution }))
  }

  const toggleWeekday = (id: string) => {
    updateDraft((current) => ({
      ...current,
      recurrenceWeekdays: current.recurrenceWeekdays.includes(id)
        ? current.recurrenceWeekdays.filter((item) => item !== id)
        : [...current.recurrenceWeekdays, id],
    }))
  }

  const handleAddRelation = async () => {
    if (!relationTarget || relationBusy) return
    setRelationBusy(true)
    setError('')
    try {
      await onCreateRelation(task.id, relationTarget, relationKind)
      setRelationTarget('')
      setRelationQuery('')
      setRelationFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setRelationBusy(false)
    }
  }

  const handleDeleteRelation = async (id: string) => {
    if (relationBusy) return
    setRelationBusy(true)
    setError('')
    try {
      await onDeleteRelation(id)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setRelationBusy(false)
    }
  }

  const requestOpenTask = async (id: string) => {
    if (id === task.id || !confirmDiscardPendingRelation()) return
    await flushPending()
    onOpenTask(id)
  }

  const closeRelationForm = () => {
    setRelationFormOpen(false)
    setRelationTarget('')
    setRelationQuery('')
  }

  const handleFollowUp = async () => {
    const nextTitle = followUpTitle.trim()
    if (!nextTitle || followUpBusy || !confirmDiscardPendingRelation()) return
    const closesWithCadence = draftRef.current.recurrenceKind !== 'none'
    const confirmation = closesWithCadence
      ? 'Utworzyć następne zadanie i zamknąć bieżące? Bieżące zadanie zostanie oznaczone jako wykonane, a kadencja utworzy swoje następne zadanie.'
      : 'Utworzyć następne zadanie i zamknąć bieżące? Bieżące zadanie zostanie oznaczone jako wykonane.'
    if (!window.confirm(confirmation)) return
    setFollowUpBusy(true)
    setError('')
    try {
      await flushPending()
      const nextTask = await onCreateFollowUp(task, nextTitle)
      setFollowUpTitle('')
      setFollowUpFormOpen(false)
      onOpenTask(nextTask.id, true)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setFollowUpBusy(false)
    }
  }

  const handleAddComment = async () => {
    const body = commentBody.trim()
    if (!body || commentBusy) return
    setCommentBusy(true)
    setError('')
    try {
      await onCreateComment(task.id, body)
      setCommentBody('')
      setCommentFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCommentBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Usunąć zadanie? Będzie można je przywrócić z widoku Usunięte.')) return
    clearTimer()
    setBusy(true)
    setError('')
    try {
      await onDelete(task.id)
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = async () => {
    setBusy(true)
    setError('')
    try {
      await onRestore(task.id)
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const editRow = (
    field: DetailField,
    label: string,
    value: ReactNode,
    control: ReactNode,
    extra?: ReactNode,
  ) => {
    const active = editingField === field
    return (
      <div key={field} data-detail-row={field}>
        <div className={`flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 ${active ? 'bg-panel/40' : ''}`}>
          <span className="shrink-0 text-sm text-muted">{label}</span>
          {active ? (
            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">{control}</div>
          ) : (
            <button
              type="button"
              aria-expanded={false}
              onClick={() => setEditingField(field)}
              className="min-w-0 flex-1 truncate rounded-lg text-right text-sm font-medium text-ink transition hover:text-accent"
            >
              {value}
            </button>
          )}
        </div>
        {active && extra ? <div className="px-4 pb-3">{extra}</div> : null}
      </div>
    )
  }

  const closeButton = (
    <button
      type="button"
      onClick={() => {
        void flushAndClose()
      }}
      aria-label="Zamknij"
      title="Zamknij"
      className="grid size-10 shrink-0 place-items-center rounded-xl border border-transparent text-muted transition hover:border-line hover:bg-paper hover:text-ink"
    >
      <CloseIcon />
    </button>
  )

  let saveLabel = 'Zapisano'
  if (saveState === 'saving') saveLabel = 'Zapisuję...'
  else if (saveState === 'error') saveLabel = 'Błąd zapisu'
  let saveTone = saveState === 'error' ? 'text-danger' : 'text-muted'
  if (pendingRelationDraft) {
    saveLabel = 'Niezapisane zmiany'
    saveTone = 'text-warn'
  }
  let reminderRepeatLabel = 'Brak'
  if (draft.reminderRepeat) reminderRepeatLabel = `${draft.reminderRepeat} min`
  else if (draft.reminderAt) reminderRepeatLabel = '30 min'
  const currentWeek = weekStartKey(todayKey)
  const weekChoices = Array.from({ length: 23 }, (_, index) => addDaysKey(currentWeek, (index - 4) * 7))
  if (draft.plannedWeek && !weekChoices.includes(draft.plannedWeek)) weekChoices.push(draft.plannedWeek)
  weekChoices.sort()
  const optionalDateTimeOrder = (value: string) => (value.length === 10 ? `${value}T00:00` : value)

  const handleKindChange = (kind: TaskKind) => {
    setError('')
    setPlanningNotice('')
    updateDraft((current) => {
      if (kind === current.kind) return current
      if (kind === 'event') {
        return {
          ...current,
          kind,
          startsAt: current.startsAt || current.dueAt || '',
          endsAt: current.endsAt || '',
          availableFrom: '',
          dueAt: '',
          plannedWeek: '',
          inToday: false,
          todayTime: '',
        }
      }
      return {
        ...current,
        kind,
        dueAt: current.dueAt || (current.startsAt ? current.startsAt.slice(0, 10) : ''),
        startsAt: '',
        endsAt: '',
      }
    })
    setEditingField(null)
  }

  const handleAvailableFromChange = (value: string) => {
    const current = draftRef.current
    if (value && current.plannedWeek && weekEndKey(current.plannedWeek) < value) {
      setPlanningNotice('Nie można zaplanować tygodnia kończącego się przed datą Od. Usunięto plan tygodnia.')
      updateDraft((latest) => ({ ...latest, availableFrom: value, plannedWeek: '' }))
      return
    }
    setPlanningNotice('')
    updateDraft((latest) => ({ ...latest, availableFrom: value }))
  }

  const handlePlannedWeekChange = (value: string) => {
    const current = draftRef.current
    if (value && current.availableFrom && weekEndKey(value) < current.availableFrom) {
      setPlanningNotice('Nie można zaplanować tygodnia kończącego się przed datą Od.')
      return
    }
    setPlanningNotice('')
    updateDraft((latest) => ({ ...latest, plannedWeek: value }))
  }

  const handleStartsAtChange = (value: string) => {
    const current = draftRef.current
    if (value && current.endsAt && optionalDateTimeOrder(current.endsAt) < optionalDateTimeOrder(value)) {
      setPlanningNotice('Koniec wydarzenia był przed początkiem. Usunięto koniec.')
      updateDraft((latest) => ({ ...latest, startsAt: value, endsAt: '' }))
      return
    }
    setPlanningNotice('')
    updateDraft((latest) => ({ ...latest, startsAt: value, endsAt: value ? latest.endsAt : '' }))
  }

  const handleEndsAtChange = (value: string) => {
    const current = draftRef.current
    if (value && current.startsAt && optionalDateTimeOrder(value) < optionalDateTimeOrder(current.startsAt)) {
      setPlanningNotice('Koniec wydarzenia nie może być przed początkiem.')
      return
    }
    setPlanningNotice('')
    updateDraft((latest) => ({ ...latest, endsAt: value }))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end overscroll-contain bg-ink/40 backdrop-blur-[2px] md:p-3"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-panel text-ink shadow-2xl md:h-full md:w-[min(700px,100%)] md:rounded-3xl">
        {isDeleted ? (
          <>
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Usunięte</p>
                <h2 className="mt-0.5 text-lg font-semibold">Usunięte zadanie</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij"
                title="Zamknij"
                className="grid size-10 shrink-0 place-items-center rounded-xl border border-transparent text-muted transition hover:border-line hover:bg-paper hover:text-ink"
              >
                <CloseIcon />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
              <div className="rounded-2xl border border-line bg-paper/50 p-4">
                <p className="text-base font-medium">{task.title}</p>
                <p className="mt-2 text-sm text-muted">Zadanie jest usunięte, ale zostaje w historii.</p>
              </div>
              {error ? (
                <p className="mt-4 rounded-xl border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
              ) : null}
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={busy}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
                >
                  {busy ? 'Przywracanie...' : 'Przywróć'}
                </button>
                <button type="button" onClick={onClose} className={secondaryButton}>
                  Anuluj
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2">
                {closeButton}
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
                    {draft.kind === 'event' ? 'Wydarzenie' : 'Zadanie'}
                  </p>
                  <h2 className="truncate text-base font-semibold">{draft.inbox ? 'Inbox' : 'Zadanie'}</h2>
                </div>
              </div>
              <span data-testid="save-state" className={`shrink-0 text-xs font-medium ${saveTone}`}>
                {saveLabel}
              </span>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2" data-testid="task-tags">
                    {selectedTagList.map((tag) =>
                      tag.deleted_at ? (
                        <span
                          key={tag.id}
                          className="inline-flex min-h-7 items-center gap-1 rounded-full border border-dashed border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted"
                        >
                          #{tag.name} (usunięty)
                          <button
                            type="button"
                            aria-label={`Usuń tag ${tag.name} z zadania`}
                            title="Usuń z zadania"
                            onClick={() =>
                              updateDraft((current) => ({
                                ...current,
                                tags: current.tags.filter((tagId) => tagId !== tag.id),
                              }))
                            }
                            className="grid size-4 place-items-center rounded-full text-muted transition hover:bg-line hover:text-ink"
                          >
                            <CloseIcon className="size-3" />
                          </button>
                        </span>
                      ) : (
                        <span
                          key={tag.id}
                          className={`inline-flex min-h-7 items-center rounded-full px-2.5 py-1 text-xs font-medium ${tagTone(tag).pill}`}
                        >
                          #{tag.name}
                        </span>
                      ),
                    )}
                    <button
                      type="button"
                      onClick={openTagPicker}
                      aria-label="Wybierz tagi"
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-dashed border-line px-2.5 py-1 text-xs font-medium text-muted transition hover:border-accent/50 hover:text-accent"
                    >
                      + Tagi
                    </button>
                  </div>

                  {editingField === 'title' ? (
                    <input
                      aria-label="Tytuł"
                      value={draft.title}
                      autoFocus
                      onChange={(event) => updateDraft((current) => ({ ...current, title: event.target.value }), false)}
                      onBlur={() => {
                        void flushPending()
                        setEditingField(null)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                      }}
                      className="w-full rounded-xl border border-line bg-panel px-3 py-2 text-xl font-semibold text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
                    />
                  ) : (
                    <button
                      type="button"
                      data-testid="task-title"
                      aria-label="Edytuj tytuł"
                      onClick={() => setEditingField('title')}
                      className="block w-full break-words rounded-xl text-left text-xl font-semibold leading-snug text-ink transition hover:text-accent"
                    >
                      {draft.title.trim() || 'Bez tytułu'}
                    </button>
                  )}
                  {!draft.title.trim() ? <p className="text-xs text-danger">Tytuł nie może być pusty.</p> : null}

                  {editingField === 'description' ? (
                    <textarea
                      aria-label="Opis"
                      value={draft.description}
                      autoFocus
                      rows={4}
                      placeholder="Dodaj opis..."
                      onChange={(event) =>
                        updateDraft((current) => ({ ...current, description: event.target.value }), false)
                      }
                      onBlur={() => {
                        void flushPending()
                        setEditingField(null)
                      }}
                      className={`${fieldClass} resize-y`}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-label="Edytuj opis"
                      onClick={() => setEditingField('description')}
                      className="block w-full whitespace-pre-wrap break-words rounded-xl text-left text-sm leading-relaxed text-ink transition hover:text-accent"
                    >
                      {draft.description || <span className="text-muted">Dodaj opis...</span>}
                    </button>
                  )}
                </div>

                <section className="overflow-hidden rounded-2xl border border-line bg-paper/40">
                  <div className="divide-y divide-line">
                    {editRow(
                      'status',
                      'Status',
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`size-2 rounded-full ${statusDot(draft.status)}`} />
                        {statusLabel(draft.status)}
                      </span>,
                      <select
                        aria-label="Status"
                        value={draft.status}
                        onChange={(event) => handleStatus(event.target.value as TaskStatus)}
                        className={`${inlineFieldClass} max-w-[230px]`}
                      >
                        <option value="open">Otwarte</option>
                        <option value="in_progress">W trakcie</option>
                        <option value="done">Zrobione</option>
                      </select>,
                    )}
                    {draft.status === 'done'
                      ? editRow(
                          'resolution',
                          'Resolution',
                          draft.resolution ? resolutionLabels[draft.resolution] : 'Wybierz...',
                          <select
                            aria-label="Resolution"
                            value={draft.resolution}
                            onChange={(event) => {
                              updateDraft((current) => ({
                                ...current,
                                resolution: event.target.value as TaskResolution,
                              }))
                              setEditingField(null)
                            }}
                            className={`${inlineFieldClass} max-w-[230px]`}
                          >
                            <option value="">Wybierz...</option>
                            <option value="completed">Wykonane</option>
                            <option value="won't_do">Odrzucone (won't do)</option>
                            <option value="duplicate">Duplikat</option>
                          </select>,
                        )
                      : null}
                    {editRow(
                      'priority',
                      'Priorytet',
                      priorityLabels[draft.priority],
                      <select
                        aria-label="Priorytet"
                        value={draft.priority}
                        onChange={(event) => {
                          updateDraft((current) => ({ ...current, priority: event.target.value as TaskPriority }))
                          setEditingField(null)
                        }}
                        className={`${inlineFieldClass} max-w-[230px]`}
                      >
                        <option value="normal">Standardowy</option>
                        <option value="high">Wysoki</option>
                      </select>,
                    )}
                    {editRow(
                      'kind',
                      'Typ',
                      kindLabels[draft.kind],
                      <select
                        aria-label="Typ"
                        value={draft.kind}
                        onChange={(event) => handleKindChange(event.target.value as TaskKind)}
                        className={`${inlineFieldClass} max-w-[230px]`}
                      >
                        <option value="task">Zadanie</option>
                        <option value="event">Wydarzenie</option>
                      </select>,
                    )}
                    {draft.kind === 'task' ? (
                      <>
                        <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-4 py-2.5">
                          <span className="text-sm text-muted">Dodaj do Today</span>
                          <input
                            type="checkbox"
                            checked={draft.inToday}
                            onChange={(event) => {
                              const checked = event.target.checked
                              const current = draftRef.current
                              const nowWeek = weekStartKey(localDateKey(new Date()))
                              const available = current.availableFrom
                              const canAutoWeek = !current.plannedWeek && (!available || weekEndKey(nowWeek) >= available)
                              if (checked && !current.plannedWeek && available && weekEndKey(nowWeek) < available) {
                                setPlanningNotice('Nie można zaplanować tygodnia kończącego się przed datą Od.')
                              } else {
                                setPlanningNotice('')
                              }
                              updateDraft((latest) => ({
                                ...latest,
                                inToday: checked,
                                todayTime: checked ? latest.todayTime : '',
                                plannedWeek: checked && canAutoWeek ? nowWeek : latest.plannedWeek,
                              }))
                            }}
                            className="size-5 accent-[#c96f2e]"
                          />
                        </label>
                        {draft.inToday
                          ? editRow(
                              'todayTime',
                              'Godzina w Today',
                              draft.todayTime || 'Brak',
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="time"
                                  aria-label="Godzina w Today"
                                  value={draft.todayTime}
                                  onChange={(event) =>
                                    updateDraft((current) => ({ ...current, todayTime: event.target.value }))
                                  }
                                  className="min-h-9 min-w-0 max-w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
                                />
                                {draft.todayTime ? (
                                  <button
                                    type="button"
                                    aria-label="Wyczyść godzinę Today"
                                    title="Wyczyść godzinę Today"
                                    onClick={() =>
                                      updateDraft((current) => ({ ...current, todayTime: '' }))
                                    }
                                    className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel text-muted transition hover:border-ink/20 hover:text-ink"
                                  >
                                    <CloseIcon className="size-4" />
                                  </button>
                                ) : null}
                              </div>,
                            )
                          : null}
                      </>
                    ) : null}
                    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-4 py-2.5">
                      <span className="text-sm text-muted">W Inboxie</span>
                      <input
                        type="checkbox"
                        checked={draft.inbox}
                        onChange={(event) =>
                          updateDraft((current) => ({ ...current, inbox: event.target.checked }))
                        }
                        className="size-5 accent-[#c96f2e]"
                      />
                    </label>
                  </div>
                </section>

                <section className="rounded-2xl border border-line bg-paper/40">
                  <p className="px-4 pt-4 text-sm font-semibold">Terminy i przypomnienia</p>
                  <div className="mt-2 divide-y divide-line">
                    {draft.kind === 'event' ? (
                      <>
                        {editRow(
                          'startsAt',
                          'Początek',
                          draft.startsAt ? draft.startsAt.replace('T', ' ') : 'Brak',
                          <DatePicker
                            id="task-starts-at"
                            ariaLabel="Początek"
                            value={draft.startsAt}
                            kind="optional-time"
                            clearLabel="Wyczyść początek"
                            onChange={handleStartsAtChange}
                            onDone={() => setEditingField(null)}
                          />,
                        )}
                        {draft.startsAt
                          ? editRow(
                              'endsAt',
                              'Koniec',
                              draft.endsAt ? draft.endsAt.replace('T', ' ') : 'Brak',
                              <DatePicker
                                id="task-ends-at"
                                ariaLabel="Koniec"
                                value={draft.endsAt}
                                kind="optional-time"
                                clearLabel="Wyczyść koniec"
                                onChange={handleEndsAtChange}
                                onDone={() => setEditingField(null)}
                              />,
                            )
                          : null}
                      </>
                    ) : (
                      <>
                        {editRow(
                          'plannedWeek',
                          'Tydzień',
                          draft.plannedWeek ? formatWeekRange(draft.plannedWeek) : 'Brak',
                          <select
                            aria-label="Tydzień"
                            value={draft.plannedWeek}
                            onChange={(event) => handlePlannedWeekChange(event.target.value)}
                            className={`${inlineFieldClass} max-w-[230px]`}
                          >
                            <option value="">Bez planu</option>
                            {weekChoices.map((week) => (
                              <option
                                key={week}
                                value={week}
                                disabled={Boolean(draft.availableFrom) && weekEndKey(week) < draft.availableFrom}
                              >
                                {formatWeekRange(week)}
                                {week === currentWeek ? ' (ten tydzień)' : ''}
                              </option>
                            ))}
                          </select>,
                        )}
                        {editRow(
                          'availableFrom',
                          'Od',
                          draft.availableFrom || 'Brak',
                          <DatePicker
                            id="task-available-from"
                            ariaLabel="Od"
                            value={draft.availableFrom}
                            kind="date"
                            clearLabel="Wyczyść od"
                            onChange={handleAvailableFromChange}
                            onDone={() => setEditingField(null)}
                          />,
                        )}
                        {editRow(
                          'dueAt',
                          'Deadline',
                          draft.dueAt || 'Brak',
                          <DatePicker
                            id="task-due-at"
                            ariaLabel="Deadline"
                            value={draft.dueAt}
                            kind="date"
                            clearLabel="Wyczyść deadline"
                            onChange={(value) => updateDraft((current) => ({ ...current, dueAt: value }))}
                            onDone={() => setEditingField(null)}
                          />,
                        )}
                      </>
                    )}
                    {editRow(
                      'reminderAt',
                      'Przypomnienie',
                      draft.reminderAt ? draft.reminderAt.replace('T', ' ') : 'Brak',
                      <DatePicker
                        id="task-reminder-at"
                        ariaLabel="Przypomnienie"
                        value={draft.reminderAt}
                        kind="datetime"
                        clearLabel="Wyczyść przypomnienie"
                        onChange={(value) =>
                          updateDraft((current) => ({
                            ...current,
                            reminderAt: value,
                            reminderRepeat: value ? current.reminderRepeat || '30' : '',
                          }))
                        }
                        onDone={() => setEditingField(null)}
                      />,
                    )}
                    {editRow(
                      'reminderRepeat',
                      'Powtarzaj co (min)',
                      reminderRepeatLabel,
                      <input
                        type="number"
                        aria-label="Powtarzaj co (min)"
                        min={1}
                        max={1440}
                        placeholder="30"
                        value={draft.reminderRepeat}
                        onChange={(event) =>
                          updateDraft((current) => ({ ...current, reminderRepeat: event.target.value }))
                        }
                        onBlur={() => {
                          if (draftRef.current.reminderAt && !(Number(draftRef.current.reminderRepeat) > 0)) {
                            updateDraft((current) => ({ ...current, reminderRepeat: '30' }))
                          }
                        }}
                        className={`${inlineFieldClass} max-w-[110px]`}
                      />,
                    )}
                  </div>
                </section>

                <section className="rounded-2xl border border-line bg-paper/40">
                  <p className="px-4 pt-4 text-sm font-semibold">Kadencja</p>
                  <div className="mt-2 divide-y divide-line">
                    {editRow(
                      'cadence',
                      'Powtarzanie',
                      recurrenceSummary(draft),
                      <select
                        aria-label="Kadencja"
                        value={draft.recurrenceKind}
                        onChange={(event) =>
                          updateDraft((current) => ({
                            ...current,
                            recurrenceKind: event.target.value as RecurrenceKind,
                          }))
                        }
                        className={`${inlineFieldClass} max-w-[250px]`}
                      >
                        <option value="none">Brak</option>
                        <option value="after_completion">Co N dni po ukończeniu</option>
                        <option value="weekdays">W wybrane dni tygodnia</option>
                        <option value="day_of_month">W wybrany dzień miesiąca</option>
                        <option value="yearly">Co rok w dacie MM-DD</option>
                      </select>,
                      draft.recurrenceKind === 'none' ? null : (
                        <div className="space-y-3">
                          {draft.recurrenceKind === 'after_completion' ? (
                            <label className="block">
                              <span className={labelClass}>Co ile dni</span>
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                aria-label="Co ile dni"
                                value={draft.recurrenceInterval}
                                onChange={(event) =>
                                  updateDraft((current) => ({
                                    ...current,
                                    recurrenceInterval: event.target.value,
                                  }))
                                }
                                className={fieldClass}
                              />
                            </label>
                          ) : null}
                          {draft.recurrenceKind === 'weekdays' ? (
                            <div className="flex flex-wrap gap-2">
                              {weekdayOptions.map(([id, label]) => (
                                <label
                                  key={id}
                                  className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                                    draft.recurrenceWeekdays.includes(id)
                                      ? 'border-accent bg-accent-soft text-accent'
                                      : 'border-line bg-panel text-muted'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={draft.recurrenceWeekdays.includes(id)}
                                    onChange={() => toggleWeekday(id)}
                                    className="sr-only"
                                  />
                                  {label}
                                </label>
                              ))}
                            </div>
                          ) : null}
                          {draft.recurrenceKind === 'day_of_month' ? (
                            <label className="block">
                              <span className={labelClass}>Dzień miesiąca (1-31)</span>
                              <input
                                type="number"
                                min={1}
                                max={31}
                                aria-label="Dzień miesiąca"
                                value={draft.recurrenceDay}
                                onChange={(event) =>
                                  updateDraft((current) => ({ ...current, recurrenceDay: event.target.value }))
                                }
                                className={fieldClass}
                              />
                            </label>
                          ) : null}
                          {draft.recurrenceKind === 'yearly' ? (
                            <label className="block">
                              <span className={labelClass}>Data roczna (MM-DD)</span>
                              <input
                                value={draft.recurrenceAnchor}
                                onChange={(event) =>
                                  updateDraft((current) => ({ ...current, recurrenceAnchor: event.target.value }))
                                }
                                placeholder="04-30"
                                aria-label="Data roczna"
                                className={fieldClass}
                              />
                            </label>
                          ) : null}
                          <p className="text-xs leading-relaxed text-muted">
                            Po ukończeniu zadania z rozwiązaniem Wykonane powstanie następne z relacją follows.{' '}
                            {draft.kind === 'event'
                              ? 'Początek, Koniec i przypomnienie zostaną przesunięte zgodnie z kadencją.'
                              : 'Od, Deadline i przypomnienie zostaną przesunięte zgodnie z kadencją.'}
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                </section>

                <section className="rounded-2xl border border-line bg-paper/40 p-4">
                  <p className="mb-3 text-sm font-semibold">Relacje</p>
                  {taskRelations.length > 0 ? (
                    <ul className="mb-4 space-y-2">
                      {taskRelations.map((relation) => {
                        const otherId = relation.from_task === task.id ? relation.to_task : relation.from_task
                        const otherTitle = allTasks.find((candidate) => candidate.id === otherId)?.title ?? otherId
                        return (
                          <li
                            key={relation.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                void requestOpenTask(otherId)
                              }}
                              className="group flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg text-left text-ink transition hover:text-accent"
                            >
                              <span className="min-w-0 truncate">{relationText(relation, task.id, otherTitle)}</span>
                              <span className="shrink-0 text-[11px] text-muted transition group-hover:text-accent">
                                Otwórz
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleDeleteRelation(relation.id)
                              }}
                              disabled={relationBusy}
                              className="shrink-0 px-1 font-medium text-danger transition hover:text-danger/80 disabled:opacity-50"
                            >
                              usuń
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="mb-4 text-xs text-muted">Brak relacji.</p>
                  )}
                  {relationFormOpen ? (
                    <div className="rounded-2xl border border-line bg-panel p-3.5 sm:p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Ten task</p>
                      <p className="mt-1 break-words text-sm font-semibold text-ink">{task.title}</p>
                      <label className="mt-4 block">
                        <span className={labelClass}>Relacja</span>
                        <select
                          value={relationKind}
                          onChange={(event) => setRelationKind(event.target.value as RelationChoice)}
                          aria-label="Rodzaj relacji"
                          className={`${fieldClass} py-2.5`}
                        >
                          {relationChoices.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="mt-4">
                        <span className={labelClass}>Zadanie docelowe</span>
                        {selectedTarget ? (
                          <div className="rounded-xl border border-accent/40 bg-accent-soft px-3 py-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                              Wybrany task docelowy
                            </p>
                            <div className="mt-1 flex items-center justify-between gap-3">
                              <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">
                                {selectedTarget.title}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setRelationTarget('')
                                  setRelationQuery('')
                                }}
                                className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-accent transition hover:bg-panel"
                              >
                                Zmień
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <input
                              value={relationQuery}
                              onChange={(event) => setRelationQuery(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') event.preventDefault()
                              }}
                              placeholder="Szukaj zadania..."
                              aria-label="Szukaj zadania do relacji"
                              className={`${fieldClass} py-2.5`}
                            />
                            {relationSearch ? (
                              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line bg-paper p-1.5">
                                {relationMatches.map((candidate) => {
                                  let meta = ''
                                  if (candidate.status === 'done') meta = 'Zrobione'
                                  else if (candidate.status === 'in_progress') meta = 'W trakcie'
                                  else if (candidate.due_at) meta = formatLocalDate(candidate.due_at)
                                  return (
                                    <button
                                      key={candidate.id}
                                      type="button"
                                      data-relation-result={candidate.id}
                                      onClick={() => setRelationTarget(candidate.id)}
                                      className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left text-sm text-ink transition hover:border-line hover:bg-panel"
                                    >
                                      <span className="min-w-0 flex-1 truncate">{candidate.title}</span>
                                      {meta ? <span className="shrink-0 text-[11px] text-muted">{meta}</span> : null}
                                    </button>
                                  )
                                })}
                                {relationMatches.length === 0 ? (
                                  <p className="px-2 py-3 text-xs text-muted">Brak pasujących zadań.</p>
                                ) : null}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-muted">
                                Wpisz tytuł albo fragment opisu, aby znaleźć zadanie.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void handleAddRelation()
                          }}
                          disabled={relationBusy || !relationTarget}
                          className={`${secondaryButton} flex-1 px-4 py-2.5`}
                        >
                          {relationBusy ? 'Dodaję...' : 'Zapisz relację'}
                        </button>
                        <button type="button" onClick={closeRelationForm} className={secondaryButton}>
                          Anuluj
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRelationFormOpen(true)}
                      className={`${secondaryButton} w-full px-4 py-2.5`}
                    >
                      Dodaj relację
                    </button>
                  )}
                </section>

                <section className="rounded-2xl border border-line bg-paper/40 p-4 sm:p-5">
                  <p className="text-sm font-semibold">Follow-up</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Utwórz następne zadanie w Inboxie i zamknij bieżące. Nowe zadanie dostanie te same tagi i
                    relację „następuje po”, a edytor przełączy się na nie.
                  </p>
                  {followUpFormOpen ? (
                    <div className="mt-4">
                      <label className="block">
                        <span className={labelClass}>Tytuł następnego zadania</span>
                        <input
                          value={followUpTitle}
                          onChange={(event) => setFollowUpTitle(event.target.value)}
                          placeholder="Następne zadanie..."
                          className={`${fieldClass} w-full py-2.5`}
                        />
                      </label>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void handleFollowUp()
                          }}
                          disabled={followUpBusy || !followUpTitle.trim()}
                          className={`${secondaryButton} flex-1 px-4 py-2.5`}
                        >
                          {followUpBusy ? 'Tworzę...' : 'Utwórz następne'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFollowUpFormOpen(false)
                            setFollowUpTitle('')
                          }}
                          className={secondaryButton}
                        >
                          Anuluj
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFollowUpFormOpen(true)}
                      className={`${secondaryButton} mt-3 w-full px-4 py-2.5`}
                    >
                      Dodaj follow-up
                    </button>
                  )}
                </section>

                <section className="rounded-2xl border border-line bg-paper/40 p-4">
                  <p className="mb-3 text-sm font-semibold">Komentarze</p>
                  {sortedComments.length > 0 ? (
                    <ul className="mb-3 space-y-2">
                      {sortedComments.map((comment) => (
                        <li key={comment.id} className="rounded-xl border border-line bg-panel px-3.5 py-2.5">
                          <p className="text-[11px] text-muted">
                            {comment.author_name || comment.author_kind}, {formatLocalDateTime(comment.created)}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm">{comment.body}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mb-3 text-xs text-muted">Brak komentarzy.</p>
                  )}
                  {commentFormOpen ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={commentBody}
                        onChange={(event) => setCommentBody(event.target.value)}
                        placeholder="Dodaj komentarz..."
                        aria-label="Dodaj komentarz"
                        className={`${fieldClass} min-w-0 flex-1 py-2`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void handleAddComment()
                        }}
                        disabled={commentBusy || !commentBody.trim()}
                        className={secondaryButton}
                      >
                        {commentBusy ? 'Dodaję...' : 'Dodaj'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCommentFormOpen(false)
                          setCommentBody('')
                        }}
                        className={secondaryButton}
                      >
                        Anuluj
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCommentFormOpen(true)}
                      className={`${secondaryButton} w-full px-4 py-2.5`}
                    >
                      Dodaj komentarz
                    </button>
                  )}
                </section>

                <section data-testid="task-history" className="rounded-2xl border border-line bg-paper/40 p-4">
                  <p className="mb-3 text-sm font-semibold">Historia zmian</p>
                  {sortedEvents.length > 0 ? (
                    <>
                      <ol className="space-y-2.5">
                        {visibleEvents.map((event) => {
                          const changes = eventChanges(event, sortedTags, allTasks, task.id)
                          return (
                            <li key={event.id} className="rounded-xl border border-line bg-panel px-3.5 py-3">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                <span className="text-xs font-medium text-ink">{actorHistoryLabel(event)}</span>
                                <span className="text-[11px] text-muted">{formatLocalDateTime(event.created)}</span>
                              </div>
                              <p className="mt-1 text-sm font-medium text-ink">{eventLabel(event)}</p>
                              {changes.length > 0 ? (
                                <ul className="mt-1.5 space-y-1">
                                  {changes.map((change, index) => (
                                    <li
                                      key={`${event.id}-${index}`}
                                      className="text-[13px] leading-relaxed text-ink/85"
                                    >
                                      {change.text ? (
                                        <span>
                                          <span className="font-medium">{change.label}:</span> {change.text}
                                        </span>
                                      ) : (
                                        <span>
                                          <span className="font-medium">{change.label}:</span>{' '}
                                          <span className="text-muted">{change.before}</span>
                                          <span className="mx-1 text-muted" aria-hidden="true">
                                            →
                                          </span>
                                          <span className="font-medium text-ink">{change.after}</span>
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </li>
                          )
                        })}
                      </ol>
                      {sortedEvents.length > 5 ? (
                        <button
                          type="button"
                          onClick={() => setHistoryExpanded((current) => !current)}
                          className="mt-3 rounded-xl border border-line bg-panel px-3 py-2 text-xs font-medium text-muted transition hover:text-ink"
                        >
                          {historyExpanded ? 'Pokaż mniej' : `Pokaż wcześniejsze (${hiddenHistoryCount})`}
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-xs text-muted">Brak historii dla tego zadania.</p>
                  )}
                </section>
              </div>
            </div>

            {error ? (
              <p className="mx-4 mb-3 rounded-xl border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger sm:mx-6">
                {error}
              </p>
            ) : null}
            {planningNotice ? (
              <p
                data-testid="planning-notice"
                className="mx-4 mb-3 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn sm:mx-6"
              >
                {planningNotice}
              </p>
            ) : null}

            <footer className="flex shrink-0 items-center border-t border-line bg-paper/70 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              <button
                type="button"
                onClick={() => {
                  void handleDelete()
                }}
                disabled={busy}
                className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2 text-sm font-medium text-danger transition hover:border-danger/40 disabled:opacity-50"
              >
                Usuń
              </button>
            </footer>
          </>
        )}

        {completionPrompt ? (
          <div
            data-testid="completion-prompt"
            role="alertdialog"
            aria-modal="true"
            aria-label={draft.recurrenceKind !== 'none' ? 'Zakończ powtarzalne zadanie' : 'Zakończ zadanie'}
            className="absolute inset-0 z-30 flex items-end justify-center bg-ink/40 p-4 backdrop-blur-[2px] sm:items-center"
          >
            <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-4 shadow-2xl sm:p-5">
              <h3 className="text-base font-semibold text-ink">
                {draft.recurrenceKind !== 'none' ? 'Zakończ powtarzalne zadanie' : 'Zakończ zadanie'}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {draft.recurrenceKind !== 'none' ? (
                  <>
                    Wybierz rozwiązanie.{' '}
                    {completionPrompt.resolution === 'completed'
                      ? 'Po zapisaniu powstanie następne zadanie z kadencji.'
                      : 'Kadencja nie utworzy następnego zadania.'}
                  </>
                ) : (
                  'Zadanie zostanie oznaczone jako zrobione po potwierdzeniu.'
                )}
              </p>
              <label className="mt-3 block">
                <span className={labelClass}>Resolution</span>
                <select
                  aria-label="Resolution zakończenia"
                  value={completionPrompt.resolution}
                  onChange={(event) =>
                    setCompletionPrompt((current) =>
                      current
                        ? { ...current, resolution: event.target.value as Exclude<TaskResolution, ''> }
                        : current,
                    )
                  }
                  className={fieldClass}
                >
                  <option value="completed">Wykonane</option>
                  <option value="won't_do">Odrzucone (won't do)</option>
                  <option value="duplicate">Duplikat</option>
                </select>
              </label>
              {completionPreview ? (
                <div
                  data-testid="cadence-preview"
                  className="mt-3 rounded-xl border border-accent/30 bg-accent-soft/50 p-3 text-sm leading-relaxed text-ink"
                >
                  <p className="font-semibold">Następne zadanie: {draft.title.trim() || task.title}</p>
                  <p className="mt-1 whitespace-pre-line">{formatCadenceSchedule(completionPreview)}</p>
                </div>
              ) : null}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setCompletionPrompt(null)} className={secondaryButton}>
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={confirmCompletion}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover"
                >
                  Zakończ zadanie
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {tagPickerOpen ? (
          <div
            data-testid="tag-picker"
            className="absolute inset-0 z-20 flex flex-col bg-panel"
            aria-label="Wybór tagów"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setTagPickerOpen(false)}
                aria-label="Zamknij wybór tagów"
                className="grid size-10 place-items-center rounded-full border border-line text-muted transition hover:bg-paper hover:text-ink"
              >
                <CloseIcon />
              </button>
              <h2 className="text-base font-semibold">Tagi</h2>
              <button
                type="button"
                onClick={confirmTagPicker}
                aria-label="Zatwierdź tagi"
                className="grid size-10 place-items-center rounded-full bg-accent text-white shadow-sm transition hover:bg-accent-hover"
              >
                <CheckIcon />
              </button>
            </header>
            <div className="shrink-0 px-4 pb-3 sm:px-6">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  value={tagQuery}
                  onChange={(event) => setTagQuery(event.target.value)}
                  placeholder="Szukaj tagu..."
                  aria-label="Szukaj tagu"
                  className="w-full rounded-2xl border border-line bg-paper py-2.5 pl-10 pr-3 text-sm text-ink outline-none placeholder:text-muted/70 focus:border-accent"
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 sm:px-6">
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper/40">
                {filteredTags.map((tag) => {
                  const selected = tagPickerSelection.includes(tag.id)
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      data-testid="tag-picker-row"
                      onClick={() => togglePickerTag(tag.id)}
                      aria-pressed={selected}
                      className="flex min-h-10 w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-ink transition hover:bg-panel"
                    >
                      <span
                        data-testid="tag-picker-color"
                        className={`h-6 w-1 shrink-0 rounded-full ${tagTone(tag).dot}`}
                        aria-hidden="true"
                      />
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition ${
                          selected ? 'border-accent bg-accent text-white' : 'border-muted/40 text-transparent'
                        }`}
                      >
                        {selected ? <CheckIcon className="size-3" /> : null}
                      </span>
                      <span data-testid="tag-picker-name" className="min-w-0 flex-1 truncate font-medium">
                        {tag.name}
                      </span>
                      <span data-testid="tag-picker-count" className="shrink-0 text-xs tabular-nums text-muted">
                        {openTagCounts.get(tag.id) ?? 0}
                      </span>
                    </button>
                  )
                })}
                {filteredTags.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted">
                    {activeSortedTags.length === 0 ? 'Brak tagów.' : 'Brak pasujących tagów.'}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="shrink-0 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              <div className="flex gap-2">
                <input
                  value={tagName}
                  onChange={(event) => setTagName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void handleAddTag()
                    }
                  }}
                  placeholder="Nowy tag"
                  aria-label="Nowy tag"
                  className={`${fieldClass} min-w-0 flex-1 py-2`}
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleAddTag()
                  }}
                  disabled={!tagName.trim() || tagBusy}
                  className={secondaryButton}
                >
                  {tagBusy ? 'Dodaję...' : 'Dodaj tag'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export { TaskEditor }
