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

const tagPills = [
  'bg-teal-500/15 text-teal-900',
  'bg-amber-500/20 text-amber-900',
  'bg-rose-500/15 text-rose-900',
  'bg-violet-500/15 text-violet-900',
  'bg-sky-500/15 text-sky-900',
  'bg-emerald-500/15 text-emerald-900',
  'bg-orange-500/20 text-orange-900',
  'bg-stone-500/15 text-stone-800',
] as const

const statusLabel = (status: TaskStatus) => statusLabels[status]
const statusDot = (status: TaskStatus) => statusDotClasses[status]

const tagTone = (name: string) => {
  let hash = 0
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  const index = hash % tagDots.length
  return { dot: tagDots[index], pill: tagPills[index] }
}

export { statusDot, statusLabel, tagTone }
