import type { TaskStatus } from './model.ts'

const statusLabels: Record<TaskStatus, string> = {
  open: 'Otwarte',
  in_progress: 'W trakcie',
  done: 'Zrobione',
}

const statusClasses: Record<TaskStatus, string> = {
  open: 'border-line bg-paper text-muted',
  in_progress: 'border-warn/20 bg-warn-soft text-warn',
  done: 'border-ok/20 bg-ok-soft text-ok',
}

const tagPalette = [
  { dot: 'bg-teal-500', chip: 'border-teal-200 bg-teal-50 text-teal-800' },
  { dot: 'bg-amber-500', chip: 'border-amber-200 bg-amber-50 text-amber-800' },
  { dot: 'bg-rose-500', chip: 'border-rose-200 bg-rose-50 text-rose-800' },
  { dot: 'bg-violet-500', chip: 'border-violet-200 bg-violet-50 text-violet-800' },
  { dot: 'bg-sky-500', chip: 'border-sky-200 bg-sky-50 text-sky-800' },
  { dot: 'bg-emerald-500', chip: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  { dot: 'bg-orange-500', chip: 'border-orange-200 bg-orange-50 text-orange-800' },
  { dot: 'bg-stone-500', chip: 'border-stone-300 bg-stone-100 text-stone-800' },
] as const

const statusLabel = (status: TaskStatus) => statusLabels[status]
const statusTone = (status: TaskStatus) => statusClasses[status]

const tagTone = (name: string) => {
  let hash = 0
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return tagPalette[hash % tagPalette.length]
}

export { statusLabel, statusTone, tagTone }
