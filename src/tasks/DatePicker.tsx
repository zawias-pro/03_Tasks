import { useEffect, useRef, useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { pl } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import './DatePicker.css'
import { localDateKey } from '../lib/dates.ts'

type Props = {
  id?: string
  ariaLabel: string
  value: string
  kind: 'date' | 'datetime' | 'optional-time'
  clearLabel: string
  onChange: (value: string) => void
  onDone: () => void
}

const dateFromKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  if (!year || !month || !day) return undefined
  return new Date(year, month - 1, day)
}

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'))

const CalendarIcon = ({ className = 'size-4' }: { className?: string }) => (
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
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
  </svg>
)

const CloseIcon = ({ className = 'size-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
  </svg>
)

const DatePicker = ({ id, ariaLabel, value, kind, clearLabel, onChange, onDone }: Props) => {
  const [open, setOpen] = useState(true)
  const [today] = useState(() => new Date())
  const rootRef = useRef<HTMLDivElement>(null)
  const datePart = value.slice(0, 10)
  const selectedDate = dateFromKey(datePart)
  const optionalTime = kind === 'optional-time'
  let timePart = ''
  if (kind === 'datetime') timePart = value.includes('T') ? value.slice(11, 16) : '09:00'
  else if (kind === 'optional-time' && value.includes('T')) timePart = value.slice(11, 16)
  const hour = timePart.slice(0, 2)
  const minute = timePart.slice(3, 5)
  const display = kind === 'date' ? value : value.replace('T', ' ')
  const placeholder = kind === 'datetime' ? 'Wybierz termin' : 'Wybierz datę'

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open])

  const setTime = (nextHour: string, nextMinute: string) => {
    if (!datePart) return
    if (kind === 'optional-time') {
      onChange(nextHour ? `${datePart}T${nextHour}:${nextMinute || '00'}` : datePart)
      return
    }
    onChange(`${datePart}T${nextHour}:${nextMinute}`)
  }

  return (
    <div ref={rootRef} className="relative flex min-w-0 flex-1 items-center justify-end gap-1.5">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-9 min-w-0 max-w-[200px] flex-1 items-center justify-between gap-2 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-right text-sm text-ink outline-none transition hover:border-accent/40 focus:border-accent focus:ring-2 focus:ring-accent/15"
      >
        <span className={`min-w-0 truncate ${display ? '' : 'text-muted'}`}>{display || placeholder}</span>
        <CalendarIcon className="size-4 shrink-0 text-muted" />
      </button>
      {value ? (
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            onChange('')
            setOpen(false)
            onDone()
          }}
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel text-muted transition hover:border-ink/20 hover:text-ink"
        >
          <CloseIcon />
        </button>
      ) : null}
      {open ? (
        <div
          data-testid="date-picker-popover"
          role="dialog"
          aria-label={ariaLabel}
          className="absolute right-0 top-full z-40 mt-1 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-panel p-3 shadow-2xl"
        >
          <DayPicker
            mode="single"
            locale={pl}
            selected={selectedDate}
            defaultMonth={selectedDate ?? today}
            onSelect={(day) => {
              if (!day) return
              const key = localDateKey(day)
              if (kind === 'date') {
                onChange(key)
                setOpen(false)
                onDone()
              } else if (kind === 'optional-time') {
                onChange(timePart ? `${key}T${timePart}` : key)
              } else {
                onChange(`${key}T${hour}:${minute}`)
              }
            }}
            showOutsideDays
            fixedWeeks
            weekStartsOn={1}
            navLayout="around"
          />
          {kind !== 'date' ? (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Godzina"
                  value={hour}
                  disabled={!selectedDate}
                  onChange={(event) => setTime(event.target.value, minute)}
                  className="rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink outline-none focus:border-accent disabled:opacity-50"
                >
                  {optionalTime ? <option value="">--</option> : null}
                  {hours.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <span className="text-muted">:</span>
                <select
                  aria-label="Minuta"
                  value={minute}
                  disabled={!selectedDate || (optionalTime && !hour)}
                  onChange={(event) => setTime(hour, event.target.value)}
                  className="rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink outline-none focus:border-accent disabled:opacity-50"
                >
                  {optionalTime ? <option value="">--</option> : null}
                  {minutes.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onDone()
                }}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover"
              >
                Gotowe
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export { DatePicker }
