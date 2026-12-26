const pad2 = (value: number) => String(value).padStart(2, '0')

const parseDate = (value: string): Date | null => {
  if (!value) return null
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

const localDateKey = (value: string | Date): string => {
  const date = typeof value === 'string' ? parseDate(value) : value
  if (!date) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

const formatLocalDate = (value: string): string => localDateKey(value) || 'brak'

const formatLocalDateTime = (value: string): string => {
  const date = parseDate(value)
  if (!date) return value || 'brak'
  return `${localDateKey(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const toLocalDateTimeInput = (value: string): string => {
  if (!value) return ''
  const date = parseDate(value)
  if (!date) return ''
  return `${localDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const todayLocalKey = () => localDateKey(new Date())

export { formatLocalDate, formatLocalDateTime, localDateKey, toLocalDateTimeInput, todayLocalKey }
