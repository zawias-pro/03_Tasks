import { addDaysKey, isMondayKey, localDateKey, weekEndKey, weekStartKey } from '../lib/dates.ts'
import type { LocalTask } from '../model.ts'

type WeekOccurrence = 'manual' | 'auto'

const taskRange = (task: LocalTask): [string, string] | null => {
  const isEvent = (task.kind ?? 'task') === 'event'
  const startValue = isEvent ? task.starts_at : task.available_from
  const endValue = isEvent ? task.ends_at : task.due_at
  const start = startValue ? localDateKey(startValue) : ''
  const end = endValue ? localDateKey(endValue) : ''
  if (isEvent && !start) return null
  if (start && end && end < start) return null
  const point = start || end
  if (!point) return null
  return [start || end, end || start]
}

const taskOverlapsWeek = (task: LocalTask, weekKey: string): boolean => {
  const range = taskRange(task)
  if (!range) return false
  return range[0] <= weekEndKey(weekKey) && range[1] >= weekKey
}

const taskWeekOccurrence = (task: LocalTask, weekKey: string): WeekOccurrence | null => {
  if (task.deleted_at) return null
  if ((task.kind ?? 'task') === 'task' && task.planned_week === weekKey) return 'manual'
  return taskOverlapsWeek(task, weekKey) ? 'auto' : null
}

const sidebarWeekKeys = (tasks: LocalTask[], currentWeek: string): string[] => {
  const keys = new Set<string>([currentWeek])
  for (let offset = 1; offset <= 3; offset += 1) keys.add(addDaysKey(currentWeek, offset * 7))
  for (const task of tasks) {
    if (task.deleted_at || task.status === 'done' || (task.kind ?? 'task') === 'event') continue
    if (task.planned_week && isMondayKey(task.planned_week)) keys.add(task.planned_week)
    const range = taskRange(task)
    if (!range) continue
    const firstWeek = weekStartKey(range[0])
    const endWeek = weekStartKey(range[1])
    const lastPast = addDaysKey(currentWeek, -7)
    if (!firstWeek || !endWeek || !lastPast) continue
    let cursor = endWeek > lastPast ? lastPast : endWeek
    let guard = 0
    while (cursor && cursor >= firstWeek && guard < 520) {
      keys.add(cursor)
      guard += 1
      const previous = addDaysKey(cursor, -7)
      if (!previous || previous >= cursor) break
      cursor = previous
    }
  }
  return [...keys].sort()
}

export { sidebarWeekKeys, taskOverlapsWeek, taskRange, taskWeekOccurrence }
export type { WeekOccurrence }
