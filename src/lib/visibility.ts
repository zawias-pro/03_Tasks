const DONE_VISIBLE_MS = 24 * 60 * 60 * 1000

type CompletionLike = {
  status: string
  completed_at?: string
}

const completedMsOf = (value: string | undefined) => {
  if (!value) return Number.NaN
  return Date.parse(value.includes('T') ? value : value.replace(' ', 'T'))
}

const isDoneExpired = (task: CompletionLike, nowMs: number) => {
  if (task.status !== 'done') return false
  const completedMs = completedMsOf(task.completed_at)
  if (!Number.isFinite(completedMs)) return true
  return nowMs - completedMs >= DONE_VISIBLE_MS
}

export { DONE_VISIBLE_MS, isDoneExpired }
