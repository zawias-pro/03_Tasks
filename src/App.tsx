import { type FormEvent, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LoginForm } from './auth/LoginForm.tsx'
import { db } from './db.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import { prepareWorkspace } from './lib/workspace.ts'
import type { TaskStatus } from './model.ts'
import { enablePush, hasPushSubscription, pushSupported } from './push.ts'
import { syncNow } from './sync.ts'
import { TaskEditor } from './tasks/TaskEditor.tsx'
import { createComment } from './tasks/comments.ts'
import { createTask, restoreTask, softDeleteTask, updateTask } from './tasks/local.ts'
import { createFollowUp, createRelation, createTag, deleteRelation } from './tasks/relations.ts'

type View = 'inbox' | 'today' | 'available' | 'terms' | 'all' | 'deleted'

const statusLabel = (status: TaskStatus) => {
  if (status === 'done') return 'Zrobione'
  if (status === 'in_progress') return 'W trakcie'
  return 'Otwarte'
}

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
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [pushReady, setPushReady] = useState(false)
  const [pushAvailable, setPushAvailable] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMessage, setPushMessage] = useState('')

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
    return <div className="flex min-h-dvh items-center justify-center text-sm text-zinc-500">Ładowanie...</div>
  }
  if (!userId) return <LoginForm onAuthenticated={handleAuthenticated} />

  const inboxCount = tasks.filter((task) => task.inbox && !task.deleted_at).length
  const todayCount = tasks.filter((task) => task.in_today && !task.deleted_at).length
  const availableCount = tasks.filter(
    (task) => !task.deleted_at && task.status !== 'done' && task.available_from && task.available_from.slice(0, 10) <= today,
  ).length
  const termsCount = tasks.filter((task) => !task.deleted_at && task.status !== 'done' && task.due_at).length
  const allCount = tasks.filter((task) => !task.deleted_at).length
  const deletedCount = tasks.filter((task) => Boolean(task.deleted_at)).length
  const visibleTasks = tasks.filter((task) => {
    if (view === 'deleted') return Boolean(task.deleted_at)
    if (task.deleted_at) return false
    if (view === 'inbox') return task.inbox
    if (view === 'today') return task.in_today
    if (view === 'available') return task.status !== 'done' && Boolean(task.available_from) && task.available_from.slice(0, 10) <= today
    if (view === 'terms') return task.status !== 'done' && Boolean(task.due_at)
    return true
  })
  const tabs: Array<{ id: View; label: string; count: number }> = [
    { id: 'inbox', label: 'Inbox', count: inboxCount },
    { id: 'today', label: 'Today', count: todayCount },
    { id: 'available', label: 'Dostępne', count: availableCount },
    { id: 'terms', label: 'Terminy', count: termsCount },
    { id: 'all', label: 'Wszystkie', count: allCount },
    { id: 'deleted', label: 'Usunięte', count: deletedCount },
  ]
  const syncLabel = syncLabelFor(online, pending, syncMessage)

  return (
    <div className="min-h-dvh bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 pt-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">03_Tasks</p>
          <p className="text-sm text-zinc-500">{pb.authStore.record?.email ?? ''}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-right text-xs text-zinc-500">{syncLabel}</span>
          {pushAvailable && pushReady ? (
            <span className="text-xs text-green-600">Push włączony</span>
          ) : null}
          {pushAvailable && !pushReady ? (
            <button
              type="button"
              onClick={handleEnablePush}
              disabled={pushBusy}
              className="rounded-lg border border-zinc-300 px-2 py-1 text-xs disabled:opacity-50 dark:border-zinc-700"
            >
              {pushBusy ? 'Włączam...' : 'Włącz powiadomienia'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700"
          >
            Wyloguj
          </button>
        </div>
      </header>
      {pushMessage ? <p className="mx-auto max-w-2xl px-4 pt-2 text-xs text-zinc-500">{pushMessage}</p> : null}

      <main className="mx-auto max-w-2xl px-4 pb-24 pt-4">
        <form onSubmit={handleCapture} className="flex gap-2 pb-4">
          <input
            autoFocus
            value={capture}
            onChange={(event) => setCapture(event.target.value)}
            placeholder="Co masz do zrobienia?"
            enterKeyHint="done"
            disabled={!workspaceId}
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={captureBusy || !capture.trim() || !workspaceId}
            className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            Dodaj
          </button>
        </form>

        <div className="mb-4 flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                view === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              {tab.label} {tab.count}
            </button>
          ))}
        </div>

        {error ? (
          <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        ) : null}

        <ul className="space-y-2">
          {visibleTasks.map((task) => (
            <li key={task.id}>
              <button
                type="button"
                onClick={() => setSelectedId(task.id)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <span className="block text-base">{task.title}</span>
                <span className="mt-1 block text-xs text-zinc-500">
                  {statusLabel(task.status)}
                  {task.priority === 'high' ? ' · wysoki priorytet' : ''}
                  {task.description ? ' · ma opis' : ''}
                  {task.due_at ? ` · termin ${task.due_at.slice(0, 10)}` : ''}
                  {task.available_from ? ` · dostępne od ${task.available_from.slice(0, 10)}` : ''}
                </span>
              </button>
            </li>
          ))}
          {visibleTasks.length === 0 ? (
            <li className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
              {view === 'deleted' ? 'Brak usuniętych zadań.' : 'Brak zadań w tym widoku.'}
            </li>
          ) : null}
        </ul>
      </main>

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
