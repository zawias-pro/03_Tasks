import type { TaskStatus } from './model.ts'

const statusLabels: Record<TaskStatus, string> = {
  open: 'Otwarte',
  in_progress: 'W trakcie',
  done: 'Zrobione',
}

const statusDotClasses: Record<TaskStatus, string> = {
  open: 'bg-muted',
  in_progress: 'bg-warn',
  done: 'bg-ok',
}

const tagDots = [
  'bg-teal-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-violet-500',
  'bg-sky-500',
  'bg-emerald-500',
  'bg-orange-500',
  'bg-stone-500',
] as const

const statusLabel = (status: TaskStatus) => statusLabels[status]
const statusDot = (status: TaskStatus) => statusDotClasses[status]

const tagTone = (name: string) => {
  let hash = 0
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return { dot: tagDots[hash % tagDots.length] }
}

export { statusDot, statusLabel, tagTone }
