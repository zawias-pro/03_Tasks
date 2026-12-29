const pad2 = (value: number) => String(value).padStart(2, '0')

const parseDate = (value: string): Date | null => {
  if (!value) return null
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

const parseDateKey = (key: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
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

const formatOptionalLocalDateTime = (value: string): string => {
  const date = parseDate(value)
  if (!date) return value || ''
  if (date.getHours() === 0 && date.getMinutes() === 0) return localDateKey(date)
  return `${localDateKey(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const optionalLocalTime = (value: string): string => {
  const date = parseDate(value)
  if (!date) return ''
  const hours = date.getHours()
  const minutes = date.getMinutes()
  if (hours === 0 && minutes === 0) return ''
  return `${pad2(hours)}:${pad2(minutes)}`
}

const toLocalDateTimeInput = (value: string): string => {
  if (!value) return ''
  const date = parseDate(value)
  if (!date) return ''
  return `${localDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const toOptionalLocalDateTimeInput = (value: string): string => {
  if (!value) return ''
  const date = parseDate(value)
  if (!date) return ''
  if (date.getHours() === 0 && date.getMinutes() === 0) return localDateKey(date)
  return `${localDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

const fromOptionalLocalDateTimeInput = (value: string): string => {
  if (!value) return ''
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

const addDaysKey = (key: string, days: number): string => {
  const date = parseDateKey(key)
  if (!date) return ''
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) + days * 86400000)
  return utc.toISOString().slice(0, 10)
}

const weekStartKey = (value: string | Date): string => {
  const key = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : localDateKey(value)
  const date = parseDateKey(key)
  if (!date) return ''
  const offset = (date.getDay() + 6) % 7
  return addDaysKey(key, -offset)
}

const weekEndKey = (mondayKey: string): string => addDaysKey(mondayKey, 6)

const isMondayKey = (key: string): boolean => {
  const date = parseDateKey(key)
  return Boolean(date && date.getDay() === 1)
}

const formatWeekRange = (mondayKey: string): string => {
  const endKey = weekEndKey(mondayKey)
  if (!parseDateKey(mondayKey) || !parseDateKey(endKey)) return 'Brak'
  const sameYear = mondayKey.slice(0, 4) === endKey.slice(0, 4)
  const start = `${mondayKey.slice(8, 10)}.${mondayKey.slice(5, 7)}${sameYear ? '' : `.${mondayKey.slice(0, 4)}`}`
  const end = `${endKey.slice(8, 10)}.${endKey.slice(5, 7)}${sameYear ? '' : `.${endKey.slice(0, 4)}`}`
  return `${start}-${end}`
}

const todayLocalKey = () => localDateKey(new Date())

export {
  addDaysKey,
  formatLocalDate,
  formatLocalDateTime,
  formatOptionalLocalDateTime,
  formatWeekRange,
  fromOptionalLocalDateTimeInput,
  isMondayKey,
  localDateKey,
  optionalLocalTime,
  parseDateKey,
  toLocalDateTimeInput,
  toOptionalLocalDateTimeInput,
  todayLocalKey,
  weekEndKey,
  weekStartKey,
}
