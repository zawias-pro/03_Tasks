import { useState } from 'react'
import type { LocalTag, LocalTask } from './model.ts'
import { tagColorOptions, tagTone } from './ui.ts'

type Props = {
  tags: LocalTag[]
  tasks: LocalTask[]
  onArchive: (tag: LocalTag) => Promise<void>
  onRestore: (tag: LocalTag) => Promise<void>
  onRename: (id: string, name: string) => Promise<boolean>
  onColor: (id: string, color: string) => Promise<void>
}

const secondaryButton =
  'rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-ink/20 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50'

const TagsView = ({ tags, tasks, onArchive, onRestore, onRename, onColor }: Props) => {
  const [editingId, setEditingId] = useState('')
  const [editName, setEditName] = useState('')
  const [busyId, setBusyId] = useState('')
  const activeTags = tags
    .filter((tag) => !tag.deleted_at)
    .sort((left, right) => left.name.localeCompare(right.name, 'pl'))
  const archivedTags = tags
    .filter((tag) => Boolean(tag.deleted_at))
    .sort((left, right) => left.name.localeCompare(right.name, 'pl'))

  const startRename = (tag: LocalTag) => {
    setEditingId(tag.id)
    setEditName(tag.name)
  }

  const saveRename = async (tag: LocalTag) => {
    if (busyId) return
    const trimmed = editName.trim()
    if (trimmed === tag.name) {
      setEditingId('')
      return
    }
    setBusyId(tag.id)
    const ok = await onRename(tag.id, trimmed)
    setBusyId('')
    if (ok) setEditingId('')
  }

  const tagCounts = (tag: LocalTag) => {
    const active = tasks.filter((task) => !task.deleted_at && (task.tags ?? []).includes(tag.id)).length
    const deleted = tasks.filter((task) => Boolean(task.deleted_at) && (task.tags ?? []).includes(tag.id)).length
    return `Aktywne zadania: ${active}, usunięte: ${deleted}`
  }

  const runAction = async (tag: LocalTag, action: (tag: LocalTag) => Promise<void>) => {
    setBusyId(tag.id)
    try {
      await action(tag)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="mt-4 space-y-5" data-testid="tags-view">
      <section className="rounded-2xl border border-line bg-panel p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Aktywne tagi</h2>
          <span className="text-xs tabular-nums text-muted">{activeTags.length}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Zmień nazwę lub kolor tagu albo zarchiwizuj go. Archiwizacja ukrywa tag z list i wyboru, ale zadania i
          historia zachowują przypisanie.
        </p>
        {activeTags.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Brak tagów. Dodasz je w edytorze zadania.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper/40">
            {activeTags.map((tag) => {
              const tone = tagTone(tag)
              const editing = editingId === tag.id
              return (
                <li key={tag.id} data-testid="tag-row" className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    {editing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void saveRename(tag)
                            }
                            if (event.key === 'Escape') {
                              setEditingId('')
                              setEditName('')
                            }
                          }}
                          aria-label={`Nowa nazwa tagu ${tag.name}`}
                          autoFocus
                          className="min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 py-1.5 text-sm text-ink outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          disabled={busyId === tag.id}
                          onClick={() => {
                            void saveRename(tag)
                          }}
                          className={secondaryButton}
                        >
                          Zapisz
                        </button>
                        <button type="button" onClick={() => setEditingId('')} className={secondaryButton}>
                          Anuluj
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`inline-flex min-h-7 max-w-full items-center rounded-full px-2.5 py-1 text-xs font-medium ${tone.pill}`}
                      >
                        <span className="truncate">#{tag.name}</span>
                      </span>
                    )}
                    <p className="mt-1 text-[11px] text-muted">{tagCounts(tag)}</p>
                  </div>
                  {editing ? null : (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5">
                        <span className={`size-2.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
                        <select
                          value={tag.color || ''}
                          onChange={(event) => {
                            void onColor(tag.id, event.target.value)
                          }}
                          aria-label={`Kolor tagu ${tag.name}`}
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
                        aria-label={`Zmień nazwę tagu ${tag.name}`}
                        onClick={() => startRename(tag)}
                        className={secondaryButton}
                      >
                        Zmień nazwę
                      </button>
                      <button
                        type="button"
                        aria-label={`Archiwizuj tag ${tag.name}`}
                        disabled={busyId === tag.id}
                        onClick={() => {
                          void runAction(tag, onArchive)
                        }}
                        className="rounded-xl border border-danger/20 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger transition hover:border-danger/40 disabled:opacity-50"
                      >
                        Archiwizuj
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {archivedTags.length > 0 ? (
        <section className="rounded-2xl border border-line bg-panel p-4 md:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Zarchiwizowane tagi</h2>
            <span className="text-xs tabular-nums text-muted">{archivedTags.length}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Możesz przywrócić archiwalny tag, o ile żaden aktywny tag nie używa już tej nazwy.
          </p>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper/40">
            {archivedTags.map((tag) => (
              <li key={tag.id} data-testid="archived-tag-row" className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <span className="inline-flex max-w-full items-center rounded-full border border-dashed border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted">
                    <span className="truncate">#{tag.name}</span>
                  </span>
                  <p className="mt-1 text-[11px] text-muted">{tagCounts(tag)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Przywróć tag ${tag.name}`}
                  disabled={busyId === tag.id}
                  onClick={() => {
                    void runAction(tag, onRestore)
                  }}
                  className={secondaryButton}
                >
                  Przywróć
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export { TagsView }
