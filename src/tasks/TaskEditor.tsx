import { type FormEvent, useState } from 'react'
import { errorMessage } from '../lib/errors.ts'
import type {
  LocalComment,
  LocalEvent,
  LocalRelation,
  LocalTag,
  LocalTask,
  RecurrenceKind,
  RelationKind,
  TaskPriority,
  TaskResolution,
  TaskStatus,
} from '../model.ts'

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
  onCreateRelation: (fromTask: string, toTask: string, kind: RelationKind) => Promise<void>
  onDeleteRelation: (id: string) => Promise<void>
  onCreateFollowUp: (task: LocalTask, title: string) => Promise<void>
  onCreateComment: (taskId: string, body: string) => Promise<void>
}

const resolutionLabels: Record<Exclude<TaskResolution, ''>, string> = {
  completed: 'Wykonane',
  "won't_do": "Odrzucone (won't do)",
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

const pad2 = (value: number) => String(value).padStart(2, '0')

const toDateInput = (value: string) => {
  if (!value) return ''
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : ''
}

const toLocalInput = (value: string) => {
  if (!value) return ''
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const fromDateInput = (value: string) => {
  if (!value) return ''
  return new Date(`${value}T00:00:00.000Z`).toISOString()
}

const fromLocalInput = (value: string) => {
  if (!value) return ''
  return new Date(value).toISOString()
}

const shortDate = (value: string) => value.replace('T', ' ').slice(0, 16)

const relationText = (relation: LocalRelation, taskId: string, otherTitle: string) => {
  if (relation.kind === 'relates_to') return `Powiązane z: ${otherTitle}`
  if (relation.from_task === taskId) {
    if (relation.kind === 'follows') return `Następuje po: ${otherTitle}`
    return `Zablokowane przez: ${otherTitle}`
  }
  if (relation.kind === 'follows') return `Przed: ${otherTitle}`
  return `Blokuje: ${otherTitle}`
}

const eventLabel = (event: LocalEvent) => {
  if (event.action === 'tasks.create') return 'Utworzono zadanie'
  if (event.action === 'tasks.update') return 'Zmieniono zadanie'
  if (event.action === 'task.delete') return 'Ukryto zadanie'
  if (event.action === 'task.restore') return 'Przywrócono zadanie'
  if (event.action === 'comments.create') return 'Dodano komentarz'
  if (event.action === 'task_relations.create') return 'Dodano relację'
  if (event.action === 'task_relations.delete') return 'Usunięto relację'
  if (event.action === 'tags.create') return 'Utworzono tag'
  return event.action
}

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
}: Props) => {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [resolution, setResolution] = useState<TaskResolution>(task.resolution)
  const [priority, setPriority] = useState<TaskPriority>(task.priority)
  const [inbox, setInbox] = useState(task.inbox)
  const [inToday, setInToday] = useState(task.in_today)
  const [selectedTags, setSelectedTags] = useState<string[]>(task.tags ?? [])
  const [availableFrom, setAvailableFrom] = useState(toDateInput(task.available_from))
  const [dueAt, setDueAt] = useState(toLocalInput(task.due_at))
  const [reminderAt, setReminderAt] = useState(toLocalInput(task.reminder_at))
  const [reminderRepeat, setReminderRepeat] = useState(
    String(task.reminder_repeat_minutes > 0 ? task.reminder_repeat_minutes : ''),
  )
  const [recurrenceKind, setRecurrenceKind] = useState<RecurrenceKind>(task.recurrence_kind ?? 'none')
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    String(task.recurrence_interval > 0 ? task.recurrence_interval : ''),
  )
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<string[]>(task.recurrence_weekdays ?? [])
  const [recurrenceDay, setRecurrenceDay] = useState(
    String(task.recurrence_day > 0 ? task.recurrence_day : ''),
  )
  const [recurrenceAnchor, setRecurrenceAnchor] = useState(task.recurrence_anchor ?? '')
  const [tagName, setTagName] = useState('')
  const [tagBusy, setTagBusy] = useState(false)
  const [relationKind, setRelationKind] = useState<RelationKind>('relates_to')
  const [relationTarget, setRelationTarget] = useState('')
  const [relationBusy, setRelationBusy] = useState(false)
  const [followUpTitle, setFollowUpTitle] = useState('')
  const [followUpBusy, setFollowUpBusy] = useState(false)
  const [followUpMessage, setFollowUpMessage] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isDeleted = Boolean(task.deleted_at)
  const canSave = title.trim() !== '' && (status !== 'done' || resolution !== '') && !busy
  const taskRelations = relations.filter((relation) => relation.from_task === task.id || relation.to_task === task.id)
  const otherTasks = allTasks.filter((candidate) => candidate.id !== task.id && !candidate.deleted_at)
  const sortedComments = [...comments].sort((left, right) => left.created.localeCompare(right.created))
  const sortedEvents = [...events].sort((left, right) => right.created.localeCompare(left.created))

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
    setFollowUpBusy(true)
    setError('')
    setFollowUpMessage('')
    try {
      await onCreateFollowUp(task, nextTitle)
      setFollowUpTitle('')
      setFollowUpMessage('Dodano następne zadanie z relacją follows.')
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
        inbox,
        in_today: inToday,
        tags: selectedTags,
        available_from: fromDateInput(availableFrom),
        due_at: fromLocalInput(dueAt),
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
    if (!window.confirm('Ukryć zadanie? Będzie można je przywrócić z widoku Usunięte.')) return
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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 text-zinc-900 shadow-xl dark:bg-zinc-900 dark:text-zinc-100 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold">{isDeleted ? 'Usunięte zadanie' : 'Edytuj zadanie'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            Zamknij
          </button>
        </div>

        {isDeleted ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm">{task.title}</p>
            <p className="text-sm text-zinc-500">Zadanie jest ukryte, ale zostaje w historii.</p>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRestore}
                disabled={busy}
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Przywracanie...' : 'Przywróć'}
              </button>
              <button type="button" onClick={onClose} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
                Anuluj
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Tytuł</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Opis</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Status</span>
                <select
                  value={status}
                  onChange={(event) => handleStatus(event.target.value as TaskStatus)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="open">Otwarte</option>
                  <option value="in_progress">W trakcie</option>
                  <option value="done">Zrobione</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Priorytet</span>
                <select
                  value={priority}
                  onChange={(event) => setPriority(event.target.value as TaskPriority)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="normal">Standardowy</option>
                  <option value="high">Wysoki</option>
                </select>
              </label>
            </div>
            {status === 'done' ? (
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Resolution</span>
                <select
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value as TaskResolution)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="">Wybierz...</option>
                  <option value="completed">Wykonane</option>
                  <option value="won't_do">Odrzucone (won't do)</option>
                  <option value="duplicate">Duplikat</option>
                </select>
              </label>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Dostępne od</span>
                <input
                  type="date"
                  value={availableFrom}
                  onChange={(event) => setAvailableFrom(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Termin</span>
                <input
                  type="datetime-local"
                  value={dueAt}
                  onChange={(event) => setDueAt(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Przypomnienie</span>
                <input
                  type="datetime-local"
                  value={reminderAt}
                  onChange={(event) => setReminderAt(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Powtarzaj co (min)</span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  placeholder="30"
                  value={reminderRepeat}
                  onChange={(event) => setReminderRepeat(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>

            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Kadencja</span>
              <select
                value={recurrenceKind}
                onChange={(event) => setRecurrenceKind(event.target.value as RecurrenceKind)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="none">Brak</option>
                <option value="after_completion">Co N dni po ukończeniu</option>
                <option value="weekdays">W wybrane dni tygodnia</option>
                <option value="day_of_month">W wybrany dzień miesiąca</option>
                <option value="yearly">Co rok w dacie MM-DD</option>
              </select>
            </label>
            {recurrenceKind === 'after_completion' ? (
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Co ile dni</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={recurrenceInterval}
                  onChange={(event) => setRecurrenceInterval(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            ) : null}
            {recurrenceKind === 'weekdays' ? (
              <div className="flex flex-wrap gap-2">
                {weekdayOptions.map(([id, label]) => (
                  <label key={id} className="flex items-center gap-1 rounded-full border border-zinc-300 px-2.5 py-1 text-xs dark:border-zinc-700">
                    <input
                      type="checkbox"
                      checked={recurrenceWeekdays.includes(id)}
                      onChange={() => toggleWeekday(id)}
                      className="size-3.5 accent-blue-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
            ) : null}
            {recurrenceKind === 'day_of_month' ? (
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Dzień miesiąca (1-31)</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={recurrenceDay}
                  onChange={(event) => setRecurrenceDay(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            ) : null}
            {recurrenceKind === 'yearly' ? (
              <label className="block text-sm">
                <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Data roczna (MM-DD)</span>
                <input
                  value={recurrenceAnchor}
                  onChange={(event) => setRecurrenceAnchor(event.target.value)}
                  placeholder="04-30"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            ) : null}

            <div>
              <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Tagi</p>
              <div className="flex flex-wrap gap-2">
                {allTags.map((tag) => (
                  <label key={tag.id} className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-2.5 py-1 text-xs dark:border-zinc-700">
                    <input
                      type="checkbox"
                      checked={selectedTags.includes(tag.id)}
                      onChange={() => toggleTag(tag.id)}
                      className="size-3.5 accent-blue-600"
                    />
                    {tag.name}
                  </label>
                ))}
                {allTags.length === 0 ? <span className="text-xs text-zinc-500">Brak tagów.</span> : null}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={tagName}
                  onChange={(event) => setTagName(event.target.value)}
                  placeholder="Nowy tag"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
                >
                  {tagBusy ? 'Dodaję...' : 'Dodaj tag'}
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Relacje</p>
              {taskRelations.length > 0 ? (
                <ul className="mb-2 space-y-1">
                  {taskRelations.map((relation) => {
                    const otherId = relation.from_task === task.id ? relation.to_task : relation.from_task
                    const otherTitle = allTasks.find((candidate) => candidate.id === otherId)?.title ?? otherId
                    return (
                      <li key={relation.id} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-800">
                        <span>{relationText(relation, task.id, otherTitle)}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteRelation(relation.id)}
                          disabled={relationBusy}
                          className="text-red-600 disabled:opacity-50"
                        >
                          usuń
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mb-2 text-xs text-zinc-500">Brak relacji.</p>
              )}
              <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto]">
                <select
                  value={relationKind}
                  onChange={(event) => setRelationKind(event.target.value as RelationKind)}
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="relates_to">dotyczy</option>
                  <option value="follows">następuje po</option>
                  <option value="blocked">jest blokowane przez</option>
                </select>
                <select
                  value={relationTarget}
                  onChange={(event) => setRelationTarget(event.target.value)}
                  className="min-w-0 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="">Wybierz zadanie...</option>
                  {otherTasks.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddRelation}
                  disabled={relationBusy || !relationTarget}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs disabled:opacity-50 dark:border-zinc-700"
                >
                  {relationBusy ? 'Dodaję...' : 'Dodaj relację'}
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Follow-up</p>
              <div className="flex gap-2">
                <input
                  value={followUpTitle}
                  onChange={(event) => setFollowUpTitle(event.target.value)}
                  placeholder="Następne zadanie..."
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={handleFollowUp}
                  disabled={followUpBusy || !followUpTitle.trim()}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700"
                >
                  {followUpBusy ? 'Tworzę...' : 'Utwórz następne'}
                </button>
              </div>
              {followUpMessage ? <p className="mt-1 text-xs text-green-600">{followUpMessage}</p> : null}
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!inbox}
                  onChange={(event) => setInbox(!event.target.checked)}
                  className="size-4 accent-blue-600"
                />
                To już nie Inbox
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={inToday}
                  onChange={(event) => setInToday(event.target.checked)}
                  className="size-4 accent-blue-600"
                />
                Dodaj do Today
              </label>
            </div>

            <div>
              <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Komentarze</p>
              {sortedComments.length > 0 ? (
                <ul className="mb-2 space-y-2">
                  {sortedComments.map((comment) => (
                    <li key={comment.id} className="rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-800">
                      <p className="text-zinc-500">
                        {comment.author_name || comment.author_kind} · {shortDate(comment.created)}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm">{comment.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-2 text-xs text-zinc-500">Brak komentarzy.</p>
              )}
              <div className="flex gap-2">
                <input
                  value={commentBody}
                  onChange={(event) => setCommentBody(event.target.value)}
                  placeholder="Dodaj komentarz..."
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={handleAddComment}
                  disabled={commentBusy || !commentBody.trim()}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700"
                >
                  {commentBusy ? 'Dodaję...' : 'Dodaj'}
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Historia zmian</p>
              {sortedEvents.length > 0 ? (
                <ul className="space-y-1">
                  {sortedEvents.slice(0, 30).map((event) => (
                    <li key={event.id} className="text-xs text-zinc-500">
                      <span className="text-zinc-700 dark:text-zinc-300">{eventLabel(event)}</span> ·{' '}
                      {event.actor_name || event.actor_kind} · {shortDate(event.created)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-500">Brak historii dla tego zadania.</p>
              )}
            </div>

            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!canSave}
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Zapisywanie...' : 'Zapisz'}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-600 disabled:opacity-50 dark:border-red-900"
              >
                Ukryj
              </button>
            </div>
            {status === 'done' && resolution ? (
              <p className="text-xs text-zinc-500">Zamknięcie zapisze się jako {resolutionLabels[resolution]}.</p>
            ) : null}
          </form>
        )}
      </div>
    </div>
  )
}

export { TaskEditor }
