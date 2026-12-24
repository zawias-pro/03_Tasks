import { type FormEvent, useEffect, useState } from 'react'
import { formatLocalDate, formatLocalDateTime, localDateKey } from '../lib/dates.ts'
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
import { tagTone } from '../ui.ts'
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

type EditorTab = 'details' | 'schedule' | 'links' | 'activity'

const fieldClass =
  'w-full min-w-0 max-w-full rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15'
const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted'
const secondaryButton =
  'rounded-xl border border-line bg-panel px-3.5 py-2 text-sm font-medium text-muted transition hover:border-ink/20 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50'

const resolutionLabels: Record<Exclude<TaskResolution, ''>, string> = {
  completed: 'Wykonane',
  "won't_do": 'Odrzucone (won\'t do)',
  duplicate: 'Duplikat',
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

const editorTabs: Array<{ id: EditorTab; label: string }> = [
  { id: 'details', label: 'Zadanie' },
  { id: 'schedule', label: 'Harmonogram' },
  { id: 'links', label: 'Relacje' },
  { id: 'activity', label: 'Aktywność' },
]

const pad2 = (value: number) => String(value).padStart(2, '0')

const toDateInput = (value: string) => localDateKey(value)

const toLocalInput = (value: string) => {
  if (!value) return ''
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const fromDateInput = (value: string) => {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

const fromLocalInput = (value: string) => {
  if (!value) return ''
  return new Date(value).toISOString()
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
  if (event.action === 'tags.create') return 'Utworzono tag'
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

const eventChanges = (event: LocalEvent, tags: LocalTag[]): EventChange[] => {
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
    { key: 'available_from', label: 'Dostępne od', format: availableHistoryValue },
    { key: 'due_at', label: 'Termin', format: dueHistoryValue },
    { key: 'reminder_at', label: 'Przypomnienie', format: dateHistoryValue },
    {
      key: 'reminder_repeat_minutes',
      label: 'Powtarzanie przypomnienia',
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
  const [tab, setTab] = useState<EditorTab>('details')
  const [historyExpanded, setHistoryExpanded] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [resolution, setResolution] = useState<TaskResolution>(task.resolution)
  const [priority, setPriority] = useState<TaskPriority>(task.priority)
  const [kind, setKind] = useState<TaskKind>(task.kind ?? 'task')
  const [inbox, setInbox] = useState(task.inbox)
  const [inToday, setInToday] = useState(task.in_today)
  const [selectedTags, setSelectedTags] = useState<string[]>(task.tags ?? [])
  const [availableFrom, setAvailableFrom] = useState(toDateInput(task.available_from))
  const [dueAt, setDueAt] = useState(toDateInput(task.due_at))
  const [reminderAt, setReminderAt] = useState(toLocalInput(task.reminder_at))
  const [reminderRepeat, setReminderRepeat] = useState(
    String(task.reminder_repeat_minutes > 0 ? task.reminder_repeat_minutes : ''),
  )
  const [recurrenceKind, setRecurrenceKind] = useState<RecurrenceKind>(task.recurrence_kind ?? 'none')
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    String(task.recurrence_interval > 0 ? task.recurrence_interval : ''),
  )
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<string[]>(task.recurrence_weekdays ?? [])
  const [recurrenceDay, setRecurrenceDay] = useState(String(task.recurrence_day > 0 ? task.recurrence_day : ''))
  const [recurrenceAnchor, setRecurrenceAnchor] = useState(task.recurrence_anchor ?? '')
  const [tagName, setTagName] = useState('')
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  const [tagQuery, setTagQuery] = useState('')
  const [tagBusy, setTagBusy] = useState(false)
  const [relationKind, setRelationKind] = useState<RelationChoice>('relates_to')
  const [relationTarget, setRelationTarget] = useState('')
  const [relationQuery, setRelationQuery] = useState('')
  const [relationBusy, setRelationBusy] = useState(false)
  const [followUpTitle, setFollowUpTitle] = useState('')
  const [followUpBusy, setFollowUpBusy] = useState(false)
  const [commentBody, setCommentBody] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [initialSnapshot] = useState(() =>
    JSON.stringify({
      title: task.title,
      description: task.description,
      status: task.status,
      resolution: task.resolution,
      priority: task.priority,
      kind: task.kind ?? 'task',
      inbox: task.inbox,
      inToday: task.in_today,
      tags: [...(task.tags ?? [])].sort(),
      availableFrom: toDateInput(task.available_from),
      dueAt: toDateInput(task.due_at),
      reminderAt: toLocalInput(task.reminder_at),
      reminderRepeat: String(task.reminder_repeat_minutes > 0 ? task.reminder_repeat_minutes : ''),
      recurrenceKind: task.recurrence_kind ?? 'none',
      recurrenceInterval: String(task.recurrence_interval > 0 ? task.recurrence_interval : ''),
      recurrenceWeekdays: [...(task.recurrence_weekdays ?? [])].sort(),
      recurrenceDay: String(task.recurrence_day > 0 ? task.recurrence_day : ''),
      recurrenceAnchor: task.recurrence_anchor ?? '',
    }),
  )
  const currentSnapshot = JSON.stringify({
    title,
    description,
    status,
    resolution,
    priority,
    kind,
    inbox,
    inToday,
    tags: [...selectedTags].sort(),
    availableFrom,
    dueAt,
    reminderAt,
    reminderRepeat,
    recurrenceKind,
    recurrenceInterval,
    recurrenceWeekdays: [...recurrenceWeekdays].sort(),
    recurrenceDay,
    recurrenceAnchor,
  })
  const dirty = currentSnapshot !== initialSnapshot
  const isDeleted = Boolean(task.deleted_at)
  const canSave = title.trim() !== '' && (status !== 'done' || resolution !== '') && !busy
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
  const selectedTagList = sortedTags.filter((tag) => selectedTags.includes(tag.id))
  const tagSearch = tagQuery.trim().toLocaleLowerCase('pl')
  const filteredTags = sortedTags.filter((tag) => !tagSearch || tag.name.toLocaleLowerCase('pl').includes(tagSearch))
  const sortedComments = [...comments].sort((left, right) => left.created.localeCompare(right.created))
  const sortedEvents = [...events].sort((left, right) => right.created.localeCompare(left.created))
  const visibleEvents = historyExpanded ? sortedEvents.slice(0, 40) : sortedEvents.slice(0, 5)
  const hiddenHistoryCount = Math.min(sortedEvents.length, 40) - 5
  const selectedTarget = relationTarget ? otherTasks.find((candidate) => candidate.id === relationTarget) ?? null : null

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const confirmDiscard = () => !dirty || window.confirm('Masz niezapisane zmiany. Odrzucić je?')

  const requestClose = () => {
    if (confirmDiscard()) onClose()
  }

  const requestOpenTask = (id: string) => {
    if (id === task.id || !confirmDiscard()) return
    onOpenTask(id)
  }

  const handleStatus = (value: TaskStatus) => {
    setStatus(value)
    if (value !== 'done') setResolution('')
  }

  const toggleTag = (id: string) => {
    setSelectedTags((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const toggleWeekday = (id: string) => {
    setRecurrenceWeekdays((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const handleAddTag = async () => {
    const name = tagName.trim()
    if (!name || tagBusy) return
    setTagBusy(true)
    setError('')
    try {
      const tag = await onCreateTag(name)
      setTagName('')
      setSelectedTags((current) => (current.includes(tag.id) ? current : [...current, tag.id]))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setTagBusy(false)
    }
  }

  const handleAddRelation = async () => {
    if (!relationTarget || relationBusy) return
    setRelationBusy(true)
    setError('')
    try {
      await onCreateRelation(task.id, relationTarget, relationKind)
      setRelationTarget('')
      setRelationQuery('')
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

  const handleFollowUp = async () => {
    const nextTitle = followUpTitle.trim()
    if (!nextTitle || followUpBusy) return
    if (!confirmDiscard()) return
    setFollowUpBusy(true)
    setError('')
    try {
      const nextTask = await onCreateFollowUp(task, nextTitle)
      setFollowUpTitle('')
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
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCommentBusy(false)
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSave) return
    setBusy(true)
    setError('')
    let repeatValue = 0
    if (Number(reminderRepeat) > 0) repeatValue = Number(reminderRepeat)
    else if (reminderAt) repeatValue = 30
    try {
      await onSave(task.id, {
        title: title.trim(),
        description,
        status,
        resolution: status === 'done' ? resolution : '',
        priority,
        kind,
        inbox,
        in_today: inToday,
        tags: selectedTags,
        available_from: fromDateInput(availableFrom),
        due_at: fromDateInput(dueAt),
        reminder_at: fromLocalInput(reminderAt),
        reminder_repeat_minutes: repeatValue,
        recurrence_kind: recurrenceKind,
        recurrence_interval: Number(recurrenceInterval) > 0 ? Number(recurrenceInterval) : 0,
        recurrence_weekdays: recurrenceKind === 'weekdays' ? recurrenceWeekdays : [],
        recurrence_day: Number(recurrenceDay) > 0 ? Number(recurrenceDay) : 0,
        recurrence_anchor: recurrenceKind === 'yearly' ? recurrenceAnchor.trim() : '',
      })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Usunąć zadanie? Będzie można je przywrócić z widoku Usunięte.')) return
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

  const closeButton = (
    <button
      type="button"
      onClick={requestClose}
      aria-label="Zamknij"
      title="Zamknij"
      className="grid size-10 shrink-0 place-items-center rounded-xl border border-transparent text-muted transition hover:border-line hover:bg-paper hover:text-ink"
    >
      <CloseIcon />
    </button>
  )

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[2px] md:p-3" role="dialog" aria-modal="true">
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-panel text-ink shadow-2xl md:h-full md:w-[min(700px,100%)] md:rounded-3xl">
        {isDeleted ? (
          <>
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Usunięte</p>
                <h2 className="mt-0.5 text-lg font-semibold">Usunięte zadanie</h2>
              </div>
              {closeButton}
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
                <button type="button" onClick={requestClose} className={secondaryButton}>
                  Anuluj
                </button>
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Zadanie</p>
                <h2 className="mt-0.5 truncate text-lg font-semibold">Edytuj zadanie</h2>
                {dirty ? <p className="mt-0.5 text-xs font-medium text-warn">Niezapisane zmiany</p> : null}
              </div>
              {closeButton}
            </header>

            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-4 sm:px-6" role="tablist" aria-label="Sekcje zadania">
              {editorTabs.map((item) => {
                const active = tab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`relative shrink-0 px-3 py-3 text-sm font-medium transition ${
                      active ? 'text-accent' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                    {active ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" /> : null}
                  </button>
                )
              })}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              {tab === 'details' ? (
                <div className="space-y-5">
                  <label className="block">
                    <span className={labelClass}>Tytuł</span>
                    <input value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} />
                  </label>

                  <section className="min-w-0 rounded-2xl border border-line bg-paper/40 p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">Tagi</p>
                        <p className="text-xs text-muted">Wybierz tagi albo dodaj nowy.</p>
                      </div>
                      <span className="rounded-full bg-panel px-2 py-0.5 text-[10px] font-semibold text-muted">{selectedTags.length} wybrane</span>
                    </div>
                    {selectedTagList.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedTagList.map((tag) => {
                          const tone = tagTone(tag.name)
                          return (
                            <span
                              key={tag.id}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-sm font-medium text-ink"
                            >
                              <span className={`size-2 rounded-full ${tone.dot}`} />
                              <span className="max-w-52 truncate">#{tag.name}</span>
                              <button
                                type="button"
                                onClick={() => toggleTag(tag.id)}
                                aria-label={`Usuń tag ${tag.name}`}
                                className="ml-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted transition hover:bg-panel hover:text-ink"
                              >
                                <CloseIcon className="size-3.5" />
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-line bg-panel px-3 py-2.5 text-xs text-muted">Brak wybranych tagów.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setTagPickerOpen((open) => !open)}
                      aria-expanded={tagPickerOpen}
                      className={`${secondaryButton} mt-3 w-full sm:w-auto`}
                    >
                      {tagPickerOpen ? 'Zwiń tagi' : 'Wybierz tagi'}
                    </button>
                    {tagPickerOpen ? (
                      <div className="mt-3 min-w-0 rounded-xl border border-line bg-panel p-2.5">
                        <input
                          value={tagQuery}
                          onChange={(event) => setTagQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') event.preventDefault()
                          }}
                          placeholder="Szukaj tagu..."
                          aria-label="Szukaj tagu"
                          className={`${fieldClass} py-2`}
                        />
                        <div className="mt-2 max-h-72 space-y-1 overflow-y-auto pr-1">
                          {filteredTags.map((tag) => {
                            const tone = tagTone(tag.name)
                            const selected = selectedTags.includes(tag.id)
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => toggleTag(tag.id)}
                                aria-pressed={selected}
                                className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition ${
                                  selected
                                    ? 'border-accent/40 bg-accent-soft font-medium text-ink'
                                    : 'border-transparent text-ink hover:border-line hover:bg-paper'
                                }`}
                              >
                                <span className={`size-2 shrink-0 rounded-full ${tone.dot}`} />
                                <span className="min-w-0 flex-1 truncate">#{tag.name}</span>
                                {selected ? <span className="text-xs font-semibold text-accent">Wybrany</span> : null}
                              </button>
                            )
                          })}
                          {filteredTags.length === 0 ? <p className="px-2 py-3 text-xs text-muted">Brak pasujących tagów.</p> : null}
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-3 flex gap-2">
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
                        className={`${fieldClass} min-w-0 flex-1 py-2`}
                      />
                      <button type="button" onClick={handleAddTag} className={secondaryButton}>
                        {tagBusy ? 'Dodaję...' : 'Dodaj tag'}
                      </button>
                    </div>
                  </section>

                  <div className="min-w-0">
                    <label htmlFor="task-due-at" className={labelClass}>
                      Termin
                    </label>
                    <input
                      id="task-due-at"
                      type="date"
                      value={dueAt}
                      onChange={(event) => setDueAt(event.target.value)}
                      className={fieldClass}
                    />
                    {dueAt ? (
                      <button
                        type="button"
                        onClick={() => setDueAt('')}
                        className="mt-2 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink"
                      >
                        Wyczyść termin
                      </button>
                    ) : null}
                  </div>

                  <label className="block">
                    <span className={labelClass}>Opis</span>
                    <textarea
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      rows={3}
                      className={`${fieldClass} resize-y`}
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className={labelClass}>Typ</span>
                      <select value={kind} onChange={(event) => setKind(event.target.value as TaskKind)} className={fieldClass}>
                        <option value="task">Zadanie</option>
                        <option value="event">Wydarzenie</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelClass}>Status</span>
                      <select value={status} onChange={(event) => handleStatus(event.target.value as TaskStatus)} className={fieldClass}>
                        <option value="open">Otwarte</option>
                        <option value="in_progress">W trakcie</option>
                        <option value="done">Zrobione</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelClass}>Priorytet</span>
                      <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className={fieldClass}>
                        <option value="normal">Standardowy</option>
                        <option value="high">Wysoki</option>
                      </select>
                    </label>
                    {status === 'done' ? (
                      <label className="block sm:col-span-2">
                        <span className={labelClass}>Resolution</span>
                        <select value={resolution} onChange={(event) => setResolution(event.target.value as TaskResolution)} className={fieldClass}>
                          <option value="">Wybierz...</option>
                          <option value="completed">Wykonane</option>
                          <option value="won't_do">Odrzucone (won't do)</option>
                          <option value="duplicate">Duplikat</option>
                        </select>
                      </label>
                    ) : null}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-paper/40 p-3.5 transition hover:border-accent/40">
                      <input
                        type="checkbox"
                        checked={!inbox}
                        onChange={(event) => setInbox(!event.target.checked)}
                        className="mt-0.5 size-4 accent-[#c96f2e]"
                      />
                      <span>
                        <span className="block text-sm font-medium">Poza Inboxem</span>
                        <span className="text-xs text-muted">Inbox opuszcza się tylko ręcznie.</span>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-paper/40 p-3.5 transition hover:border-accent/40">
                      <input
                        type="checkbox"
                        checked={inToday}
                        onChange={(event) => setInToday(event.target.checked)}
                        className="mt-0.5 size-4 accent-[#c96f2e]"
                      />
                      <span>
                        <span className="block text-sm font-medium">Dodaj do Today</span>
                        <span className="text-xs text-muted">Ręcznie wybrany fokus na dziś.</span>
                      </span>
                    </label>
                  </div>
                </div>
              ) : null}

              {tab === 'schedule' ? (
                <div className="space-y-5">
                  <section className="min-w-0 rounded-2xl border border-line bg-paper/40 p-4">
                    <p className="mb-4 text-sm font-semibold">Dostępność i przypomnienie</p>
                    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="task-available-from" className={labelClass}>
                          Dostępne od
                        </label>
                        <input
                          id="task-available-from"
                          type="date"
                          value={availableFrom}
                          onChange={(event) => setAvailableFrom(event.target.value)}
                          className={fieldClass}
                        />
                        {availableFrom ? (
                          <button
                            type="button"
                            onClick={() => setAvailableFrom('')}
                            className="mt-2 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink"
                          >
                            Wyczyść datę
                          </button>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="task-reminder-at" className={labelClass}>
                          Przypomnienie
                        </label>
                        <input
                          id="task-reminder-at"
                          type="datetime-local"
                          value={reminderAt}
                          onChange={(event) => setReminderAt(event.target.value)}
                          className={fieldClass}
                        />
                        {reminderAt ? (
                          <button
                            type="button"
                            onClick={() => setReminderAt('')}
                            className="mt-2 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink"
                          >
                            Wyczyść przypomnienie
                          </button>
                        ) : null}
                      </div>
                      <label className="block min-w-0">
                        <span className={labelClass}>Powtarzaj co (min)</span>
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          placeholder="30"
                          value={reminderRepeat}
                          onChange={(event) => setReminderRepeat(event.target.value)}
                          className={fieldClass}
                        />
                      </label>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-line bg-paper/40 p-4">
                    <p className="mb-4 text-sm font-semibold">Kadencja</p>
                    <label className="block">
                      <span className={labelClass}>Kadencja</span>
                      <select value={recurrenceKind} onChange={(event) => setRecurrenceKind(event.target.value as RecurrenceKind)} className={fieldClass}>
                        <option value="none">Brak</option>
                        <option value="after_completion">Co N dni po ukończeniu</option>
                        <option value="weekdays">W wybrane dni tygodnia</option>
                        <option value="day_of_month">W wybrany dzień miesiąca</option>
                        <option value="yearly">Co rok w dacie MM-DD</option>
                      </select>
                    </label>
                    {recurrenceKind === 'after_completion' ? (
                      <label className="mt-4 block">
                        <span className={labelClass}>Co ile dni</span>
                        <input
                          type="number"
                          min={1}
                          max={3650}
                          value={recurrenceInterval}
                          onChange={(event) => setRecurrenceInterval(event.target.value)}
                          className={fieldClass}
                        />
                      </label>
                    ) : null}
                    {recurrenceKind === 'weekdays' ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {weekdayOptions.map(([id, label]) => (
                          <label
                            key={id}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                              recurrenceWeekdays.includes(id)
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-line bg-panel text-muted'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={recurrenceWeekdays.includes(id)}
                              onChange={() => toggleWeekday(id)}
                              className="sr-only"
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    ) : null}
                    {recurrenceKind === 'day_of_month' ? (
                      <label className="mt-4 block">
                        <span className={labelClass}>Dzień miesiąca (1-31)</span>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={recurrenceDay}
                          onChange={(event) => setRecurrenceDay(event.target.value)}
                          className={fieldClass}
                        />
                      </label>
                    ) : null}
                    {recurrenceKind === 'yearly' ? (
                      <label className="mt-4 block">
                        <span className={labelClass}>Data roczna (MM-DD)</span>
                        <input
                          value={recurrenceAnchor}
                          onChange={(event) => setRecurrenceAnchor(event.target.value)}
                          placeholder="04-30"
                          className={fieldClass}
                        />
                      </label>
                    ) : null}
                    <p className="mt-3 text-xs leading-relaxed text-muted">
                      Po ukończeniu zadania powstanie kolejne z relacją follows i będzie widoczne po dacie dostępności.
                    </p>
                  </section>
                </div>
              ) : null}

              {tab === 'links' ? (
                <div className="space-y-5">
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
                                onClick={() => requestOpenTask(otherId)}
                                className="group flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg text-left text-ink transition hover:text-accent"
                              >
                                <span className="min-w-0 truncate">{relationText(relation, task.id, otherTitle)}</span>
                                <span className="shrink-0 text-[11px] text-muted transition group-hover:text-accent">Otwórz</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRelation(relation.id)}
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
                      <button
                        type="button"
                        onClick={handleAddRelation}
                        disabled={relationBusy || !relationTarget}
                        className={`${secondaryButton} mt-4 w-full px-4 py-2.5`}
                      >
                        {relationBusy ? 'Dodaję...' : 'Dodaj relację'}
                      </button>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-line bg-paper/40 p-4 sm:p-5">
                    <p className="text-sm font-semibold">Follow-up</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Utwórz następne zadanie w Inboxie. Otworzy się od razu i otrzyma relację „następuje po” z
                      bieżącym zadaniem.
                    </p>
                    <label className="mt-4 block">
                      <span className={labelClass}>Tytuł następnego zadania</span>
                      <input
                        value={followUpTitle}
                        onChange={(event) => setFollowUpTitle(event.target.value)}
                        placeholder="Następne zadanie..."
                        className={`${fieldClass} w-full py-2.5`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleFollowUp}
                      disabled={followUpBusy || !followUpTitle.trim()}
                      className={`${secondaryButton} mt-3 w-full px-4 py-2.5`}
                    >
                      {followUpBusy ? 'Tworzę...' : 'Utwórz następne'}
                    </button>
                  </section>
                </div>
              ) : null}

              {tab === 'activity' ? (
                <div className="space-y-5">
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
                    <div className="flex gap-2">
                      <input
                        value={commentBody}
                        onChange={(event) => setCommentBody(event.target.value)}
                        placeholder="Dodaj komentarz..."
                        className={`${fieldClass} min-w-0 flex-1 py-2`}
                      />
                      <button
                        type="button"
                        onClick={handleAddComment}
                        disabled={commentBusy || !commentBody.trim()}
                        className={secondaryButton}
                      >
                        {commentBusy ? 'Dodaję...' : 'Dodaj'}
                      </button>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-line bg-paper/40 p-4">
                    <p className="mb-3 text-sm font-semibold">Historia zmian</p>
                    {sortedEvents.length > 0 ? (
                      <>
                        <ol className="space-y-2.5">
                          {visibleEvents.map((event) => {
                            const changes = eventChanges(event, sortedTags)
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
              ) : null}
            </div>

            {error ? (
              <p className="mx-5 mb-3 rounded-xl border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger sm:mx-6">{error}</p>
            ) : null}

            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-paper/70 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2 text-sm font-medium text-danger transition hover:border-danger/40 disabled:opacity-50"
              >
                Usuń
              </button>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {status === 'done' && resolution ? (
                  <span className="hidden text-xs text-muted sm:inline">Zapisze jako {resolutionLabels[resolution]}.</span>
                ) : null}
                <button type="button" onClick={requestClose} className={secondaryButton}>
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={!canSave}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Zapisywanie...' : 'Zapisz'}
                </button>
              </div>
            </footer>
          </form>
        )}
      </div>
    </div>
  )
}

export { TaskEditor }
