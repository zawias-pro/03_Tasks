import { useState } from 'react'
import { addDaysKey, localDateKey, optionalLocalTime } from '../lib/dates.ts'
import type { LocalTask } from '../model.ts'

type Props = {
  tasks: LocalTask[]
  today: string
  onOpenTask: (id: string) => void
}

const weekdays = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'niedz']
const navButton =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-xl border border-line bg-panel px-2.5 text-xs font-medium text-ink transition hover:border-accent/40'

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
  const addToDay = (key: string, task: LocalTask) => {
    const list = tasksByDay.get(key)
    if (list) list.push(task)
    else tasksByDay.set(key, [task])
  }
  for (const task of tasks) {
    const event = (task.kind ?? 'task') === 'event'
    const startValue = event ? task.starts_at || task.due_at : task.due_at
    if (!startValue) continue
    const startKey = localDateKey(startValue)
    if (!startKey) continue
    if (!event) {
      addToDay(startKey, task)
      continue
    }
    const endKey = task.ends_at ? localDateKey(task.ends_at) : startKey
    let key = startKey
    let guard = 0
    while (key && key <= (endKey >= startKey ? endKey : startKey) && guard < 400) {
      addToDay(key, task)
      guard += 1
      if (key === (endKey >= startKey ? endKey : startKey)) break
      key = addDaysKey(key, 1)
    }
  }
  const sortValue = (task: LocalTask) =>
    (task.kind ?? 'task') === 'event' ? task.starts_at || task.due_at : task.due_at
  for (const list of tasksByDay.values()) {
    list.sort((left, right) => sortValue(left).localeCompare(sortValue(right)) || left.title.localeCompare(right.title, 'pl'))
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
          <div className="min-w-[38rem]">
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
                    <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                      {dayTasks.map((task) => {
                        const done = task.status === 'done'
                        const event = (task.kind ?? 'task') === 'event'
                        const high = task.priority === 'high'
                        const time = optionalLocalTime(event ? task.starts_at || task.due_at : task.due_at)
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
                            data-kind={event ? 'event' : 'task'}
                            className={`flex w-full min-w-0 items-center gap-1 rounded-md border border-line border-l-[3px] px-1 py-0.5 text-left text-[11px] font-medium leading-tight transition hover:border-accent/40 ${pillTone}`}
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
