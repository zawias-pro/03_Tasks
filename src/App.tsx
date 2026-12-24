import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LoginForm } from './auth/LoginForm.tsx'
import { db } from './db.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import { prepareWorkspace } from './lib/workspace.ts'
import type { LocalTag, LocalTask } from './model.ts'
import { enablePush, hasPushSubscription, pushSupported } from './push.ts'
import { syncNow } from './sync.ts'
import { TaskEditor } from './tasks/TaskEditor.tsx'
import { createComment } from './tasks/comments.ts'
import { createTask, restoreTask, softDeleteTask, updateTask } from './tasks/local.ts'
import { createFollowUp, createRelation, createTag, deleteRelation } from './tasks/relations.ts'
import { statusLabel, statusTone, tagTone } from './ui.ts'

type View = 'inbox' | 'today' | 'available' | 'terms' | 'all' | 'deleted'
type IconName =
  | 'inbox'
  | 'today'
  | 'available'
  | 'terms'
  | 'all'
  | 'deleted'
  | 'search'
  | 'close'
  | 'plus'
  | 'logout'
  | 'bell'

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
  available: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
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
  available: 'Dostępne teraz',
  terms: 'Terminy',
  all: 'Wszystkie zadania',
  deleted: 'Usunięte',
}

const viewIcons: Record<View, IconName> = {
  inbox: 'inbox',
  today: 'today',
  available: 'available',
  terms: 'terms',
  all: 'all',
  deleted: 'deleted',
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
  if (pending > 0) return `Do synchronizacji: ${pending}`
  return syncMessage || 'Zsynchronizowane'
}

const App = () => {
  const [authReady, setAuthReady] = useState(false)
  const [userId, setUserId] = useState('')
  const [workspaceId, setWorkspaceId] = useState('')
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [syncMessage, setSyncMessage] = useState('')
  const [capture, setCapture] = useState('')
  const [captureBusy, setCaptureBusy] = useState(false)
  const [view, setView] = useState<View>('inbox')
  const [search, setSearch] = useState('')
  const [selectedTagId, setSelectedTagId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [pushReady, setPushReady] = useState(false)
  const [pushAvailable, setPushAvailable] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMessage, setPushMessage] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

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
  const events = useLiveQuery(async () => {
    if (!workspaceId) return []
    return db.events.where('workspace').equals(workspaceId).toArray()
  }, [workspaceId]) ?? []
  const selected = tasks.find((task) => task.id === selectedId) ?? null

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
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
    return () => {
      cancelled = true
      window.clearInterval(timer)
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
    setSelectedTagId('')
    setError('')
    setSyncMessage('')
    setPushReady(false)
    setPushMessage('')
  }

  const handleEnablePush = async () => {
    if (!userId || !workspaceId || pushBusy) return
    setPushBusy(true)
    setPushMessage('')
    try {
      await enablePush(userId, workspaceId)
      setPushReady(true)
      setPushMessage('Powiadomienia włączone.')
    } catch (caught) {
      setPushMessage(errorMessage(caught))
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
      await createTask(workspaceId, title)
      setCapture('')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCaptureBusy(false)
    }
  }

  if (!authReady) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-muted">Ładowanie...</div>
  }
  if (!userId) return <LoginForm onAuthenticated={handleAuthenticated} />

  const tagById = new Map(tags.map((tag) => [tag.id, tag]))
  const orderedTags = [...tags].sort((left, right) => left.name.localeCompare(right.name, 'pl'))
  const selectedTag = selectedTagId ? tagById.get(selectedTagId) ?? null : null
  const tagCounts = new Map<string, number>()
  for (const task of tasks) {
    if (task.deleted_at) continue
    for (const tagId of new Set(task.tags ?? [])) {
      tagCounts.set(tagId, (tagCounts.get(tagId) ?? 0) + 1)
    }
  }

  const inboxCount = tasks.filter((task) => task.inbox && !task.deleted_at).length
  const todayCount = tasks.filter((task) => task.in_today && !task.deleted_at).length
  const availableCount = tasks.filter(
    (task) => !task.deleted_at && task.status !== 'done' && task.available_from && task.available_from.slice(0, 10) <= today,
  ).length
  const termsCount = tasks.filter((task) => !task.deleted_at && task.status !== 'done' && task.due_at).length
  const allCount = tasks.filter((task) => !task.deleted_at).length
  const deletedCount = tasks.filter((task) => Boolean(task.deleted_at)).length

  const query = normalize(search.trim())
  const matchesSearchAndTag = (task: LocalTask) => {
    if (selectedTagId && !(task.tags ?? []).includes(selectedTagId)) return false
    if (!query) return true
    const tagText = (task.tags ?? []).map((tagId) => tagById.get(tagId)?.name ?? '')
    return [task.title, task.description, ...tagText].some((text) => normalize(text).includes(query))
  }

  const visibleTasks = tasks.filter((task) => {
    if (!matchesSearchAndTag(task)) return false
    if (view === 'deleted') return Boolean(task.deleted_at)
    if (task.deleted_at) return false
    if (view === 'inbox') return task.inbox
    if (view === 'today') return task.in_today
    if (view === 'available') {
      return task.status !== 'done' && Boolean(task.available_from) && task.available_from.slice(0, 10) <= today
    }
    if (view === 'terms') return task.status !== 'done' && Boolean(task.due_at)
    return true
  })

  const tabs: Array<{ id: View; label: string; count: number }> = [
    { id: 'inbox', label: 'Inbox', count: inboxCount },
    { id: 'today', label: 'Today', count: todayCount },
    { id: 'available', label: 'Dostępne teraz', count: availableCount },
    { id: 'terms', label: 'Terminy', count: termsCount },
    { id: 'all', label: 'Wszystkie', count: allCount },
    { id: 'deleted', label: 'Usunięte', count: deletedCount },
  ]
  const syncLabel = syncLabelFor(online, pending, syncMessage)
  const heading = selectedTag ? `Tag: ${selectedTag.name}` : viewLabels[view]

  const navigate = (nextView: View) => {
    setView(nextView)
    setSelectedTagId('')
  }

  const selectTag = (tagId: string) => {
    setSelectedTagId((current) => (current === tagId ? '' : tagId))
    setView('all')
  }

  return (
    <div className="flex min-h-dvh text-ink">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col bg-forest text-cream md:flex">
        <div className="px-5 pb-4 pt-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-xl bg-accent text-xs font-bold text-white">03</span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">03_Tasks</p>
              <p className="text-[11px] text-sage">Zadania offline-first</p>
            </div>
          </div>
        </div>

        <nav className="space-y-1 px-3" aria-label="Widoki">
          {tabs.map((tab) => {
            const active = view === tab.id && !selectedTagId
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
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
                  {tab.count}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
          <div className="flex items-center justify-between px-3 pb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sage">Tagi</span>
            <span className="text-[10px] text-sage/80">{orderedTags.length}</span>
          </div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
            {orderedTags.map((tag) => {
              const tone = tagTone(tag.name)
              const active = selectedTagId === tag.id
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => selectTag(tag.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition ${
                    active ? 'bg-forest-hover text-white' : 'text-sage hover:bg-forest-hover/60 hover:text-cream'
                  }`}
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
          </div>
        </div>

        <div className="shrink-0 border-t border-white/10 px-5 py-4">
          <p className="truncate text-xs text-cream">{pb.authStore.record?.email ?? ''}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-sage">Dane zostają lokalnie, sync działa gdy sieć wróci.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/90 backdrop-blur">
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-2.5 px-4 py-3 sm:px-6 lg:px-10">
            <div className="flex items-center gap-2 md:hidden">
              <span className="size-2.5 rounded-sm bg-accent" />
              <span className="text-sm font-semibold tracking-tight">03_Tasks</span>
            </div>

            <div className="order-last w-full min-w-0 md:order-none md:flex-1">
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Szukaj zadań..."
                  aria-label="Szukaj zadań"
                  className="w-full rounded-2xl border border-line bg-panel/90 py-2.5 pl-10 pr-16 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Wyczyść wyszukiwanie"
                    className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
                  >
                    <Icon name="close" className="size-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted sm:block">
                    /
                  </kbd>
                )}
              </div>
            </div>

            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/80 px-2.5 py-1.5 text-[11px] font-medium text-muted ${
                  online ? '' : 'border-warn/30 bg-warn-soft text-warn'
                }`}
              >
                <span className={`size-1.5 rounded-full ${online ? 'bg-ok' : 'bg-warn'}`} />
                {syncLabel}
              </span>

              {pushAvailable && pushReady ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/20 bg-ok-soft px-2.5 py-1.5 text-[11px] font-medium text-ok">
                  <Icon name="bell" className="size-3.5" />
                  <span className="hidden sm:inline">Push włączony</span>
                </span>
              ) : null}
              {pushAvailable && !pushReady ? (
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={pushBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-panel px-2.5 py-1.5 text-[11px] font-medium text-muted transition hover:border-accent/40 hover:text-ink disabled:opacity-50"
                >
                  <Icon name="bell" className="size-3.5" />
                  <span className="hidden sm:inline">{pushBusy ? 'Włączam...' : 'Włącz powiadomienia'}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Wyloguj"
                title="Wyloguj"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-panel px-2.5 py-1.5 text-[11px] font-medium text-muted transition hover:border-ink/20 hover:text-ink"
              >
                <Icon name="logout" className="size-3.5" />
                <span className="hidden sm:inline">Wyloguj</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-10">
          <div className="mb-5 space-y-3 md:hidden">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              {tabs.map((tab) => {
                const active = view === tab.id && !selectedTagId
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigate(tab.id)}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      active ? 'border-accent bg-accent text-white' : 'border-line bg-panel text-muted'
                    }`}
                  >
                    {tab.label} <span className="opacity-70">{tab.count}</span>
                  </button>
                )
              })}
            </div>
            {orderedTags.length > 0 ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                {orderedTags.map((tag) => {
                  const tone = tagTone(tag.name)
                  const active = selectedTagId === tag.id
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => selectTag(tag.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                        active ? tone.chip : 'border-line bg-panel text-muted'
                      }`}
                    >
                      <span className={`size-1.5 rounded-full ${tone.dot}`} />
                      {tag.name}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>

          <div className="mb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">03_Tasks</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{heading}</h1>
            <p className="mt-1 text-sm text-muted">
              {visibleTasks.length} {pluralTasks(visibleTasks.length)}
            </p>
          </div>

          <form
            onSubmit={handleCapture}
            className="flex flex-col gap-2 rounded-3xl border border-line bg-panel p-2.5 shadow-[0_4px_18px_rgba(28,25,23,0.05)] sm:flex-row sm:items-center"
          >
            <input
              value={capture}
              onChange={(event) => setCapture(event.target.value)}
              placeholder="Co masz do zrobienia?"
              enterKeyHint="done"
              disabled={!workspaceId}
              className="min-w-0 flex-1 rounded-2xl bg-transparent px-3.5 py-2.5 text-base text-ink outline-none placeholder:text-muted/70 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={captureBusy || !capture.trim() || !workspaceId}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="plus" className="size-4" />
              Dodaj
            </button>
          </form>

          {error ? (
            <p className="mt-4 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{error}</p>
          ) : null}
          {pushMessage ? <p className="mt-3 text-xs text-muted">{pushMessage}</p> : null}

          {selectedTag || query ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
              {selectedTag ? (
                <button
                  type="button"
                  onClick={() => setSelectedTagId('')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1.5 font-medium text-accent"
                >
                  <span className={`size-1.5 rounded-full ${tagTone(selectedTag.name).dot}`} />
                  {selectedTag.name}
                  <Icon name="close" className="size-3" />
                </button>
              ) : null}
              {query ? <span>Wyniki dla „{search.trim()}”</span> : null}
            </div>
          ) : null}

          <ul className="mt-5 space-y-2.5">
            {visibleTasks.map((task) => {
              const taskTags = (task.tags ?? [])
                .map((tagId) => tagById.get(tagId))
                .filter((tag): tag is LocalTag => Boolean(tag))
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(task.id)}
                    className={`group w-full rounded-2xl border bg-panel px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md sm:px-5 ${
                      task.priority === 'high' ? 'border-line border-l-4 border-l-accent' : 'border-line'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-4">
                      <span className="min-w-0 text-[15px] font-medium leading-snug text-ink transition group-hover:text-accent">
                        {task.title}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusTone(task.status)}`}
                      >
                        {statusLabel(task.status)}
                      </span>
                    </span>
                    {task.description ? (
                      <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted">{task.description}</span>
                    ) : null}
                    <span className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {task.priority === 'high' ? (
                        <span className="rounded-full border border-danger/20 bg-danger-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-danger">
                          Wysoki priorytet
                        </span>
                      ) : null}
                      {task.due_at ? (
                        <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                          Termin {task.due_at.slice(0, 10)}
                        </span>
                      ) : null}
                      {task.available_from ? (
                        <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">
                          Dostępne od {task.available_from.slice(0, 10)}
                        </span>
                      ) : null}
                      {taskTags.map((tag) => {
                        const tone = tagTone(tag.name)
                        return (
                          <span
                            key={tag.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${tone.chip}`}
                          >
                            <span className={`size-1.5 rounded-full ${tone.dot}`} />
                            {tag.name}
                          </span>
                        )
                      })}
                    </span>
                  </button>
                </li>
              )
            })}
            {visibleTasks.length === 0 ? (
              <li className="rounded-3xl border border-dashed border-line bg-panel/50 px-4 py-10 text-center text-sm text-muted">
                {view === 'deleted' ? 'Brak usuniętych zadań.' : 'Brak zadań w tym widoku.'}
              </li>
            ) : null}
          </ul>
        </main>
      </div>

      {selected ? (
        <TaskEditor
          key={selected.id}
          task={selected}
          allTags={tags}
          relations={relations}
          allTasks={tasks}
          comments={comments.filter((comment) => comment.task === selected.id)}
          events={events.filter((event) => event.entity === 'tasks' && event.entity_id === selected.id)}
          onClose={() => setSelectedId('')}
          onSave={async (id, changes) => {
            await updateTask(id, changes)
          }}
          onDelete={async (id) => {
            await softDeleteTask(id)
          }}
          onRestore={async (id) => {
            await restoreTask(id)
          }}
          onCreateTag={(name) => createTag(workspaceId, name)}
          onCreateRelation={async (fromTask, toTask, kind) => {
            await createRelation(workspaceId, fromTask, toTask, kind)
          }}
          onDeleteRelation={deleteRelation}
          onCreateFollowUp={async (task, title) => {
            await createFollowUp(task, title)
          }}
          onCreateComment={async (taskId, body) => {
            const userId = pb.authStore.record?.id ?? ''
            const name = pb.authStore.record?.email ?? userId
            await createComment(workspaceId, taskId, body, { kind: 'user', id: userId, name })
          }}
        />
      ) : null}
    </div>
  )
}

export { App }
