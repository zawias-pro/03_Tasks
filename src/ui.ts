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

const tagPalette = [
  { value: 'teal', label: 'Turkusowy', dot: 'bg-teal-500', pill: 'bg-teal-500/15 text-teal-900' },
  { value: 'amber', label: 'Bursztynowy', dot: 'bg-amber-500', pill: 'bg-amber-500/20 text-amber-900' },
  { value: 'rose', label: 'Różowy', dot: 'bg-rose-500', pill: 'bg-rose-500/15 text-rose-900' },
  { value: 'violet', label: 'Fioletowy', dot: 'bg-violet-500', pill: 'bg-violet-500/15 text-violet-900' },
  { value: 'sky', label: 'Błękitny', dot: 'bg-sky-500', pill: 'bg-sky-500/15 text-sky-900' },
  { value: 'emerald', label: 'Zielony', dot: 'bg-emerald-500', pill: 'bg-emerald-500/15 text-emerald-900' },
  { value: 'orange', label: 'Pomarańczowy', dot: 'bg-orange-500', pill: 'bg-orange-500/20 text-orange-900' },
  { value: 'stone', label: 'Kamienny', dot: 'bg-stone-500', pill: 'bg-stone-500/15 text-stone-800' },
] as const

const tagColorOptions = tagPalette.map(({ value, label, dot }) => ({ value, label, dot }))

const statusLabel = (status: TaskStatus) => statusLabels[status]
const statusDot = (status: TaskStatus) => statusDotClasses[status]

const tagTone = (tag: { name: string; color?: string }) => {
  const chosen = tag.color ? tagPalette.find((item) => item.value === tag.color) : undefined
  if (chosen) return chosen
  let hash = 0
  for (const char of tag.name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return tagPalette[hash % tagPalette.length]
}

export { statusDot, statusLabel, tagColorOptions, tagTone }
