import { useEffect, useState } from 'react'
import type { RecordModel } from 'pocketbase'
import { formatLocalDateTime } from './lib/dates.ts'
import { errorMessage } from './lib/errors.ts'
import { pb } from './lib/pocketbase.ts'
import type { LocalTag, LocalTask } from './model.ts'
import { tagTone } from './ui.ts'

type Props = {
  tags: LocalTag[]
  tasks: LocalTask[]
  onDeleteTag: (tag: LocalTag) => Promise<void>
}

type BotRecord = {
  id: string
  name: string
  permission: 'read' | 'full'
  disabled: boolean
  last_used_at: string
  created: string
}

type IssuedToken = {
  botId: string
  name: string
  token: string
}

const asBot = (record: RecordModel): BotRecord => ({
  id: record.id,
  name: typeof record.name === 'string' ? record.name : '',
  permission: record.permission === 'full' ? 'full' : 'read',
  disabled: record.disabled === true,
  last_used_at: typeof record.last_used_at === 'string' ? record.last_used_at : '',
  created: typeof record.created === 'string' ? record.created : '',
})

const fieldClass =
  'w-full min-w-0 rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15'
const secondaryButton =
  'rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50'

const SettingsView = ({ tags, tasks, onDeleteTag }: Props) => {
  const [bots, setBots] = useState<BotRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [tagBusyId, setTagBusyId] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [name, setName] = useState('')
  const [permission, setPermission] = useState<'read' | 'full'>('full')
  const [issued, setIssued] = useState<IssuedToken | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const refresh = async () => {
    const list = await pb.collection('bots').getFullList({ sort: '-created' })
    setBots(list.map(asBot))
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const list = await pb.collection('bots').getFullList({ sort: '-created' })
        if (!cancelled) {
          setBots(list.map(asBot))
          setError('')
        }
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleCreate = async () => {
    const trimmed = name.trim()
    if (!trimmed || createBusy) return
    setCreateBusy(true)
    setError('')
    setCopied(false)
    try {
      const created = await pb.send<{ id: string; name: string; token: string }>('/api/tasks/bots', {
        method: 'POST',
        body: { name: trimmed, permission },
      })
      setIssued({ botId: created.id, name: created.name, token: created.token })
      setName('')
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setCreateBusy(false)
    }
  }

  const handleToggle = async (bot: BotRecord) => {
    if (busyId) return
    setBusyId(bot.id)
    setError('')
    try {
      await pb.collection('bots').update(bot.id, { disabled: !bot.disabled })
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyId('')
    }
  }

  const handleDelete = async (bot: BotRecord) => {
    if (busyId) return
    if (!window.confirm(`Usunąć bota „${bot.name}”? Jego token przestanie działać.`)) return
    setBusyId(bot.id)
    setError('')
    try {
      await pb.collection('bots').delete(bot.id)
      if (issued?.botId === bot.id) setIssued(null)
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusyId('')
    }
  }

  const copyToken = async () => {
    if (!issued) return
    try {
      await navigator.clipboard.writeText(issued.token)
      setCopied(true)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const handleDeleteTag = async (tag: LocalTag) => {
    if (tagBusyId) return
    setTagBusyId(tag.id)
    try {
      await onDeleteTag(tag)
    } finally {
      setTagBusyId('')
    }
  }

  let botsEmptyMessage = ''
  if (loading) botsEmptyMessage = 'Ładowanie...'
  else if (bots.length === 0) botsEmptyMessage = 'Brak botów.'

  return (
    <div className="mt-4 space-y-5">
      <section className="rounded-2xl border border-line bg-panel p-4 md:p-5">
        <h2 className="text-sm font-semibold">Tokeny botów</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Tokeny służą do dostępu do API i MCP jako bot. Token jest pokazany tylko raz, zaraz po utworzeniu.
        </p>

        {issued ? (
          <div
            data-testid="bot-token"
            className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft/50 p-3.5 sm:p-4"
          >
            <p className="text-xs font-semibold text-accent">Token bota: {issued.name}</p>
            <p className="mt-1 text-xs text-muted">Skopiuj go teraz. Po ukryciu nie będzie już pokazany.</p>
            <code className="mt-2 block break-all rounded-xl border border-line bg-panel px-3 py-2 text-xs text-ink">
              {issued.token}
            </code>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  void copyToken()
                }}
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover"
              >
                {copied ? 'Skopiowano' : 'Kopiuj token'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIssued(null)
                  setCopied(false)
                }}
                className={secondaryButton}
              >
                Ukryj token
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              Nazwa bota
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void handleCreate()
                }
              }}
              placeholder="np. Dwaget"
              aria-label="Nazwa bota"
              className={fieldClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              Uprawnienie
            </span>
            <select
              value={permission}
              onChange={(event) => setPermission(event.target.value as 'read' | 'full')}
              aria-label="Uprawnienie bota"
              className={fieldClass}
            >
              <option value="read">Odczyt</option>
              <option value="full">Pełny</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              void handleCreate()
            }}
            disabled={createBusy || !name.trim()}
            className="min-h-10 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createBusy ? 'Tworzę...' : 'Utwórz bota'}
          </button>
        </div>
        {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Boty</h2>
          <span className="text-xs tabular-nums text-muted">{bots.length}</span>
        </div>
        {botsEmptyMessage ? (
          <p className="mt-4 text-sm text-muted">{botsEmptyMessage}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper/40">
            {bots.map((bot) => (
              <li key={bot.id} data-testid="bot-row" className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    <span className="truncate">{bot.name}</span>
                    {bot.disabled ? (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-semibold text-danger">
                        Wyłączony
                      </span>
                    ) : (
                      <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold text-ok">
                        Aktywny
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {bot.permission === 'full' ? 'Pełny dostęp' : 'Odczyt'}
                    {bot.last_used_at ? `, ostatnio użyty ${formatLocalDateTime(bot.last_used_at)}` : ', jeszcze nieużywany'}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleToggle(bot)
                    }}
                    disabled={busyId === bot.id}
                    className={secondaryButton}
                  >
                    {bot.disabled ? 'Włącz' : 'Wyłącz'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleDelete(bot)
                    }}
                    disabled={busyId === bot.id}
                    className="rounded-xl border border-danger/20 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger transition hover:border-danger/40 disabled:opacity-50"
                  >
                    Usuń
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Tagi</h2>
          <span className="text-xs tabular-nums text-muted">{tags.length}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Usunięcie tagu ukrywa go z list i wyboru, ale zadania i historia zachowują przypisanie.
        </p>
        {tags.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Brak tagów.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper/40">
            {tags.map((tag) => {
              const activeCount = tasks.filter(
                (task) => !task.deleted_at && (task.tags ?? []).includes(tag.id),
              ).length
              const deletedCount = tasks.filter(
                (task) => Boolean(task.deleted_at) && (task.tags ?? []).includes(tag.id),
              ).length
              return (
                <li key={tag.id} data-testid="tag-row" className="flex items-center gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span className={`size-2 shrink-0 rounded-full ${tagTone(tag.name).dot}`} />
                      <span className="truncate">{tag.name}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Aktywne zadania: {activeCount}, usunięte: {deletedCount}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Usuń tag ${tag.name}`}
                    disabled={tagBusyId === tag.id}
                    onClick={() => {
                      void handleDeleteTag(tag)
                    }}
                    className="shrink-0 rounded-xl border border-danger/20 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger transition hover:border-danger/40 disabled:opacity-50"
                  >
                    Usuń
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

export { SettingsView }
