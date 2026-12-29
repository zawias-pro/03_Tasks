import { useState } from 'react'
import { localDateKey } from '../lib/dates.ts'
import type { LocalTask } from '../model.ts'

type Props = {
  tasks: LocalTask[]
  today: string
  onOpenTask: (id: string) => void
}

const weekdays = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'niedz']
const navButton =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-xl border border-line bg-panel px-2.5 text-xs font-medium text-ink transition hover:border-accent/40'

const dueTime = (value: string) => {
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const hours = date.getHours()
  const minutes = date.getMinutes()
  if (hours === 0 && minutes === 0) return ''
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

const TimelineCalendar = ({ tasks, today, onOpenTask }: Props) => {
  const [cursor, setCursor] = useState(() => {
    const [year, month] = today.split('-').map(Number)
    return new Date(year, month - 1, 1)
  })
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthLabel = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(cursor)
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7
  const days = Array.from({ length: cellCount }, (_, index) => new Date(year, month, 1 - offset + index))
  const tasksByDay = new Map<string, LocalTask[]>()
  for (const task of tasks) {
    if (!task.due_at) continue
    const key = localDateKey(task.due_at)
    const list = tasksByDay.get(key)
    if (list) list.push(task)
    else tasksByDay.set(key, [task])
  }
  for (const list of tasksByDay.values()) {
    list.sort((left, right) => left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pl'))
  }
  const shiftMonth = (delta: number) => setCursor((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1))
  const goToday = () => {
    const [todayYear, todayMonth] = today.split('-').map(Number)
    setCursor(new Date(todayYear, todayMonth - 1, 1))
  }

  return (
    <section className="mt-3" data-testid="timeline-calendar">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 data-testid="calendar-month" className="text-base font-semibold tracking-tight text-ink">
          {monthLabel}
        </h2>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Poprzedni miesiąc" onClick={() => shiftMonth(-1)} className={navButton}>
            ‹
          </button>
          <button type="button" onClick={goToday} className={navButton}>
            Dziś
          </button>
          <button type="button" aria-label="Następny miesiąc" onClick={() => shiftMonth(1)} className={navButton}>
            ›
          </button>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-line">
        <div className="overflow-x-auto">
          <div className="min-w-[42rem]">
            <div className="grid grid-cols-7 gap-px bg-line">
              {weekdays.map((weekday) => (
                <div key={weekday} className="bg-paper/80 px-2 py-1.5 text-center text-[11px] font-medium text-muted">
                  {weekday}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-px bg-line">
              {days.map((day) => {
                const key = localDateKey(day)
                const isToday = key === today
                const sameMonth = day.getMonth() === month
                const dayTasks = tasksByDay.get(key) ?? []
                return (
                  <div
                    key={key}
                    data-calendar-day={key}
                    data-today={isToday ? 'true' : undefined}
                    data-outside-month={sameMonth ? undefined : 'true'}
                    className={`min-h-[6.5rem] min-w-0 p-1.5 ${sameMonth ? 'bg-panel' : 'bg-paper/50'}`}
                  >
                    <div className="mb-1 flex justify-end">
                      <span
                        className={
                          isToday
                            ? 'grid size-5 place-items-center rounded-full bg-accent text-[11px] font-semibold text-white'
                            : `text-[11px] tabular-nums ${sameMonth ? 'text-muted' : 'text-muted/40'}`
                        }
                      >
                        {day.getDate()}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {dayTasks.map((task) => {
                        const done = task.status === 'done'
                        const event = (task.kind ?? 'task') === 'event'
                        const high = task.priority === 'high'
                        const futureAvailable =
                          Boolean(task.available_from) && localDateKey(task.available_from) > today
                        const time = dueTime(task.due_at)
                        let pillTone = 'border-l-muted/50 bg-paper/60 text-ink'
                        if (done) pillTone = 'border-l-muted/40 bg-paper/50 text-muted line-through'
                        else if (event) pillTone = 'border-l-ok bg-ok-soft/60 text-ink'
                        else if (high) pillTone = 'border-l-accent bg-accent-soft/60 text-ink'
                        return (
                          <button
                            key={task.id}
                            type="button"
                            data-testid="calendar-task"
                            onClick={() => onOpenTask(task.id)}
                            title={`${task.title}${time ? ` ${time}` : ''}`}
                            className={`flex w-full min-w-0 items-center gap-1 rounded-md border border-line border-l-[3px] px-1 py-0.5 text-left text-[11px] font-medium leading-tight transition hover:border-accent/40 ${pillTone} ${futureAvailable ? 'opacity-50' : ''}`}
                          >
                            <span className="min-w-0 flex-1 truncate">{task.title}</span>
                            {time ? <span className="shrink-0 text-[10px] opacity-70">{time}</span> : null}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default TimelineCalendar
