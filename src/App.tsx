import { type DragEvent, type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LoginForm } from './auth/LoginForm.tsx'
import { SettingsView } from './SettingsView.tsx'
import { db } from './db.ts'
import {
  formatLocalDate,
  formatLocalDateTime,
  formatOptionalLocalDateTime,
  formatWeekRange,
  localDateKey,
  optionalLocalTime,
  weekEndKey,
  weekStartKey,
} from './lib/dates.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import { isDoneExpired } from './lib/visibility.ts'
import { prepareWorkspace } from './lib/workspace.ts'
import type { LocalEvent, LocalTag, LocalTask } from './model.ts'
import { enablePush, hasPushSubscription, pushSupported } from './push.ts'
import { syncNow } from './sync.ts'
import { TaskEditor } from './tasks/TaskEditor.tsx'
import TimelineCalendar from './tasks/TimelineCalendar.tsx'
import { sidebarWeekKeys, taskWeekOccurrence, type WeekOccurrence } from './tasks/weeks.ts'
import { createComment } from './tasks/comments.ts'
import { createTask, restoreTask, softDeleteTask, updateTask } from './tasks/local.ts'
import {
  createFollowUp,
  createRelation,
  createTag,
  deleteRelation,
  renameTag,
  restoreTag,
  setTagColor,
  softDeleteTag,
} from './tasks/relations.ts'
import { tagColorOptions, tagTone } from './ui.ts'

type View = 'inbox' | 'today' | 'week' | 'cadence' | 'timeline' | 'all' | 'deleted' | 'search' | 'settings'
type SortField = 'title' | 'created' | 'updated'
type SortDirection = 'asc' | 'desc'
type TimelineMode = 'list' | 'calendar'
type IconName =
  | 'inbox'
  | 'today'
  | 'week'
  | 'cadence'
  | 'terms'
  | 'all'
  | 'deleted'
  | 'search'
  | 'settings'
  | 'close'
  | 'plus'
  | 'logout'
  | 'bell'
  | 'menu'
  | 'check'
  | 'flag'
  | 'event'
  | 'task'
  | 'tags'

type ToastMessage = {
  id: number
  message: string
  tone: 'success' | 'error'
  actionLabel?: string
  onAction?: () => void
}

const iconPaths: Record<IconName, ReactNode> = {
  inbox: (
    <>
      <path d="M4 13l2.2-7h11.6L20 13v6H4v-6z" />
      <path d="M4 13h4.5l1.2 2h4.6l1.2-2H20" />
    </>
  ),
  today: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
      <path d="M9 15l2 2 4-4" />
    </>
  ),
  week: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16M8 10v10M12 10v10M16 10v10" />
    </>
  ),
  cadence: (
    <>
      <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
      <path d="M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M4 12h16M4 17h7" />
      <circle cx="17" cy="7" r="2" />
      <circle cx="14" cy="17" r="2" />
    </>
  ),
  terms: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </>
  ),
  all: (
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  deleted: <path d="M5 7h14M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  logout: (
    <>
      <path d="M10 5H5v14h5" />
      <path d="M14 8l4 4-4 4M18 12H9" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  check: <path d="M5 12l5 5L20 7" />,
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 5c3-2 5 2 9 0v8c-4 2-6-2-9 0" />
    </>
  ),
  event: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
    </>
  ),
  task: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="3" />
      <path d="M9 9h6M9 13h6" />
    </>
  ),
  tags: (
    <>
      <path d="M20 13l-7 7-9-9V4h7l9 9z" />
      <circle cx="8.5" cy="8.5" r="1" />
    </>
  ),
}

const Icon = ({ name, className = 'size-4' }: { name: IconName; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {iconPaths[name]}
  </svg>
)

const viewLabels: Record<View, string> = {
  inbox: 'Inbox',
  today: 'Today',
  week: 'Tygodnie',
  cadence: 'Kadencje',
  timeline: 'Timeline',
  all: 'Wszystkie zadania',
  deleted: 'Usunięte',
  search: 'Szukaj',
  settings: 'Ustawienia',
}

const headingFor = (tagName: string, view: View, selectedWeek: string) => {
  if (tagName) return `Tag: ${tagName}`
  if (view === 'week') return selectedWeek ? `Tydzień ${formatWeekRange(selectedWeek)}` : 'Tydzień: Brak'
  return viewLabels[view]
}

const viewIcons: Record<View, IconName> = {
  inbox: 'inbox',
  today: 'today',
  week: 'week',
  cadence: 'cadence',
  timeline: 'terms',
  all: 'all',
  deleted: 'deleted',
  search: 'search',
  settings: 'settings',
}

const timelineDayLabel = (dateKey: string, todayKey: string, tomorrowKey: string) => {
  if (dateKey < todayKey) return 'Po terminie'
  if (dateKey === todayKey) return 'Dziś'
  if (dateKey === tomorrowKey) return 'Jutro'
  const date = new Date(`${dateKey}T00:00:00`)
  return new Intl.DateTimeFormat('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(dateKey.slice(0, 4) === todayKey.slice(0, 4) ? {} : { year: 'numeric' }),
  }).format(date)
}

const bottomViewIds: View[] = ['inbox', 'today', 'timeline']
const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'

type VisualViewportBox = { height: number; offsetTop: number }

const initialViewportBox = (): VisualViewportBox => {
  if (typeof window === 'undefined') return { height: 0, offsetTop: 0 }
  return {
    height: window.visualViewport?.height ?? window.innerHeight,
    offsetTop: window.visualViewport?.offsetTop ?? 0,
  }
}

const useBodyScrollLock = (locked: boolean) => {
  useEffect(() => {
    if (!locked) return
    const body = document.body
    const html = document.documentElement
    const scrollY = window.scrollY
    const phone = window.matchMedia('(max-width: 767px)').matches
    const previous = {
      bodyOverflow: body.style.overflow,
      htmlOverflow: html.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
    }
    html.style.overflow = 'hidden'
    if (phone) {
      body.style.overflow = 'hidden'
      body.style.position = 'fixed'
      body.style.top = `-${scrollY}px`
      body.style.width = '100%'
    }
    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.overflow = previous.bodyOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
      window.requestAnimationFrame(() => window.scrollTo(0, scrollY))
    }
  }, [locked])
}

const useVisualViewport = () => {
  const [box, setBox] = useState<VisualViewportBox>(initialViewportBox)
  useEffect(() => {
    const viewport = window.visualViewport
    const update = () => {
      setBox({
        height: viewport?.height ?? window.innerHeight,
        offsetTop: viewport?.offsetTop ?? 0,
      })
    }
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  return box
}

const pluralTasks = (count: number) => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (count === 1) return 'zadanie'
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'zadania'
  return 'zadań'
}

const normalize = (value: string) => value.toLocaleLowerCase('pl')

const syncLabelFor = (online: boolean, pending: number, syncMessage: string) => {
  if (!online) {
    if (pending > 0) return `Offline, ${pending} zmian czeka`
    return 'Offline'
  }
  if (syncMessage) {
    if (pending > 0) return `Błąd synchronizacji, ${pending} czeka`
    return 'Błąd synchronizacji'
  }
  if (pending > 0) return `Do synchronizacji: ${pending}`
  return 'Zsynchronizowane'
}

type SyncState = 'synced' | 'pending' | 'error' | 'offline'

const syncStateFor = (online: boolean, pending: number, syncMessage: string): SyncState => {
  if (!online) return 'offline'
  if (syncMessage) return 'error'
  if (pending > 0) return 'pending'
  return 'synced'
}

const syncDotClasses: Record<SyncState, string> = {
  synced: 'bg-ok',
  pending: 'bg-accent',
  error: 'bg-danger',
  offline: 'bg-warn',
}

const pushButtonLabel = (ready: boolean, busy: boolean) => {
  if (ready) return 'Push włączony'
  if (busy) return 'Włączam...'
  return 'Powiadomienia'
}

type DueState = 'overdue' | 'today' | 'normal' | 'none'

const dueStateFor = (dueDate: string, status: string, today: string): DueState => {
  if (!dueDate) return 'none'
  if (status === 'done') return 'normal'
  if (dueDate < today) return 'overdue'
  if (dueDate === today) return 'today'
  return 'normal'
}

const dueBadgeClasses: Record<DueState, string> = {
  overdue: 'border-danger/30 bg-danger-soft text-danger',
  today: 'border-accent/30 bg-accent-soft text-accent',
  normal: 'border-line bg-paper text-muted',
  none: 'border-line bg-paper text-muted',
}

const eventTouchesTask = (event: LocalEvent, taskId: string) => {
  if (event.entity === 'tasks' && event.entity_id === taskId) return true
  if (event.entity !== 'task_relations') return false
  const raw = event.after_json || event.before_json
  if (!raw) return false
  try {
    const record = JSON.parse(raw) as { from_task?: string; to_task?: string }
    return record.from_task === taskId || record.to_task === taskId
  } catch {
    return false
  }
}

const shortDateLabel = (dateKey: string, todayKey: string) => {
  const date = new Date(`${dateKey}T00:00:00`)
  const sameYear = dateKey.slice(0, 4) === todayKey.slice(0, 4)
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

const shortDueLabel = (dateKey: string, todayKey: string) =>
  dateKey === todayKey ? 'Dziś' : shortDateLabel(dateKey, todayKey)

const App = () => {
  const [authReady, setAuthReady] = useState(false)
  const [userId, setUserId] = useState('')
  const [workspaceId, setWorkspaceId] = useState('')
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [syncMessage, setSyncMessage] = useState('')
  const [capture, setCapture] = useState('')
  const [captureBusy, setCaptureBusy] = useState(false)
  const [captureOpen, setCaptureOpen] = useState(false)
  const [highlightId, setHighlightId] = useState('')
  const [view, setView] = useState<View>('inbox')
  const [selectedWeek, setSelectedWeek] = useState('')
  const [weeksExpanded, setWeeksExpanded] = useState(true)
  const [tagsExpanded, setTagsExpanded] = useState(true)
  const [tagEditingId, setTagEditingId] = useState('')
  const [tagEditName, setTagEditName] = useState('')
  const [tagBusyId, setTagBusyId] = useState('')
  const [dragTarget, setDragTarget] = useState('')
  const [draggingTaskId, setDraggingTaskId] = useState('')
  const [search, setSearch] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [showEvents, setShowEvents] = useState(false)
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('list')
  const [sortField, setSortField] = useState<SortField>('created')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [menuOpen, setMenuOpen] = useState(false)
  const [tagsOpen, setTagsOpen] = useState(false)
  const [tagSheetQuery, setTagSheetQuery] = useState('')
  const [selectedTagId, setSelectedTagId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [clock, setClock] = useState(() => Date.now())
  const [pushReady, setPushReady] = useState(false)
  const [pushAvailable, setPushAvailable] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [navLocked, setNavLocked] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const viewportBox = useVisualViewport()
  const searchRef = useRef<HTMLInputElement>(null)
  const toastCounter = useRef(0)
  const navUnlockTimer = useRef<number | null>(null)
  const highlightTimer = useRef<number | null>(null)
  const cadenceSeededWorkspace = useRef('')
  const cadenceAnnouncedEvents = useRef<Set<string>>(new Set())
  const today = localDateKey(new Date(clock))

  const tasks = useLiveQuery(async () => {
    if (!workspaceId) return []
    const list = await db.tasks.where('workspace').equals(workspaceId).toArray()
    return list.sort((left, right) => right.created.localeCompare(left.created))
  }, [workspaceId]) ?? []
  const pending = useLiveQuery(() => db.outbox.count(), []) ?? 0
  const tags = useLiveQuery(async () => {
    if (!workspaceId) return []
    return db.tags.where('workspace').equals(workspaceId).toArray()
  }, [workspaceId]) ?? []
  const relations = useLiveQuery(async () => {
    if (!workspaceId) return []
    return db.relations.where('workspace').equals(workspaceId).toArray()
  }, [workspaceId]) ?? []
  const comments = useLiveQuery(async () => {
    if (!workspaceId) return []
    return db.comments.where('workspace').equals(workspaceId).toArray()
  }, [workspaceId]) ?? []
  const eventRows = useLiveQuery(async () => {
    if (!workspaceId) return { workspaceId: '', events: [] as LocalEvent[] }
    return {
      workspaceId,
      events: await db.events.where('workspace').equals(workspaceId).toArray(),
    }
  }, [workspaceId])
  const events = eventRows?.events ?? []
  const selected = tasks.find((task) => task.id === selectedId) ?? null
  useBodyScrollLock(Boolean(selected || menuOpen || tagsOpen || captureOpen))

  useEffect(() => {
    const boot = async () => {
      if (pb.authStore.isValid && pb.authStore.record) {
        const uid = pb.authStore.record.id
        setUserId(uid)
        try {
          setWorkspaceId(await prepareWorkspace(uid))
        } catch (caught) {
          setError(errorMessage(caught))
        }
      }
      setAuthReady(true)
    }
    void boot()
  }, [])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(
      () => {
        setToast((current) => (current?.id === toast.id ? null : current))
      },
      toast.actionLabel ? 6000 : 3500,
    )
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(
    () => () => {
      if (navUnlockTimer.current) window.clearTimeout(navUnlockTimer.current)
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current)
    },
    [],
  )

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (editing) return
      if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
        event.preventDefault()
        setView('search')
        setSelectedTagId('')
        setTagEditingId('')
        setTagEditName('')
        setMenuOpen(false)
        setTagsOpen(false)
        setCaptureOpen(false)
        setSearch('')
        window.setTimeout(() => searchRef.current?.focus(), 0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (view !== 'search') return
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [view])

  useEffect(() => {
    if (!workspaceId || !online) return
    let cancelled = false
    const run = async () => {
      const result = await syncNow(workspaceId)
      if (cancelled) return
      setSyncMessage(result.ok ? '' : result.error)
    }
    void run()
    const timer = window.setInterval(() => {
      void run()
    }, 60000)
    const wake = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void run()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
    }
  }, [workspaceId, online])

  useEffect(() => {
    if (!workspaceId || !online || pending === 0) return
    let cancelled = false
    void syncNow(workspaceId).then((result) => {
      if (!cancelled) setSyncMessage(result.ok ? '' : result.error)
    })
    return () => {
      cancelled = true
    }
  }, [workspaceId, online, pending])

  useEffect(() => {
    if (!workspaceId || !import.meta.env.PROD || !pushSupported()) return
    let cancelled = false
    void hasPushSubscription().then((value) => {
      if (cancelled) return
      setPushAvailable(true)
      setPushReady(value)
    })
    return () => {
      cancelled = true
    }
  }, [workspaceId])

  useEffect(() => {
    if (!workspaceId) return
    const params = new URLSearchParams(window.location.search)
    const action = params.get('reminderAction')
    const taskId = params.get('taskId')
    if (!taskId) return
    let cancelled = false
    const apply = async () => {
      const task = await db.tasks.get(taskId)
      if (!task || cancelled) return
      if (action === 'done') {
        await updateTask(taskId, { status: 'done', resolution: 'completed' })
      } else if (action === 'snooze') {
        await updateTask(taskId, { reminder_snoozed_until: new Date(Date.now() + 10 * 60000).toISOString() })
      }
      setSelectedId(taskId)
      window.history.replaceState({}, '', window.location.pathname)
    }
    void apply()
    return () => {
      cancelled = true
    }
  }, [workspaceId])

  const notify = (message: string, options: { tone?: 'success' | 'error'; actionLabel?: string; onAction?: () => void } = {}) => {
    toastCounter.current += 1
    setToast({
      id: toastCounter.current,
      message,
      tone: options.tone ?? 'success',
      actionLabel: options.actionLabel,
      onAction: options.onAction,
    })
  }

  useEffect(() => {
    if (!workspaceId || !eventRows || eventRows.workspaceId !== workspaceId) return
    const cadenceEvents = eventRows.events.filter(
      (event) => event.action === 'cadence.created' && event.entity === 'tasks',
    )
    if (cadenceSeededWorkspace.current !== workspaceId) {
      cadenceSeededWorkspace.current = workspaceId
      cadenceAnnouncedEvents.current = new Set(cadenceEvents.map((event) => event.id))
      return
    }
    for (const event of cadenceEvents) {
      if (cadenceAnnouncedEvents.current.has(event.id)) continue
      cadenceAnnouncedEvents.current.add(event.id)
      let data: {
        next_task_id?: string
        title?: string
        kind?: string
        available_from?: string
        due_at?: string
        starts_at?: string
        ends_at?: string
        reminder_at?: string
        reminder_repeat_minutes?: number
      }
      try {
        data = JSON.parse(event.after_json) as typeof data
      } catch {
        continue
      }
      const repeat = Number(data.reminder_repeat_minutes) > 0 ? Number(data.reminder_repeat_minutes) : 0
      const reminder = data.reminder_at
        ? `Przypomnienie: ${formatLocalDateTime(data.reminder_at)}${repeat > 0 ? ` (co ${repeat} min)` : ''}`
        : 'Przypomnienie: brak'
      const scheduleParts =
        data.kind === 'event'
          ? [
              `Początek: ${data.starts_at ? formatOptionalLocalDateTime(data.starts_at) : 'brak'}`,
              `Koniec: ${data.ends_at ? formatOptionalLocalDateTime(data.ends_at) : 'brak'}`,
            ]
          : [
              `Od: ${data.available_from ? formatLocalDate(data.available_from) : 'brak'}`,
              `Deadline: ${data.due_at ? formatLocalDate(data.due_at) : 'brak'}`,
            ]
      const message = [
        `Następne zadanie: ${data.title ?? ''}`.trim(),
        ...scheduleParts,
        reminder,
      ].join(', ')
      const nextId = data.next_task_id ?? ''
      notify(
        message,
        nextId
          ? {
              actionLabel: 'Otwórz',
              onAction: () => setSelectedId(nextId),
            }
          : {},
      )
    }
  }, [workspaceId, eventRows])

  const handleAuthenticated = (uid: string) => {
    setUserId(uid)
    setError('')
    void prepareWorkspace(uid)
      .then((wid) => setWorkspaceId(wid))
      .catch((caught) => setError(errorMessage(caught)))
  }

  const handleLogout = () => {
    pb.authStore.clear()
    setUserId('')
    setWorkspaceId('')
    setSelectedId('')
    setSearch('')
    setShowDone(false)
    setShowEvents(false)
    setTimelineMode('list')
    setSelectedWeek('')
    setTagEditingId('')
    setTagEditName('')
    setDragTarget('')
    setDraggingTaskId('')
    setMenuOpen(false)
    setTagsOpen(false)
    setTagSheetQuery('')
    setCaptureOpen(false)
    setHighlightId('')
    if (highlightTimer.current) {
      window.clearTimeout(highlightTimer.current)
      highlightTimer.current = null
    }
    setSelectedTagId('')
    setError('')
    setSyncMessage('')
    setPushReady(false)
    setToast(null)
    cadenceSeededWorkspace.current = ''
    cadenceAnnouncedEvents.current = new Set()
  }

  const handleEnablePush = async () => {
    if (!userId || !workspaceId || pushBusy) return
    setPushBusy(true)
    try {
      await enablePush(userId, workspaceId)
      setPushReady(true)
      notify('Powiadomienia włączone')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    } finally {
      setPushBusy(false)
    }
  }

  const handleCapture = async (event: FormEvent) => {
    event.preventDefault()
    const title = capture.trim()
    if (!title || captureBusy || !workspaceId) return
    setCaptureBusy(true)
    setError('')
    try {
      const task = await createTask(workspaceId, title)
      setCapture('')
      setCaptureOpen(false)
      setView('inbox')
      setSelectedTagId('')
      setTagEditingId('')
      setTagEditName('')
      setSearch('')
      setMenuOpen(false)
      setTagsOpen(false)
      setHighlightId(task.id)
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current)
      highlightTimer.current = window.setTimeout(() => setHighlightId(''), 3000)
      notify('Dodano zadanie')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCaptureBusy(false)
    }
  }

  const handleRestoreDeleted = async (id: string) => {
    try {
      await restoreTask(id)
      notify('Przywrócono zadanie')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  const handleRestoreTag = async (id: string) => {
    try {
      await restoreTag(id)
      notify('Przywrócono tag')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  const handleArchiveTag = async (tag: LocalTag) => {
    const activeCount = tasks.filter(
      (task) => !task.deleted_at && (task.tags ?? []).includes(tag.id),
    ).length
    const deletedCount = tasks.filter(
      (task) => Boolean(task.deleted_at) && (task.tags ?? []).includes(tag.id),
    ).length
    const confirmed = window.confirm(
      `Zarchiwizować tag „${tag.name}”? Aktywne zadania: ${activeCount}, usunięte: ${deletedCount}. Zniknie z list, ale zadania i historia zostaną.`,
    )
    if (!confirmed) return
    try {
      await softDeleteTag(tag.id)
      if (selectedTagId === tag.id) {
        setSelectedTagId('')
        setTagEditingId('')
        setTagEditName('')
      }
      notify('Zarchiwizowano tag', {
        actionLabel: 'Cofnij',
        onAction: () => {
          void handleRestoreTag(tag.id)
        },
      })
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  const handleRenameTag = async (id: string, name: string) => {
    try {
      await renameTag(id, name)
      notify('Zmieniono nazwę tagu')
      return true
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
      return false
    }
  }

  const handleTagColor = async (id: string, color: string) => {
    try {
      await setTagColor(id, color)
      notify('Zmieniono kolor tagu')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  if (!authReady) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-muted">Ładowanie...</div>
  }
  if (!userId) return <LoginForm onAuthenticated={handleAuthenticated} />

  const tagById = new Map(tags.map((tag) => [tag.id, tag]))
  const orderedTags = tags
    .filter((tag) => !tag.deleted_at)
    .sort((left, right) => left.name.localeCompare(right.name, 'pl'))
  const archivedTags = tags
    .filter((tag) => Boolean(tag.deleted_at))
    .sort((left, right) => left.name.localeCompare(right.name, 'pl'))
  const tagSheetSearch = tagSheetQuery.trim().toLocaleLowerCase('pl')
  const visibleSheetTags = orderedTags.filter(
    (tag) => !tagSheetSearch || tag.name.toLocaleLowerCase('pl').includes(tagSheetSearch),
  )
  const selectedTagCandidate = selectedTagId ? tagById.get(selectedTagId) ?? null : null
  const selectedTag = selectedTagCandidate && !selectedTagCandidate.deleted_at ? selectedTagCandidate : null
  const activeTagId = selectedTag?.id ?? ''
  const query = normalize(search.trim())
  const expiredDone = (task: LocalTask) => isDoneExpired(task, clock)
  const kindVisible = (task: LocalTask) => showEvents || (task.kind ?? 'task') !== 'event'
  const futureAvailable = (task: LocalTask) =>
    (task.kind ?? 'task') !== 'event' && Boolean(task.available_from) && localDateKey(task.available_from) > today
  const currentWeekKey = weekStartKey(today)
  const weekKeys = sidebarWeekKeys(tasks, currentWeekKey)
  if (view === 'week' && selectedWeek && !weekKeys.includes(selectedWeek)) {
    weekKeys.push(selectedWeek)
    weekKeys.sort()
  }
  const taskInWeek = (task: LocalTask, weekKey: string) => {
    if (task.deleted_at) return false
    if (!weekKey) {
      return (
        (task.kind ?? 'task') !== 'event' &&
        !task.planned_week &&
        !futureAvailable(task) &&
        !expiredDone(task)
      )
    }
    if (expiredDone(task)) return false
    return taskWeekOccurrence(task, weekKey) !== null
  }
  const weekCounts = new Map(weekKeys.map((weekKey) => [weekKey, tasks.filter((task) => taskInWeek(task, weekKey)).length]))
  const noWeekCount = tasks.filter((task) => taskInWeek(task, '')).length
  const tagCounts = new Map<string, number>()
  for (const task of tasks) {
    if (task.deleted_at) continue
    if (!kindVisible(task)) continue
    if (!showDone && expiredDone(task)) continue
    for (const tagId of new Set(task.tags ?? [])) {
      if (tagById.get(tagId)?.deleted_at) continue
      tagCounts.set(tagId, (tagCounts.get(tagId) ?? 0) + 1)
    }
  }

  const inboxCount = tasks.filter((task) => !task.deleted_at && kindVisible(task) && !expiredDone(task) && !futureAvailable(task) && task.inbox).length
  const todayCount = tasks.filter((task) => !task.deleted_at && kindVisible(task) && !expiredDone(task) && !futureAvailable(task) && task.in_today).length
  const cadenceCount = tasks.filter(
    (task) =>
      !task.deleted_at &&
      kindVisible(task) &&
      !expiredDone(task) &&
      (task.recurrence_kind ?? 'none') !== 'none',
  ).length
  const timelineAnchor = (task: LocalTask) =>
    (task.kind ?? 'task') === 'event' ? task.starts_at || task.due_at : task.due_at
  const timelineCount = tasks.filter(
    (task) => !task.deleted_at && kindVisible(task) && !expiredDone(task) && !futureAvailable(task) && Boolean(timelineAnchor(task)),
  ).length
  const allCount = tasks.filter(
    (task) => !task.deleted_at && kindVisible(task) && (showDone || !expiredDone(task)),
  ).length
  const deletedCount = tasks.filter((task) => Boolean(task.deleted_at)).length

  const matchesQuery = (task: LocalTask) => {
    if (!query) return true
    const tagText = (task.tags ?? []).map((tagId) => {
      const tag = tagById.get(tagId)
      return tag && !tag.deleted_at ? tag.name : ''
    })
    return [task.title, task.description, ...tagText].some((text) => normalize(text).includes(query))
  }

  const visibleTasks = tasks.filter((task) => {
    if (view === 'search') {
      if (!query || task.deleted_at) return false
      if (!kindVisible(task)) return false
      if (task.status === 'done' && !showDone) return false
      return matchesQuery(task)
    }
    if (activeTagId && !(task.tags ?? []).includes(activeTagId)) return false
    if (view === 'deleted') return Boolean(task.deleted_at)
    if (view === 'week') return taskInWeek(task, selectedWeek)
    if (task.deleted_at) return false
    if (!kindVisible(task)) return false
    if (view === 'all') {
      if (!showDone && expiredDone(task)) return false
    } else if (expiredDone(task)) {
      return false
    }
    if (futureAvailable(task) && (view === 'inbox' || view === 'today' || view === 'timeline')) return false
    if (view === 'inbox') return task.inbox
    if (view === 'today') return task.in_today
    if (view === 'cadence') return (task.recurrence_kind ?? 'none') !== 'none'
    if (view === 'timeline') return Boolean(timelineAnchor(task))
    if (view === 'settings') return false
    return true
  })

  const compareTasks = (left: LocalTask, right: LocalTask) => {
    const comparison =
      sortField === 'title'
        ? left.title.localeCompare(right.title, 'pl', { sensitivity: 'base' })
        : left[sortField].localeCompare(right[sortField])
    const tied = comparison !== 0 ? comparison : left.title.localeCompare(right.title, 'pl', { sensitivity: 'base' })
    return sortDirection === 'asc' ? tied : -tied
  }
  const orderedTasks = [...visibleTasks].sort(compareTasks)
  const tomorrowDate = new Date(`${today}T00:00:00`)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrow = localDateKey(tomorrowDate)
  const timelineGroups: Array<{ key: string; label: string; tasks: LocalTask[] }> = []
  const showTimeline = view === 'timeline'
  let emptyListMessage = 'Brak zadań w tym widoku.'
  if (view === 'search') emptyListMessage = query ? 'Brak pasujących zadań.' : 'Wpisz frazę, aby wyszukać zadania.'
  else if (view === 'deleted') emptyListMessage = 'Brak usuniętych zadań.'
  else if (view === 'cadence') emptyListMessage = 'Brak zadań z kadencją.'
  else if (view === 'week') emptyListMessage = selectedWeek ? 'Brak zadań w tym tygodniu.' : 'Brak zadań bez tygodnia.'
  if (showTimeline) {
    const sorted = [...visibleTasks].sort(
      (left, right) => timelineAnchor(left).localeCompare(timelineAnchor(right)) || left.title.localeCompare(right.title, 'pl'),
    )
    for (const task of sorted) {
      const dayKey = localDateKey(timelineAnchor(task))
      const groupKey = dayKey < today ? 'overdue' : dayKey
      let group = timelineGroups.find((item) => item.key === groupKey)
      if (!group) {
        group = {
          key: groupKey,
          label: groupKey === 'overdue' ? 'Po terminie' : timelineDayLabel(groupKey, today, tomorrow),
          tasks: [],
        }
        timelineGroups.push(group)
      }
      group.tasks.push(task)
    }
    for (const group of timelineGroups) group.tasks.sort(compareTasks)
  }
  const timelineHeadingClass = (groupKey: string) => {
    if (groupKey === 'overdue') return 'text-danger'
    if (groupKey === today) return 'text-accent'
    return 'text-muted'
  }

  type SidebarTab = { id: View; label: string; count?: number }
  const allTabs: SidebarTab[] = [
    { id: 'inbox', label: viewLabels.inbox, count: inboxCount },
    { id: 'today', label: viewLabels.today, count: todayCount },
    { id: 'cadence', label: viewLabels.cadence, count: cadenceCount },
    { id: 'timeline', label: viewLabels.timeline, count: timelineCount },
    { id: 'all', label: viewLabels.all, count: allCount },
    { id: 'search', label: viewLabels.search, count: view === 'search' ? orderedTasks.length : 0 },
    { id: 'deleted', label: viewLabels.deleted, count: deletedCount },
  ]
  const primaryTabs = allTabs.filter((tab) => tab.id !== 'deleted')
  const menuTabs = allTabs.filter((tab) => !bottomViewIds.includes(tab.id))
  const bottomTabs = allTabs.filter((tab) => bottomViewIds.includes(tab.id))
  const syncLabel = syncLabelFor(online, pending, syncMessage)
  const syncState = syncStateFor(online, pending, syncMessage)
  const syncNeedsAttention = syncState !== 'synced'
  const heading = headingFor(selectedTag?.name ?? '', view, selectedWeek)
  const tagsActive = tagsOpen || Boolean(activeTagId)
  const menuActive = menuOpen || (!bottomViewIds.includes(view) && !activeTagId)
  const email = pb.authStore.record?.email ?? ''
  const showCaptureForm = view === 'inbox' && !activeTagId
  const wideLayout = view === 'timeline' && timelineMode === 'calendar'

  const navigate = (nextView: View) => {
    setView(nextView)
    setSelectedTagId('')
    setTagEditingId('')
    setTagEditName('')
    setMenuOpen(false)
    setTagsOpen(false)
    setCaptureOpen(false)
    setSearch('')
  }

  const selectTag = (tagId: string) => {
    setSelectedTagId((current) => (current === tagId ? '' : tagId))
    setView('all')
    setTagEditingId('')
    setTagEditName('')
    setMenuOpen(false)
    setTagsOpen(false)
    setCaptureOpen(false)
    setTagSheetQuery('')
    setSearch('')
  }

  const selectWeek = (weekKey: string) => {
    setSelectedWeek(weekKey)
    setView('week')
    setSelectedTagId('')
    setTagEditingId('')
    setTagEditName('')
    setMenuOpen(false)
    setTagsOpen(false)
    setCaptureOpen(false)
    setSearch('')
  }

  const resolveDraggedTaskId = (event: DragEvent<HTMLElement>) =>
    event.dataTransfer.getData('application/x-task-id') ||
    event.dataTransfer.getData('text/plain') ||
    draggingTaskId

  const handleDragOver = (event: DragEvent<HTMLElement>, target: string) => {
    const types = Array.from(event.dataTransfer.types ?? [])
    if (!draggingTaskId && !types.includes('application/x-task-id')) return
    const dragged = draggingTaskId ? tasks.find((task) => task.id === draggingTaskId) ?? null : null
    if (dragged) {
      if (dragged.deleted_at || dragged.status === 'done') {
        setDragTarget('')
        return
      }
      if (target.startsWith('week:')) {
        if ((dragged.kind ?? 'task') === 'event') {
          setDragTarget('')
          return
        }
        const weekKey = target === 'week:none' ? '' : target.slice(5)
        if ((dragged.planned_week || '') === weekKey) {
          setDragTarget('')
          return
        }
      } else if (target.startsWith('tag:')) {
        const tagId = target.slice(4)
        if ((dragged.tags ?? []).includes(tagId)) {
          setDragTarget('')
          return
        }
      }
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    let highlight = true
    if (dragged && target.startsWith('week:')) {
      const weekKey = target === 'week:none' ? '' : target.slice(5)
      const available = dragged.available_from ? localDateKey(dragged.available_from) : ''
      if (weekKey && available && weekEndKey(weekKey) < available) highlight = false
    }
    setDragTarget(highlight ? target : '')
  }

  const handleDragLeave = (event: DragEvent<HTMLElement>, target: string) => {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget.contains(next)) return
    setDragTarget((current) => (current === target ? '' : current))
  }

  const handleDropOnTag = async (event: DragEvent<HTMLElement>, tagId: string) => {
    event.preventDefault()
    const taskId = resolveDraggedTaskId(event)
    setDragTarget('')
    setDraggingTaskId('')
    if (!taskId) return
    const task = tasks.find((item) => item.id === taskId)
    if (!task || task.deleted_at || task.status === 'done') return
    if ((task.tags ?? []).includes(tagId)) return
    setError('')
    try {
      await updateTask(taskId, { tags: [...(task.tags ?? []), tagId] })
      notify('Dodano tag')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  const handleDropOnWeek = async (event: DragEvent<HTMLElement>, weekKey: string) => {
    event.preventDefault()
    const taskId = resolveDraggedTaskId(event)
    setDragTarget('')
    setDraggingTaskId('')
    if (!taskId) return
    const task = tasks.find((item) => item.id === taskId)
    if (!task || task.deleted_at || task.status === 'done') return
    if ((task.kind ?? 'task') === 'event') {
      notify('Wydarzenie nie może być przypisane do tygodnia.', { tone: 'error' })
      return
    }
    if ((task.planned_week || '') === weekKey) return
    setError('')
    try {
      await updateTask(taskId, { planned_week: weekKey })
      notify(weekKey ? 'Przypisano do tygodnia' : 'Usunięto z tygodnia')
    } catch (caught) {
      notify(errorMessage(caught), { tone: 'error' })
    }
  }

  const startTagRename = (tag: LocalTag) => {
    setTagEditingId(tag.id)
    setTagEditName(tag.name)
  }

  const saveTagRename = async (tag: LocalTag) => {
    if (tagBusyId === tag.id) return
    const trimmed = tagEditName.trim()
    if (trimmed === tag.name) {
      setTagEditingId('')
      return
    }
    setTagBusyId(tag.id)
    const ok = await handleRenameTag(tag.id, trimmed)
    setTagBusyId('')
    if (ok) setTagEditingId('')
  }

  const closeEditor = () => {
    setSelectedId('')
    setNavLocked(true)
    if (navUnlockTimer.current) window.clearTimeout(navUnlockTimer.current)
    navUnlockTimer.current = window.setTimeout(() => setNavLocked(false), 400)
  }

  const renderTaskCard = (task: LocalTask, action?: ReactNode, weekOccurrence?: WeekOccurrence) => {
    const dueDate = task.due_at ? localDateKey(task.due_at) : ''
    const availableDate = task.available_from ? localDateKey(task.available_from) : ''
    const dueState = dueStateFor(dueDate, task.status, today)
    const highlighted = task.id === highlightId
    const done = task.status === 'done'
    const isEvent = (task.kind ?? 'task') === 'event'
    const high = task.priority === 'high'
    const unavailable = view !== 'week' && futureAvailable(task)
    const startsDate = isEvent && task.starts_at ? localDateKey(task.starts_at) : ''
    const startsTime = isEvent && task.starts_at ? optionalLocalTime(task.starts_at) : ''
    const endsDate = isEvent && task.ends_at ? localDateKey(task.ends_at) : ''
    const endsTime = isEvent && task.ends_at ? optionalLocalTime(task.ends_at) : ''
    const taskTags = (task.tags ?? [])
      .map((tagId) => tagById.get(tagId))
      .filter((tag): tag is LocalTag => Boolean(tag && !tag.deleted_at))
    const dateBadge = 'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-none'
    let rowSurface = ''
    if (done) rowSurface = 'bg-paper/50'
    if (high && !done) rowSurface = 'bg-accent-soft/50'
    if (highlighted) rowSurface = 'bg-accent-soft/70 ring-1 ring-inset ring-accent/25'
    if (unavailable) rowSurface += ' opacity-50'
    const kindLabel = isEvent ? 'Wydarzenie' : 'Zadanie'
    const priorityLabel = high ? 'ważny priorytet' : 'standardowy priorytet'
    let indicatorTone = high ? 'text-accent' : 'text-muted'
    if (done) indicatorTone = high ? 'text-accent/60' : 'text-muted/60'
    let titleTone = 'text-ink'
    if (done) titleTone = 'text-muted line-through decoration-muted/70'
    else if (unavailable) titleTone = 'text-muted'
    let rowDates: ReactNode = null
    if (isEvent) {
      if (startsDate || endsDate) {
        rowDates = (
          <span
            data-testid="task-row-dates"
            className={`flex shrink-0 flex-col items-end gap-1 ${done ? 'opacity-60' : ''}`}
          >
            {startsDate ? (
              <span
                data-starts={startsDate}
                title={`Początek: ${formatOptionalLocalDateTime(task.starts_at)}`}
                className={`${dateBadge} border-line bg-paper text-muted`}
              >
                Początek {shortDateLabel(startsDate, today)}
                {startsTime ? ` ${startsTime}` : ''}
              </span>
            ) : null}
            {endsDate ? (
              <span
                data-ends={endsDate}
                title={`Koniec: ${formatOptionalLocalDateTime(task.ends_at)}`}
                className={`${dateBadge} border-line bg-paper text-muted`}
              >
                Koniec {shortDateLabel(endsDate, today)}
                {endsTime ? ` ${endsTime}` : ''}
              </span>
            ) : null}
          </span>
        )
      }
    } else if (availableDate || dueDate) {
      rowDates = (
        <span
          data-testid="task-row-dates"
          className={`flex shrink-0 flex-col items-end gap-1 ${done ? 'opacity-60' : ''}`}
        >
          {availableDate ? (
            <span
              data-available-from={availableDate}
              title={`Od: ${availableDate}`}
              className={`${dateBadge} border-line bg-paper text-muted`}
            >
              Od {shortDateLabel(availableDate, today)}
            </span>
          ) : null}
          {dueDate ? (
            <span
              data-due={dueDate}
              title={`Deadline: ${dueDate}`}
              className={`${dateBadge} ${dueBadgeClasses[dueState]}`}
            >
              Deadline {shortDueLabel(dueDate, today)}
            </span>
          ) : null}
        </span>
      )
    }
    return (
      <li
        key={task.id}
        data-highlighted={highlighted ? 'true' : undefined}
        data-row-priority={task.priority}
        draggable={!task.deleted_at && task.status !== 'done'}
        onDragStart={(event) => {
          event.dataTransfer.setData('application/x-task-id', task.id)
          event.dataTransfer.setData('text/plain', task.id)
          event.dataTransfer.effectAllowed = 'move'
          setDraggingTaskId(task.id)
        }}
        onDragEnd={() => {
          setDraggingTaskId('')
          setDragTarget('')
        }}
        className={`flex items-stretch transition ${rowSurface}`}
      >
        <button
          type="button"
          data-status={task.status}
          data-highlighted={highlighted ? 'true' : undefined}
          data-unavailable={unavailable ? 'true' : undefined}
          data-week-occurrence={weekOccurrence}
          onClick={() => setSelectedId(task.id)}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left transition hover:text-accent md:px-4"
        >
          <span
            data-list-indicator
            data-kind={isEvent ? 'event' : 'task'}
            data-priority={task.priority}
            role="img"
            aria-label={`${kindLabel}, ${priorityLabel}`}
            title={`${kindLabel}, ${priorityLabel}`}
            className={`grid size-5 shrink-0 place-items-center ${indicatorTone}`}
          >
            <Icon name={isEvent ? 'event' : 'task'} className="size-[18px]" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex min-w-0 items-center gap-2">
              <span
                title={task.title}
                className={`block min-w-0 flex-1 truncate text-sm font-medium leading-snug md:text-[15px] ${titleTone}`}
              >
                {task.title}
              </span>
              {weekOccurrence === 'auto' ? (
                <span
                  data-testid="week-auto-badge"
                  title="Powiązanie z terminu, automatyczne"
                  className="shrink-0 rounded-full border border-line bg-paper px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted"
                >
                  Automatycznie
                </span>
              ) : null}
              {task.in_today ? (
                <span
                  data-today-badge
                  className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-accent"
                >
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                  Today
                  {task.today_time ? (
                    <span data-today-time className="normal-case tracking-normal tabular-nums">
                      {task.today_time}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </span>
            {taskTags.length > 0 ? (
              <span
                data-testid="task-row-tags"
                className={`flex flex-wrap items-center gap-1 ${done ? 'opacity-60' : ''}`}
              >
                {taskTags.map((tag) => (
                  <span
                    key={tag.id}
                    data-tag-badge={tag.id}
                    title={`#${tag.name}`}
                    className={`inline-block max-w-[12rem] truncate rounded-full px-2 py-0.5 text-[10px] font-medium leading-none ${tagTone(tag).pill}`}
                  >
                    #{tag.name}
                  </span>
                ))}
              </span>
            ) : null}
          </span>
          {rowDates}
        </button>
        {action}
      </li>
    )
  }

  const renderSidebarTab = (tab: SidebarTab) => {
    const active = view === tab.id && !activeTagId
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => navigate(tab.id)}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${
          active ? 'bg-forest-hover text-white' : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
        }`}
      >
        <Icon name={viewIcons[tab.id]} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{tab.label}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
            active ? 'bg-cream/15 text-cream' : 'bg-cream/5 text-sage'
          }`}
        >
          {tab.count ?? 0}
        </span>
      </button>
    )
  }

  return (
    <div className="flex min-h-dvh text-ink">
      <aside className="sticky top-0 hidden h-dvh w-80 shrink-0 flex-col overflow-y-auto overscroll-contain bg-forest text-cream md:flex">
        <div className="shrink-0 px-5 pb-3 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-xl bg-accent text-xs font-bold text-white">03</span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">03_Tasks</p>
              <p data-testid="app-version" className="text-[11px] text-sage">
                {appVersion}
              </p>
            </div>
          </div>
        </div>

        <nav className="shrink-0 space-y-0.5 px-3" aria-label="Widoki">
          {primaryTabs.filter((tab) => tab.id === 'inbox' || tab.id === 'today').map(renderSidebarTab)}

          <div data-testid="sidebar-weeks">
            <button
              type="button"
              aria-expanded={weeksExpanded}
              aria-controls="sidebar-weeks-list"
              onClick={() => setWeeksExpanded((current) => !current)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-sage transition hover:bg-forest-hover/60 hover:text-cream"
            >
              <Icon name="week" className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">Tygodnie</span>
              <span className="text-[10px] text-sage/80" aria-hidden="true">
                {weeksExpanded ? '▾' : '▸'}
              </span>
            </button>
            {weeksExpanded ? (
              <div id="sidebar-weeks-list" className="mt-0.5 space-y-0.5 pl-2">
                {weekKeys.map((weekKey) => {
                  const active = view === 'week' && selectedWeek === weekKey
                  const target = `week:${weekKey}`
                  const dropping = dragTarget === target
                  return (
                    <button
                      key={weekKey}
                      type="button"
                      onClick={() => selectWeek(weekKey)}
                      data-drop-week={weekKey}
                      onDragOver={(event) => handleDragOver(event, target)}
                      onDragLeave={(event) => handleDragLeave(event, target)}
                      onDrop={(event) => {
                        void handleDropOnWeek(event, weekKey)
                      }}
                      className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-[13px] transition ${
                        active ? 'bg-forest-hover text-white' : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
                      } ${dropping ? 'ring-2 ring-accent' : ''}`}
                    >
                      <span
                        className="min-w-0 flex-1 truncate"
                        title={formatWeekRange(weekKey)}
                      >
                        {formatWeekRange(weekKey)}
                        {weekKey === currentWeekKey ? ' (ten tydzień)' : ''}
                      </span>
                      <span className="text-[10px] tabular-nums text-sage/80">{weekCounts.get(weekKey) ?? 0}</span>
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={() => selectWeek('')}
                  data-drop-week=""
                  onDragOver={(event) => handleDragOver(event, 'week:none')}
                  onDragLeave={(event) => handleDragLeave(event, 'week:none')}
                  onDrop={(event) => {
                    void handleDropOnWeek(event, '')
                  }}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-[13px] transition ${
                    view === 'week' && selectedWeek === ''
                      ? 'bg-forest-hover text-white'
                      : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
                  } ${dragTarget === 'week:none' ? 'ring-2 ring-accent' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate">Brak</span>
                  <span className="text-[10px] tabular-nums text-sage/80">{noWeekCount}</span>
                </button>
              </div>
            ) : null}
          </div>

          {primaryTabs
            .filter((tab) => tab.id !== 'inbox' && tab.id !== 'today')
            .map(renderSidebarTab)}
        </nav>

        <div
          className={`mt-4 flex flex-col px-3 ${tagsExpanded ? 'min-h-48 flex-1' : ''}`}
          data-testid="sidebar-tags"
        >
          <button
            type="button"
            aria-expanded={tagsExpanded}
            aria-controls="sidebar-tags-list"
            onClick={() => setTagsExpanded((current) => !current)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-sage transition hover:bg-forest-hover/60 hover:text-cream"
          >
            <Icon name="tags" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">Tagi</span>
            <span className="text-[10px] tabular-nums text-sage/80">{orderedTags.length}</span>
            <span className="text-[10px] text-sage/80" aria-hidden="true">
              {tagsExpanded ? '▾' : '▸'}
            </span>
          </button>
          {tagsExpanded ? (
            <div
              id="sidebar-tags-list"
              className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain pr-1"
            >
              {orderedTags.map((tag) => {
                const tone = tagTone(tag)
                const active = activeTagId === tag.id
                const target = `tag:${tag.id}`
                const dropping = dragTarget === target
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => selectTag(tag.id)}
                    data-drop-tag={tag.id}
                    data-drop-tag-name={tag.name}
                    onDragOver={(event) => handleDragOver(event, target)}
                    onDragLeave={(event) => handleDragLeave(event, target)}
                    onDrop={(event) => {
                      void handleDropOnTag(event, tag.id)
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm transition ${
                      active ? 'bg-forest-hover text-white' : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
                    } ${dropping ? 'ring-2 ring-accent' : ''}`}
                  >
                    <span className={`size-2 shrink-0 rounded-full ${tone.dot}`} />
                    <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                    <span className="text-[10px] tabular-nums text-sage/80">{tagCounts.get(tag.id) ?? 0}</span>
                  </button>
                )
              })}
              {orderedTags.length === 0 ? (
                <p className="px-3 py-2 text-xs leading-relaxed text-sage/80">Brak tagów. Dodasz je w edytorze zadania.</p>
              ) : null}
              {archivedTags.length > 0 ? (
                <div className="mt-2 space-y-0.5 border-t border-white/10 pt-2">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-sage/80">
                    Zarchiwizowane
                  </p>
                  {archivedTags.map((tag) => (
                    <div
                      key={tag.id}
                      data-testid="archived-tag-row"
                      className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-sage"
                    >
                      <span className="min-w-0 flex-1 truncate" title={`#${tag.name}`}>
                        #{tag.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`Przywróć tag ${tag.name}`}
                        disabled={tagBusyId === tag.id}
                        onClick={() => {
                          setTagBusyId(tag.id)
                          void handleRestoreTag(tag.id).finally(() => setTagBusyId(''))
                        }}
                        className="shrink-0 rounded-lg border border-white/15 px-2 py-0.5 text-[11px] font-medium text-sage transition hover:bg-forest-hover hover:text-cream disabled:opacity-50"
                      >
                        Przywróć
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-white/10 px-3 py-2">
          <button
            type="button"
            onClick={() => navigate('deleted')}
            aria-label="Usunięte"
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left text-xs transition ${
              view === 'deleted' && !activeTagId
                ? 'bg-forest-hover text-white'
                : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
            }`}
          >
            <Icon name="deleted" className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{viewLabels.deleted}</span>
            <span className="text-[10px] tabular-nums text-sage/80">{deletedCount}</span>
          </button>
        </div>

        <div className="shrink-0 space-y-2 border-t border-white/10 px-5 py-3">
          <p className="truncate text-xs text-cream">{email}</p>
          <div className="flex flex-wrap gap-2">
            {pushAvailable ? (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushBusy}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                  pushReady
                    ? 'border-ok/40 bg-ok/15 text-cream'
                    : 'border-white/15 text-sage hover:bg-forest-hover hover:text-cream'
                }`}
              >
                <Icon name="bell" className="size-3.5" />
                {pushButtonLabel(pushReady, pushBusy)}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => navigate('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                view === 'settings'
                  ? 'border-white/25 bg-forest-hover text-cream'
                  : 'border-white/15 text-sage hover:bg-forest-hover hover:text-cream'
              }`}
            >
              <Icon name="settings" className="size-3.5" />
              Ustawienia
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-sage transition hover:bg-forest-hover hover:text-cream"
            >
              <Icon name="logout" className="size-3.5" />
              Wyloguj
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/95 backdrop-blur">
          <div className={`mx-auto flex w-full items-center gap-2 px-4 py-2.5 sm:px-6 md:py-3 lg:px-10 ${wideLayout ? 'max-w-[110rem]' : 'max-w-6xl'}`}>
            <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-ink">{heading}</h1>
                {view !== 'settings' ? (
                  <p className="text-[10px] text-muted">
                    {visibleTasks.length} {pluralTasks(visibleTasks.length)}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <span
                data-sync-state={syncState}
                title={syncMessage || syncLabel}
                aria-label={syncMessage || syncLabel}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-panel/80 px-2 font-medium text-muted ${
                  syncNeedsAttention ? 'text-[11px]' : ''
                }`}
              >
                <span className={`size-2 rounded-full ${syncDotClasses[syncState]}`} />
                {syncNeedsAttention ? <span>{syncLabel}</span> : null}
              </span>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Menu"
                className="grid size-9 place-items-center rounded-xl border border-line bg-panel text-muted transition hover:text-ink md:hidden"
              >
                <Icon name="menu" className="size-4" />
              </button>
            </div>
          </div>
        </header>

        <main
          className={`mx-auto w-full flex-1 px-4 pb-28 pt-3 sm:px-6 md:pb-16 md:pt-4 lg:px-10 lg:pt-6 ${
            wideLayout ? 'max-w-[110rem]' : 'max-w-6xl'
          }`}
        >
          <div className="hidden items-end justify-between gap-4 md:flex">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{heading}</h1>
              {view !== 'settings' ? (
                <p className="mt-1 text-sm text-muted">
                  {visibleTasks.length} {pluralTasks(visibleTasks.length)}
                </p>
              ) : null}
            </div>
          </div>

          {view === 'settings' ? <SettingsView /> : null}
          {view !== 'settings' ? (
            <>
              {showCaptureForm ? (
                <form
                  onSubmit={handleCapture}
                  className="mt-1 hidden items-center gap-2 rounded-2xl border border-line bg-panel p-1 shadow-[0_2px_10px_rgba(28,25,23,0.04)] md:mt-4 md:flex md:p-1.5"
                >
                  <input
                    value={capture}
                    onChange={(event) => setCapture(event.target.value)}
                    placeholder="Co masz do zrobienia?"
                    aria-label="Nowe zadanie"
                    enterKeyHint="done"
                    disabled={!workspaceId}
                    className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted/70 disabled:opacity-50 md:py-2 md:text-[15px]"
                  />
                  <button
                    type="submit"
                    disabled={captureBusy || !capture.trim() || !workspaceId}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 md:px-3.5 md:py-2"
                  >
                    <Icon name="plus" className="size-4" />
                    Dodaj
                  </button>
                </form>
              ) : null}

              {error ? (
                <p className="mt-4 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                  {error}
                </p>
              ) : null}

              {view === 'search' ? (
                <div className="mt-2 md:mt-4" data-testid="search-view">
                  <div className="relative w-full">
                    <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input
                      ref={searchRef}
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Szukaj zadań..."
                      aria-label="Szukaj zadań"
                      className="w-full rounded-xl border border-line bg-panel/90 py-2.5 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15"
                    />
                    {search ? (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Wyczyść wyszukiwanie"
                        className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
                      >
                        <Icon name="close" className="size-3.5" />
                      </button>
                    ) : (
                      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted md:block">
                        /
                      </kbd>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>Szukam we wszystkich zadaniach</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={showDone}
                          onChange={(event) => setShowDone(event.target.checked)}
                          className="size-3.5 accent-[#c96f2e]"
                        />
                        Pokaż zrobione
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={showEvents}
                          onChange={(event) => setShowEvents(event.target.checked)}
                          className="size-3.5 accent-[#c96f2e]"
                        />
                        Pokaż wydarzenia
                      </label>
                    </div>
                  </div>
                </div>
              ) : null}

              {selectedTag && view !== 'search' ? (
                <div
                  data-testid="tag-toolbar"
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel px-3 py-2.5 text-xs text-muted"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTagId('')
                      setTagEditingId('')
                      setTagEditName('')
                    }}
                    aria-label={`Usuń filtr tagu ${selectedTag.name}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1.5 font-medium text-accent"
                  >
                    <span className={`size-1.5 rounded-full ${tagTone(selectedTag).dot}`} />
                    {selectedTag.name}
                    <Icon name="close" className="size-3" />
                  </button>
                  <span className="hidden md:inline">
                    Aktywne zadania: {tasks.filter((task) => !task.deleted_at && (task.tags ?? []).includes(selectedTag.id)).length},
                    usunięte: {tasks.filter((task) => Boolean(task.deleted_at) && (task.tags ?? []).includes(selectedTag.id)).length}
                  </span>
                  {tagEditingId === selectedTag.id ? (
                    <div className="hidden items-center gap-1.5 md:flex">
                      <input
                        value={tagEditName}
                        onChange={(event) => setTagEditName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            void saveTagRename(selectedTag)
                          }
                          if (event.key === 'Escape') {
                            setTagEditingId('')
                            setTagEditName('')
                          }
                        }}
                        aria-label={`Nowa nazwa tagu ${selectedTag.name}`}
                        autoFocus
                        className="min-w-0 rounded-xl border border-line bg-paper px-3 py-1.5 text-sm text-ink outline-none focus:border-accent"
                      />
                      <button
                        type="button"
                        disabled={tagBusyId === selectedTag.id}
                        onClick={() => {
                          void saveTagRename(selectedTag)
                        }}
                        className="rounded-xl border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink disabled:opacity-50"
                      >
                        Zapisz
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTagEditingId('')
                          setTagEditName('')
                        }}
                        className="rounded-xl border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink"
                      >
                        Anuluj
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Zmień nazwę tagu ${selectedTag.name}`}
                      onClick={() => startTagRename(selectedTag)}
                      className="hidden rounded-xl border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink md:inline-flex"
                    >
                      Zmień nazwę
                    </button>
                  )}
                  <label className="hidden items-center gap-1.5 md:inline-flex">
                    <span className={`size-2.5 shrink-0 rounded-full ${tagTone(selectedTag).dot}`} aria-hidden="true" />
                    <select
                      value={selectedTag.color || ''}
                      onChange={(event) => {
                        void handleTagColor(selectedTag.id, event.target.value)
                      }}
                      aria-label={`Kolor tagu ${selectedTag.name}`}
                      className="min-w-0 max-w-full rounded-xl border border-line bg-panel px-2 py-1.5 text-xs font-medium text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15"
                    >
                      <option value="">Automatyczny</option>
                      {tagColorOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-label={`Archiwizuj tag ${selectedTag.name}`}
                    disabled={tagBusyId === selectedTag.id}
                    onClick={() => {
                      setTagBusyId(selectedTag.id)
                      void handleArchiveTag(selectedTag).finally(() => setTagBusyId(''))
                    }}
                    className="hidden rounded-xl border border-danger/20 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger transition hover:border-danger/40 disabled:opacity-50 md:inline-flex"
                  >
                    Archiwizuj
                  </button>
                </div>
              ) : null}

              {view === 'all' ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>Zrobione znikają po 24 godzinach</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={showDone}
                        onChange={(event) => setShowDone(event.target.checked)}
                        className="size-3.5 accent-[#c96f2e]"
                      />
                      Pokaż zrobione
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={showEvents}
                        onChange={(event) => setShowEvents(event.target.checked)}
                        className="size-3.5 accent-[#c96f2e]"
                      />
                      Pokaż wydarzenia
                    </label>
                  </div>
                </div>
              ) : null}

              {view === 'timeline' ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <div
                    className="inline-flex rounded-xl border border-line bg-panel p-0.5"
                    role="group"
                    aria-label="Widok timeline"
                  >
                    <button
                      type="button"
                      aria-pressed={timelineMode === 'list'}
                      onClick={() => setTimelineMode('list')}
                      className={`rounded-[10px] px-3 py-1.5 font-medium transition ${
                        timelineMode === 'list' ? 'bg-accent text-white' : 'text-muted hover:text-ink'
                      }`}
                    >
                      Lista
                    </button>
                    <button
                      type="button"
                      aria-pressed={timelineMode === 'calendar'}
                      onClick={() => setTimelineMode('calendar')}
                      className={`rounded-[10px] px-3 py-1.5 font-medium transition ${
                        timelineMode === 'calendar' ? 'bg-accent text-white' : 'text-muted hover:text-ink'
                      }`}
                    >
                      Kalendarz
                    </button>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-panel px-3 py-1.5 font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={showEvents}
                      onChange={(event) => setShowEvents(event.target.checked)}
                      className="size-3.5 accent-[#c96f2e]"
                    />
                    Pokaż wydarzenia
                  </label>
                </div>
              ) : null}

              {!(showTimeline && timelineMode === 'calendar') ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="sort-controls">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel px-2.5 py-1.5 font-medium text-ink">
                    <span>Sortuj</span>
                    <select
                      value={sortField}
                      onChange={(event) => setSortField(event.target.value as SortField)}
                      aria-label="Sortuj zadania"
                      className="bg-transparent text-xs font-medium text-ink outline-none"
                    >
                      <option value="title">Alfabetycznie</option>
                      <option value="created">Data utworzenia</option>
                      <option value="updated">Data ostatniej zmiany</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))}
                    aria-label="Kierunek sortowania"
                    data-sort-direction={sortDirection}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-panel px-2.5 py-1.5 font-medium text-ink transition hover:border-accent/40"
                  >
                    {sortDirection === 'asc' ? 'Rosnąco' : 'Malejąco'}
                    <span aria-hidden="true">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                  </button>
                </div>
              ) : null}

              {showTimeline && timelineMode === 'calendar' ? (
                <TimelineCalendar tasks={visibleTasks} today={today} onOpenTask={setSelectedId} />
              ) : null}

              {showTimeline && timelineMode === 'list' && timelineGroups.length > 0 ? (
                <div className="mt-3 space-y-4 md:mt-4 md:space-y-6">
                  {timelineGroups.map((group) => (
                    <section key={group.key} data-timeline-group={group.key}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 px-1 md:mb-2">
                        <h2
                          className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${timelineHeadingClass(group.key)}`}
                        >
                          {group.label}
                        </h2>
                        <span className="text-[11px] tabular-nums text-muted">{group.tasks.length}</span>
                      </div>
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
                        {group.tasks.map((task) => renderTaskCard(task))}
                      </ul>
                    </section>
                  ))}
                </div>
              ) : null}

              {showTimeline && timelineMode === 'list' && timelineGroups.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-line bg-panel/50 px-4 py-8 text-center text-sm text-muted md:py-10">
                  Brak zaplanowanych zadań.
                </p>
              ) : null}

              {!showTimeline ? (
                <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel md:mt-4">
                  {orderedTasks.map((task) =>
                    renderTaskCard(
                      task,
                      undefined,
                      view === 'week' && selectedWeek ? taskWeekOccurrence(task, selectedWeek) ?? undefined : undefined,
                    ),
                  )}
                  {orderedTasks.length === 0 ? (
                    <li className="px-4 py-8 text-center text-sm text-muted md:py-10">{emptyListMessage}</li>
                  ) : null}
                </ul>
              ) : null}
            </>
          ) : null}
        </main>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-40 md:hidden" data-testid="mobile-menu">
          <button
            type="button"
            aria-label="Zamknij menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-3xl border-t border-line bg-panel px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Menu</h2>
              <button
                type="button"
                aria-label="Zamknij menu"
                onClick={() => setMenuOpen(false)}
                className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-paper hover:text-ink"
              >
                <Icon name="close" className="size-4" />
              </button>
            </div>

            <div className="space-y-5">
              <section>
                <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Widoki</p>
                <div className="space-y-1">
                  {menuTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => navigate(tab.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm transition ${
                        view === tab.id && !activeTagId ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-paper'
                      }`}
                    >
                      <Icon name={viewIcons[tab.id]} className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1">{tab.label}</span>
                      <span className="text-xs tabular-nums text-muted">{tab.count ?? 0}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-paper/50 p-3">
                <p className="truncate text-xs font-medium text-ink">{email}</p>
                <p className="mt-0.5 text-[11px] text-muted">Wersja {appVersion}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {pushAvailable ? (
                    <button
                      type="button"
                      onClick={handleEnablePush}
                      disabled={pushBusy}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                        pushReady ? 'border-ok/20 bg-ok-soft text-ok' : 'border-line bg-panel text-muted'
                      }`}
                    >
                      <Icon name="bell" className="size-3.5" />
                      {pushButtonLabel(pushReady, pushBusy)}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      view === 'settings' ? 'border-accent/20 bg-accent-soft text-accent' : 'border-line bg-panel text-muted hover:text-ink'
                    }`}
                  >
                    <Icon name="settings" className="size-3.5" />
                    Ustawienia
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-xs font-medium text-muted transition hover:text-ink"
                  >
                    <Icon name="logout" className="size-3.5" />
                    Wyloguj
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : null}

      {tagsOpen ? (
        <div
          className="fixed inset-x-0 z-40 md:hidden"
          data-testid="mobile-tags"
          style={{ top: viewportBox.offsetTop, height: viewportBox.height }}
        >
          <button
            type="button"
            aria-label="Zamknij tagi"
            onClick={() => setTagsOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-3xl border-t border-line bg-panel px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-line" />
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="text-base font-semibold">Tagi {orderedTags.length > 0 ? `(${orderedTags.length})` : ''}</h2>
              <button
                type="button"
                aria-label="Zamknij tagi"
                onClick={() => setTagsOpen(false)}
                className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-paper hover:text-ink"
              >
                <Icon name="close" className="size-4" />
              </button>
            </div>
            <input
              value={tagSheetQuery}
              onChange={(event) => setTagSheetQuery(event.target.value)}
              placeholder="Szukaj tagu..."
              aria-label="Szukaj tagu w menu"
              className="mb-3 w-full shrink-0 rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink outline-none placeholder:text-muted/70 focus:border-accent"
            />
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-1">
              {visibleSheetTags.map((tag) => {
                const tone = tagTone(tag)
                const active = activeTagId === tag.id
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => selectTag(tag.id)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
                      active ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-paper'
                    }`}
                  >
                    <span className={`size-2 shrink-0 rounded-full ${tone.dot}`} />
                    <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                    <span className="text-xs tabular-nums text-muted">{tagCounts.get(tag.id) ?? 0}</span>
                  </button>
                )
              })}
              {visibleSheetTags.length === 0 ? (
                <p className="px-2.5 py-6 text-center text-sm text-muted">
                  {orderedTags.length === 0 ? 'Brak tagów.' : 'Brak pasujących tagów.'}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {captureOpen ? (
        <div
          className="fixed inset-x-0 z-40 md:hidden"
          data-testid="mobile-capture"
          role="dialog"
          aria-modal="true"
          aria-label="Nowe zadanie"
          style={{ top: viewportBox.offsetTop, height: viewportBox.height }}
        >
          <button
            type="button"
            aria-label="Zamknij dodawanie"
            onClick={() => setCaptureOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-full overflow-y-auto rounded-t-3xl border-t border-line bg-panel px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <form onSubmit={handleCapture} className="flex items-center gap-2 rounded-2xl border border-line bg-paper p-1">
              <input
                id="mobile-capture-input"
                value={capture}
                onChange={(event) => setCapture(event.target.value)}
                placeholder="Co masz do zrobienia?"
                aria-label="Nowe zadanie w Inboxie"
                enterKeyHint="done"
                autoFocus
                disabled={!workspaceId}
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[15px] text-ink outline-none placeholder:text-muted/70 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={captureBusy || !capture.trim() || !workspaceId}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="plus" className="size-4" />
                Dodaj
              </button>
            </form>
            {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        aria-label="Dodaj zadanie"
        onClick={() => {
          setCaptureOpen(true)
          setMenuOpen(false)
          setTagsOpen(false)
        }}
        className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 size-14 place-items-center rounded-full bg-accent text-white shadow-lg shadow-accent/25 transition hover:bg-accent-hover md:hidden ${
          showCaptureForm ? 'grid' : 'hidden'
        }`}
      >
        <Icon name="plus" className="size-6" />
      </button>

      <nav
        className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${
          navLocked ? 'pointer-events-none' : ''
        }`}
        aria-label="Nawigacja"
      >
        <div className="grid grid-cols-5">
          {bottomTabs.map((tab) => {
            const active = view === tab.id && !activeTagId && !menuOpen && !tagsOpen
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition ${
                  active ? 'text-accent' : 'text-muted'
                }`}
              >
                <Icon name={viewIcons[tab.id]} className="size-5" />
                <span className="flex items-center gap-1">
                  {tab.label}
                  {(tab.count ?? 0) > 0 ? (
                    <span className="text-[9px] tabular-nums opacity-70">{tab.count}</span>
                  ) : null}
                </span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => {
              setTagsOpen(true)
              setMenuOpen(false)
              setCaptureOpen(false)
            }}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition ${
              tagsActive ? 'text-accent' : 'text-muted'
            }`}
          >
            <Icon name="tags" className="size-5" />
            <span className="flex items-center gap-1">
              Tagi
              {orderedTags.length > 0 ? <span className="text-[9px] tabular-nums opacity-70">{orderedTags.length}</span> : null}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(true)
              setTagsOpen(false)
              setCaptureOpen(false)
            }}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition ${
              menuActive ? 'text-accent' : 'text-muted'
            }`}
          >
            <Icon name="menu" className="size-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(9.75rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-6 md:justify-end md:px-6">
          <div
            role="status"
            aria-live="polite"
            data-toast={toast.tone}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg ${
              toast.tone === 'error'
                ? 'border-danger/30 bg-danger-soft text-danger'
                : 'border-forest-hover bg-forest text-cream'
            }`}
          >
            {toast.tone === 'success' ? <Icon name="check" className="size-4 shrink-0 text-ok" /> : null}
            <span className="min-w-0">{toast.message}</span>
            {toast.actionLabel && toast.onAction ? (
              <button
                type="button"
                onClick={() => {
                  const action = toast.onAction
                  setToast(null)
                  action?.()
                }}
                className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-cream underline decoration-white/40 underline-offset-2 transition hover:bg-white/10"
              >
                {toast.actionLabel}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {selected ? (
        <TaskEditor
          key={selected.id}
          task={selected}
          allTags={tags}
          relations={relations}
          allTasks={tasks}
          comments={comments.filter((comment) => comment.task === selected.id)}
          events={events.filter((event) => eventTouchesTask(event, selected.id))}
          onClose={closeEditor}
          onSave={async (id, changes) => {
            await updateTask(id, changes)
          }}
          onDelete={async (id) => {
            await softDeleteTask(id)
            notify('Usunięto zadanie', {
              actionLabel: 'Cofnij',
              onAction: () => {
                void handleRestoreDeleted(id)
              },
            })
          }}
          onRestore={handleRestoreDeleted}
          onCreateTag={async (name) => {
            const tag = await createTag(workspaceId, name)
            notify('Dodano tag')
            return tag
          }}
          onCreateRelation={async (fromTask, toTask, kind) => {
            await createRelation(workspaceId, fromTask, toTask, kind)
            notify('Dodano relację')
          }}
          onDeleteRelation={async (id) => {
            await deleteRelation(id)
            notify('Usunięto relację')
          }}
          onOpenTask={(id, revealInInbox) => {
            if (revealInInbox) {
              navigate('inbox')
              setHighlightId(id)
              if (highlightTimer.current) window.clearTimeout(highlightTimer.current)
              highlightTimer.current = window.setTimeout(() => setHighlightId(''), 3000)
            }
            setSelectedId(id)
          }}
          onCreateFollowUp={async (task, title) => {
            const nextTask = await createFollowUp(task, title)
            notify('Dodano następne zadanie i zamknięto bieżące')
            return nextTask
          }}
          onCreateComment={async (taskId, body) => {
            const userId = pb.authStore.record?.id ?? ''
            const name = pb.authStore.record?.email ?? userId
            await createComment(workspaceId, taskId, body, { kind: 'user', id: userId, name })
            notify('Dodano komentarz')
          }}
        />
      ) : null}
    </div>
  )
}

export { App }
