import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const binary = process.env.POCKETBASE_BIN
const root = dirname(dirname(fileURLToPath(import.meta.url)))

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const warsawParts = (value) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const values = {}
  for (const part of parts) values[part.type] = part.value
  return values
}
const warsawDateKey = (value) => {
  const p = warsawParts(value)
  return `${p.year}-${p.month}-${p.day}`
}
const warsawDateTimeKey = (value) => {
  const p = warsawParts(value)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}
const addDaysKey = (key, days) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) + days * 86400000).toISOString().slice(0, 10)
}
const warsawLocalToIso = (dateKey, time) => {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const target = Date.UTC(year, month - 1, day, hour, minute, 0)
  let guess = target
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const p = warsawParts(guess)
    const localAsUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), 0)
    guess += target - localAsUtc
  }
  return new Date(guess).toISOString()
}
const warsawWeekStart = (dateKey) => {
  const [year, month, day] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const offset = (weekday + 6) % 7
  return addDaysKey(dateKey, -offset)
}

test('PocketBase schema, audit hooks and soft delete', { skip: !binary }, async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tasks-pb-'))
  const port = 19200 + Math.floor(Math.random() * 1000)
  const base = `http://127.0.0.1:${port}`

  const superuser = spawnSync(
    binary,
    ['superuser', 'upsert', 'admin@example.com', 'strong-admin-pass', '--dir', dataDir],
    { encoding: 'utf8' },
  )
  assert.equal(superuser.status, 0, superuser.stderr || superuser.stdout)

  const server = spawn(
    binary,
    [
      'serve',
      `--http=127.0.0.1:${port}`,
      `--dir=${dataDir}`,
      `--migrationsDir=${join(root, 'pb_migrations')}`,
      `--hooksDir=${join(root, 'pb_hooks')}`,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let logs = ''
  server.stdout.on('data', (chunk) => (logs += chunk))
  server.stderr.on('data', (chunk) => (logs += chunk))

  const api = async (path, options = {}, token) => {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
    if (token) headers.Authorization = token
    const response = await fetch(base + path, { ...options, headers })
    const text = await response.text()
    let body = text
    try {
      body = JSON.parse(text)
    } catch {}
    return { status: response.status, body }
  }

  try {
    let healthy = false
    for (let attempt = 0; attempt < 60 && !healthy; attempt++) {
      try {
        const response = await fetch(`${base}/api/health`)
        healthy = response.ok
      } catch {}
      if (!healthy) await wait(150)
    }
    assert.ok(healthy, `PocketBase did not start: ${logs}`)

    const adminAuth = await api('/api/collections/_superusers/auth-with-password', {
      method: 'POST',
      body: JSON.stringify({ identity: 'admin@example.com', password: 'strong-admin-pass' }),
    })
    assert.equal(adminAuth.status, 200, JSON.stringify(adminAuth.body))
    const admin = adminAuth.body.token

    const createUser = async (email) => {
      const result = await api(
        '/api/collections/users/records',
        { method: 'POST', body: JSON.stringify({ email, password: 'user-pass-1234', passwordConfirm: 'user-pass-1234' }) },
        admin,
      )
      assert.equal(result.status, 200, JSON.stringify(result.body))
      return result.body
    }
    const user = await createUser('owner@example.com')
    const userAuth = await api('/api/collections/users/auth-with-password', {
      method: 'POST',
      body: JSON.stringify({ identity: 'owner@example.com', password: 'user-pass-1234' }),
    })
    assert.equal(userAuth.status, 200, JSON.stringify(userAuth.body))
    const token = userAuth.body.token

    const workspaceRes = await api(
      '/api/collections/workspaces/records',
      { method: 'POST', body: JSON.stringify({ name: 'Osobisty', owner: user.id }) },
      token,
    )
    assert.equal(workspaceRes.status, 200, JSON.stringify(workspaceRes.body))
    const workspace = workspaceRes.body

    const botRes = await api(
      '/api/collections/bots/records',
      { method: 'POST', body: JSON.stringify({ name: 'BaseBot', permission: 'read', owner: user.id }) },
      token,
    )
    assert.equal(botRes.status, 200, JSON.stringify(botRes.body))

    const tagRes = await api(
      '/api/collections/tags/records',
      { method: 'POST', body: JSON.stringify({ workspace: workspace.id, name: 'Biurko' }) },
      token,
    )
    assert.equal(tagRes.status, 200, JSON.stringify(tagRes.body))
    const tag = tagRes.body

    const taskRes = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Wyślij fakturę do Piwik PRO', tags: [tag.id] }),
      },
      token,
    )
    assert.equal(taskRes.status, 200, JSON.stringify(taskRes.body))
    const task = taskRes.body
    assert.equal(task.status, 'open')
    assert.equal(task.inbox, true)
    assert.equal(task.priority, 'normal')
    assert.equal(task.kind, 'task')
    assert.equal(task.recurrence_kind, 'none')

    const listEvents = async (workspaceId) => {
      const result = await api(
        `/api/collections/events/records?perPage=100&filter=${encodeURIComponent(`workspace = "${workspaceId}"`)}`,
        {},
        token,
      )
      assert.equal(result.status, 200, JSON.stringify(result.body))
      return result.body.items.sort((a, b) => a.created.localeCompare(b.created))
    }

    const eventsAfterCreate = await listEvents(workspace.id)
    assert.deepEqual(
      eventsAfterCreate.map((event) => event.action),
      ['tags.create', 'tasks.create'],
    )
    assert.equal(eventsAfterCreate[1].actor_kind, 'user')
    assert.equal(eventsAfterCreate[1].actor_id, user.id)
    assert.equal(JSON.parse(eventsAfterCreate[1].after_json).title, 'Wyślij fakturę do Piwik PRO')

    const doneWithoutResolution = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'done' }) },
      token,
    )
    assert.equal(doneWithoutResolution.status, 400, JSON.stringify(doneWithoutResolution.body))

    const done = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'done', resolution: 'completed' }) },
      token,
    )
    assert.equal(done.status, 200, JSON.stringify(done.body))
    assert.equal(done.body.status, 'done')
    assert.equal(done.body.resolution, 'completed')
    assert.match(String(done.body.completed_at), /^\d{4}-\d{2}-\d{2}/)

    const deleted = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '2026-12-23 00:00:00.000Z' }) },
      token,
    )
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body))
    assert.ok(deleted.body.deleted_at)

    const hardDelete = await api(`/api/collections/tasks/records/${task.id}`, { method: 'DELETE' }, token)
    assert.ok([403, 404, 405].includes(hardDelete.status), JSON.stringify(hardDelete.body))

    const stillThere = await api(`/api/collections/tasks/records/${task.id}`, {}, token)
    assert.equal(stillThere.status, 200)
    assert.ok(stillThere.body.deleted_at)

    const restored = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '' }) },
      token,
    )
    assert.equal(restored.status, 200, JSON.stringify(restored.body))
    assert.equal(restored.body.deleted_at, '')

    const eventsAfterRestore = await listEvents(workspace.id)
    assert.deepEqual(
      eventsAfterRestore.map((event) => event.action),
      ['tags.create', 'tasks.create', 'tasks.update', 'task.delete', 'task.restore'],
    )
    assert.equal(JSON.parse(eventsAfterRestore[2].before_json).status, 'open')
    assert.equal(JSON.parse(eventsAfterRestore[2].after_json).resolution, 'completed')
    assert.equal(JSON.parse(eventsAfterRestore[3].before_json).deleted_at, '')
    assert.ok(JSON.parse(eventsAfterRestore[3].after_json).deleted_at)

    const tagHardDelete = await api(`/api/collections/tags/records/${tag.id}`, { method: 'DELETE' }, token)
    assert.ok([403, 404, 405].includes(tagHardDelete.status), JSON.stringify(tagHardDelete.body))
    const deletedTaskWithTag = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '2026-12-24 09:00:00.000Z' }) },
      token,
    )
    assert.equal(deletedTaskWithTag.status, 200, JSON.stringify(deletedTaskWithTag.body))
    const tagDeleted = await api(
      `/api/collections/tags/records/${tag.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '2026-12-24 10:00:00.000Z' }) },
      token,
    )
    assert.equal(tagDeleted.status, 200, JSON.stringify(tagDeleted.body))
    assert.ok(tagDeleted.body.deleted_at)
    const tagDeleteEvents = await api(
      `/api/collections/events/records?filter=${encodeURIComponent(`entity = "tags" && entity_id = "${tag.id}" && action = "tag.delete"`)}`,
      {},
      token,
    )
    assert.equal(tagDeleteEvents.status, 200, JSON.stringify(tagDeleteEvents.body))
    assert.equal(tagDeleteEvents.body.items.length, 1)
    assert.equal(JSON.parse(tagDeleteEvents.body.items[0].before_json).deleted_at, '')
    assert.ok(JSON.parse(tagDeleteEvents.body.items[0].after_json).deleted_at)
    assert.equal(JSON.parse(tagDeleteEvents.body.items[0].after_json).name, 'Biurko')
    const taskWithDeletedTag = await api(`/api/collections/tasks/records/${task.id}`, {}, token)
    assert.equal(taskWithDeletedTag.status, 200)
    assert.deepEqual(taskWithDeletedTag.body.tags, [tag.id])
    const replacementTagRes = await api(
      '/api/collections/tags/records',
      { method: 'POST', body: JSON.stringify({ workspace: workspace.id, name: 'Biurko' }) },
      token,
    )
    assert.equal(replacementTagRes.status, 200, JSON.stringify(replacementTagRes.body))
    assert.notEqual(replacementTagRes.body.id, tag.id)
    assert.equal(replacementTagRes.body.deleted_at, '')
    const restoreConflict = await api(
      `/api/collections/tags/records/${tag.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '' }) },
      token,
    )
    assert.equal(restoreConflict.status, 400, JSON.stringify(restoreConflict.body))
    const replacementDeleted = await api(
      `/api/collections/tags/records/${replacementTagRes.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '2026-12-24 11:00:00.000Z' }) },
      token,
    )
    assert.equal(replacementDeleted.status, 200, JSON.stringify(replacementDeleted.body))
    const tagRestored = await api(
      `/api/collections/tags/records/${tag.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '' }) },
      token,
    )
    assert.equal(tagRestored.status, 200, JSON.stringify(tagRestored.body))
    assert.equal(tagRestored.body.deleted_at, '')
    const tagRestoreEvents = await api(
      `/api/collections/events/records?filter=${encodeURIComponent(`entity = "tags" && entity_id = "${tag.id}" && action = "tag.restore"`)}`,
      {},
      token,
    )
    assert.equal(tagRestoreEvents.status, 200, JSON.stringify(tagRestoreEvents.body))
    assert.equal(tagRestoreEvents.body.items.length, 1)
    const taskRestoredAgain = await api(
      `/api/collections/tasks/records/${task.id}`,
      { method: 'PATCH', body: JSON.stringify({ deleted_at: '' }) },
      token,
    )
    assert.equal(taskRestoredAgain.status, 200, JSON.stringify(taskRestoredAgain.body))
    assert.deepEqual(taskRestoredAgain.body.tags, [tag.id])

    const eventRes = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Zawody w skokach',
          kind: 'event',
          starts_at: warsawLocalToIso('2027-02-14', '18:00'),
          ends_at: warsawLocalToIso('2027-02-14', '20:00'),
        }),
      },
      token,
    )
    assert.equal(eventRes.status, 200, JSON.stringify(eventRes.body))
    assert.equal(eventRes.body.kind, 'event')
    assert.equal(eventRes.body.due_at, '')
    assert.equal(eventRes.body.available_from, '')
    assert.equal(eventRes.body.in_today, false)
    assert.equal(warsawDateTimeKey(eventRes.body.starts_at), '2027-02-14 18:00')
    assert.equal(warsawDateTimeKey(eventRes.body.ends_at), '2027-02-14 20:00')

    const legacyEvent = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Stare wydarzenie', kind: 'event', due_at: '2027-02-14 09:00:00.000Z' }),
      },
      token,
    )
    assert.equal(legacyEvent.status, 200, JSON.stringify(legacyEvent.body))
    assert.equal(legacyEvent.body.due_at, '')
    assert.match(String(legacyEvent.body.starts_at), /^2027-02-14/)

    const badEventEnd = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Zły koniec wydarzenia',
          kind: 'event',
          starts_at: warsawLocalToIso('2027-02-14', '18:00'),
          ends_at: warsawLocalToIso('2027-02-14', '17:00'),
        }),
      },
      token,
    )
    assert.equal(badEventEnd.status, 400, JSON.stringify(badEventEnd.body))
    const eventEndOnly = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Koniec bez początku',
          kind: 'event',
          ends_at: warsawLocalToIso('2027-02-14', '18:00'),
        }),
      },
      token,
    )
    assert.equal(eventEndOnly.status, 400, JSON.stringify(eventEndOnly.body))

    const validWeekTask = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Zaplanowany tydzień',
          planned_week: '2026-12-28',
          available_from: warsawLocalToIso('2026-12-28', '00:00'),
          in_today: true,
          today_time: '18:30',
          starts_at: warsawLocalToIso('2027-01-02', '10:00'),
        }),
      },
      token,
    )
    assert.equal(validWeekTask.status, 200, JSON.stringify(validWeekTask.body))
    assert.equal(validWeekTask.body.planned_week, '2026-12-28')
    assert.equal(validWeekTask.body.today_time, '18:30')
    assert.equal(validWeekTask.body.starts_at, '')
    const invalidWeekDay = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Nie poniedziałek', planned_week: '2026-12-29' }),
      },
      token,
    )
    assert.equal(invalidWeekDay.status, 400, JSON.stringify(invalidWeekDay.body))
    const invalidWeekOd = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Tydzień przed Od',
          planned_week: '2026-12-28',
          available_from: warsawLocalToIso('2027-01-06', '00:00'),
        }),
      },
      token,
    )
    assert.equal(invalidWeekOd.status, 400, JSON.stringify(invalidWeekOd.body))
    const invalidTime = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Zła godzina', in_today: true, today_time: '25:00' }),
      },
      token,
    )
    assert.equal(invalidTime.status, 400, JSON.stringify(invalidTime.body))
    const clearedTodayTime = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Godzina poza Today', in_today: false, today_time: '18:00' }),
      },
      token,
    )
    assert.equal(clearedTodayTime.status, 200, JSON.stringify(clearedTodayTime.body))
    assert.equal(clearedTodayTime.body.today_time, '')
    const currentWeek = warsawWeekStart(warsawDateKey(new Date().toISOString()))
    const todayAutoWeek = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Today bez tygodnia', in_today: true }),
      },
      token,
    )
    assert.equal(todayAutoWeek.status, 200, JSON.stringify(todayAutoWeek.body))
    assert.equal(todayAutoWeek.body.planned_week, currentWeek)
    const todayKeepsWeek = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Today z tygodniem',
          in_today: true,
          planned_week: '2027-03-15',
        }),
      },
      token,
    )
    assert.equal(todayKeepsWeek.status, 200, JSON.stringify(todayKeepsWeek.body))
    assert.equal(todayKeepsWeek.body.planned_week, '2027-03-15')
    const plainForToday = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Przejście do Today' }),
      },
      token,
    )
    assert.equal(plainForToday.status, 200, JSON.stringify(plainForToday.body))
    assert.equal(plainForToday.body.planned_week, '')
    const patchToday = await api(
      `/api/collections/tasks/records/${plainForToday.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ in_today: true }) },
      token,
    )
    assert.equal(patchToday.status, 200, JSON.stringify(patchToday.body))
    assert.equal(patchToday.body.planned_week, currentWeek)
    const futureOdToday = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Today przed Od',
          in_today: true,
          available_from: warsawLocalToIso(addDaysKey(currentWeek, 14), '00:00'),
        }),
      },
      token,
    )
    assert.equal(futureOdToday.status, 200, JSON.stringify(futureOdToday.body))
    assert.equal(futureOdToday.body.planned_week, '')

    const otherWorkspace = await api(
      '/api/collections/workspaces/records',
      { method: 'POST', body: JSON.stringify({ name: 'Inny', owner: user.id }) },
      token,
    )
    assert.equal(otherWorkspace.status, 200)
    const foreignTask = await api(
      '/api/collections/tasks/records',
      { method: 'POST', body: JSON.stringify({ workspace: otherWorkspace.body.id, title: 'Obce zadanie' }) },
      token,
    )
    assert.equal(foreignTask.status, 200)
    const crossRelation = await api(
      '/api/collections/task_relations/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          from_task: task.id,
          to_task: foreignTask.body.id,
          kind: 'follows',
        }),
      },
      token,
    )
    assert.equal(crossRelation.status, 400, JSON.stringify(crossRelation.body))

    const secondTask = await api(
      '/api/collections/tasks/records',
      { method: 'POST', body: JSON.stringify({ workspace: workspace.id, title: 'Odbierz paczkę' }) },
      token,
    )
    assert.equal(secondTask.status, 200)
    const relation = await api(
      '/api/collections/task_relations/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          from_task: secondTask.body.id,
          to_task: task.id,
          kind: 'follows',
        }),
      },
      token,
    )
    assert.equal(relation.status, 200, JSON.stringify(relation.body))
    assert.equal(relation.body.from_task, secondTask.body.id)
    assert.equal(relation.body.to_task, task.id)
    assert.equal(relation.body.kind, 'follows')

    const blockedBy = await api(
      '/api/collections/task_relations/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          from_task: secondTask.body.id,
          to_task: task.id,
          kind: 'blocked_by',
        }),
      },
      token,
    )
    assert.equal(blockedBy.status, 200, JSON.stringify(blockedBy.body))
    assert.equal(blockedBy.body.from_task, task.id)
    assert.equal(blockedBy.body.to_task, secondTask.body.id)
    assert.equal(blockedBy.body.kind, 'blocks')

    const followedBy = await api(
      '/api/collections/task_relations/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          from_task: eventRes.body.id,
          to_task: task.id,
          kind: 'followed_by',
        }),
      },
      token,
    )
    assert.equal(followedBy.status, 200, JSON.stringify(followedBy.body))
    assert.equal(followedBy.body.from_task, task.id)
    assert.equal(followedBy.body.to_task, eventRes.body.id)
    assert.equal(followedBy.body.kind, 'follows')

    const comment = await api(
      '/api/collections/comments/records',
      {
        method: 'POST',
        body: JSON.stringify({ task: task.id, body: 'Faktura wysłana 23.12.' }),
      },
      token,
    )
    assert.equal(comment.status, 200, JSON.stringify(comment.body))
    assert.equal(comment.body.workspace, workspace.id)
    assert.equal(comment.body.author_kind, 'user')
    assert.equal(comment.body.author_id, user.id)
    assert.equal(comment.body.author_name, 'owner@example.com')

    const createCadence = async (title, fields) => {
      const created = await api(
        '/api/collections/tasks/records',
        { method: 'POST', body: JSON.stringify({ workspace: workspace.id, title, ...fields }) },
        token,
      )
      assert.equal(created.status, 200, JSON.stringify(created.body))
      const completed = await api(
        `/api/collections/tasks/records/${created.body.id}`,
        { method: 'PATCH', body: JSON.stringify({ status: 'done', resolution: 'completed' }) },
        token,
      )
      assert.equal(completed.status, 200, JSON.stringify(completed.body))
      const tasksList = await api(
        `/api/collections/tasks/records?perPage=200&filter=${encodeURIComponent(`workspace = "${workspace.id}" && title = "${title}"`)}`,
        {},
        token,
      )
      assert.equal(tasksList.status, 200)
      const next = tasksList.body.items.find((item) => item.id !== created.body.id)
      assert.ok(next, `missing next cadence task for ${title}`)
      const relations = await api(
        `/api/collections/task_relations/records?filter=${encodeURIComponent(`to_task = "${created.body.id}" && kind = "follows"`)}`,
        {},
        token,
      )
      assert.equal(relations.status, 200)
      assert.equal(relations.body.items.length, 1)
      assert.equal(relations.body.items[0].from_task, next.id)
      const cadenceEvents = await api(
        `/api/collections/events/records?perPage=50&filter=${encodeURIComponent(`action = "cadence.created" && entity = "tasks" && entity_id = "${created.body.id}"`)}`,
        {},
        token,
      )
      assert.equal(cadenceEvents.status, 200)
      assert.equal(cadenceEvents.body.items.length, 1)
      assert.equal(cadenceEvents.body.items[0].actor_kind, 'system')
      const cadencePayload = JSON.parse(cadenceEvents.body.items[0].after_json)
      assert.equal(cadencePayload.next_task_id, next.id)
      assert.equal(cadencePayload.title, next.title)
      assert.equal(cadencePayload.available_from, next.available_from)
      assert.equal(cadencePayload.due_at, next.due_at)
      assert.equal(cadencePayload.reminder_at, next.reminder_at)
      return next
    }

    const todayKey = warsawDateKey(new Date())
    const afterCompletion = await createCadence('Wyczyść zmywarkę', {
      recurrence_kind: 'after_completion',
      recurrence_interval: 7,
    })
    assert.equal(afterCompletion.inbox, false)
    assert.equal(afterCompletion.status, 'open')
    assert.equal(warsawDateKey(afterCompletion.available_from), addDaysKey(todayKey, 7))
    assert.equal(afterCompletion.due_at, '')

    const fullStartKey = addDaysKey(todayKey, -2)
    const fullDeadlineKey = addDaysKey(fullStartKey, 4)
    const fullReminderDateKey = addDaysKey(fullStartKey, 3)
    const fullSchedule = await createCadence('Pełny harmonogram', {
      recurrence_kind: 'after_completion',
      recurrence_interval: 7,
      available_from: warsawLocalToIso(fullStartKey, '00:00'),
      due_at: warsawLocalToIso(fullDeadlineKey, '00:00'),
      reminder_at: warsawLocalToIso(fullReminderDateKey, '09:00'),
      reminder_repeat_minutes: 30,
    })
    const nextStartKey = addDaysKey(todayKey, 7)
    assert.equal(warsawDateKey(fullSchedule.available_from), nextStartKey)
    assert.equal(warsawDateKey(fullSchedule.due_at), addDaysKey(nextStartKey, 4))
    assert.equal(warsawDateTimeKey(fullSchedule.reminder_at), `${addDaysKey(nextStartKey, 3)} 09:00`)
    assert.equal(fullSchedule.reminder_repeat_minutes, 30)

    const weekday = await createCadence('Leki poranne', {
      recurrence_kind: 'weekdays',
      recurrence_weekdays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      reminder_at: '2026-12-23 09:00:00.000Z',
      reminder_repeat_minutes: 15,
    })
    assert.equal(warsawDateTimeKey(weekday.reminder_at).slice(11), '10:00')
    assert.equal(weekday.reminder_repeat_minutes, 15)

    const offsetAtNoon = (key) => {
      const noonIso = warsawLocalToIso(key, '12:00')
      const p = warsawParts(noonIso)
      const localAsUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute))
      return Math.round((localAsUtc - new Date(noonIso).getTime()) / 3600000)
    }
    const todayOffset = offsetAtNoon(todayKey)
    let dstTargetKey = addDaysKey(todayKey, 1)
    while (offsetAtNoon(dstTargetKey) === todayOffset) dstTargetKey = addDaysKey(dstTargetKey, 1)
    const dstInterval = Math.round(
      (Date.parse(`${dstTargetKey}T00:00:00.000Z`) - Date.parse(`${todayKey}T00:00:00.000Z`)) / 86400000,
    )
    const dstReminder = await createCadence('Przypomnienie przez zmianę czasu', {
      recurrence_kind: 'after_completion',
      recurrence_interval: dstInterval,
      reminder_at: warsawLocalToIso(todayKey, '09:00'),
      reminder_repeat_minutes: 15,
    })
    assert.equal(warsawDateKey(dstReminder.available_from), dstTargetKey)
    assert.equal(warsawDateTimeKey(dstReminder.reminder_at), `${dstTargetKey} 09:00`)

    const eventCadence = await createCadence('Mecz wyjazdowy', {
      kind: 'event',
      starts_at: warsawLocalToIso(todayKey, '18:00'),
      ends_at: warsawLocalToIso(todayKey, '20:00'),
      recurrence_kind: 'after_completion',
      recurrence_interval: 7,
    })
    assert.equal(eventCadence.kind, 'event')
    assert.equal(eventCadence.due_at, '')
    assert.equal(eventCadence.available_from, '')
    assert.equal(warsawDateTimeKey(eventCadence.starts_at), `${addDaysKey(todayKey, 7)} 18:00`)
    assert.equal(warsawDateTimeKey(eventCadence.ends_at), `${addDaysKey(todayKey, 7)} 20:00`)

    const monthly = await createCadence('Zsynchronizuj MyFund', {
      recurrence_kind: 'day_of_month',
      recurrence_day: 15,
    })
    assert.ok(warsawDateKey(monthly.available_from).endsWith('-15'))

    const yearly = await createCadence('Załatw PITy', {
      recurrence_kind: 'yearly',
      recurrence_anchor: '04-30',
    })
    assert.ok(warsawDateKey(yearly.available_from).endsWith('-04-30'))

    const reminderTask = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Przypomnienie test',
          reminder_at: warsawLocalToIso(addDaysKey(todayKey, 1), '09:00'),
        }),
      },
      token,
    )
    assert.equal(reminderTask.status, 200, JSON.stringify(reminderTask.body))
    assert.equal(reminderTask.body.reminder_repeat_minutes, 30)
    const reminderSent = await api(
      `/api/collections/tasks/records/${reminderTask.body.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          reminder_last_sent_at: new Date().toISOString(),
          reminder_snoozed_until: new Date(Date.now() + 600000).toISOString(),
        }),
      },
      token,
    )
    assert.equal(reminderSent.status, 200, JSON.stringify(reminderSent.body))
    const reminderCleared = await api(
      `/api/collections/tasks/records/${reminderTask.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ reminder_at: '', reminder_repeat_minutes: 30 }) },
      token,
    )
    assert.equal(reminderCleared.status, 200, JSON.stringify(reminderCleared.body))
    assert.equal(reminderCleared.body.reminder_at, '')
    assert.equal(reminderCleared.body.reminder_repeat_minutes, 0)
    assert.equal(reminderCleared.body.reminder_last_sent_at, '')
    assert.equal(reminderCleared.body.reminder_snoozed_until, '')
    const reminderMoved = await api(
      `/api/collections/tasks/records/${reminderTask.body.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          reminder_at: warsawLocalToIso(addDaysKey(todayKey, 2), '10:30'),
          reminder_repeat_minutes: 0,
        }),
      },
      token,
    )
    assert.equal(reminderMoved.status, 200, JSON.stringify(reminderMoved.body))
    assert.equal(reminderMoved.body.reminder_repeat_minutes, 30)
    assert.equal(reminderMoved.body.reminder_last_sent_at, '')
    assert.equal(reminderMoved.body.reminder_snoozed_until, '')

    const withFollowUp = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          title: 'Kadencja z follow-upem',
          recurrence_kind: 'after_completion',
          recurrence_interval: 3,
        }),
      },
      token,
    )
    assert.equal(withFollowUp.status, 200, JSON.stringify(withFollowUp.body))
    const manualFollow = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Ręczny follow-up' }),
      },
      token,
    )
    assert.equal(manualFollow.status, 200, JSON.stringify(manualFollow.body))
    const manualRelation = await api(
      '/api/collections/task_relations/records',
      {
        method: 'POST',
        body: JSON.stringify({
          workspace: workspace.id,
          from_task: manualFollow.body.id,
          to_task: withFollowUp.body.id,
          kind: 'follows',
        }),
      },
      token,
    )
    assert.equal(manualRelation.status, 200, JSON.stringify(manualRelation.body))
    const completeWithFollowUp = await api(
      `/api/collections/tasks/records/${withFollowUp.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'done', resolution: 'completed' }) },
      token,
    )
    assert.equal(completeWithFollowUp.status, 200, JSON.stringify(completeWithFollowUp.body))
    const withFollowUpList = await api(
      `/api/collections/tasks/records?perPage=200&filter=${encodeURIComponent(`workspace = "${workspace.id}" && title = "Kadencja z follow-upem"`)}`,
      {},
      token,
    )
    assert.equal(withFollowUpList.status, 200)
    const cadenceWithFollowUp = withFollowUpList.body.items.find((item) => item.id !== withFollowUp.body.id)
    assert.ok(cadenceWithFollowUp, 'manual follow-up must not block cadence creation')
    const cadenceRelations = await api(
      `/api/collections/task_relations/records?filter=${encodeURIComponent(`to_task = "${withFollowUp.body.id}" && kind = "follows"`)}`,
      {},
      token,
    )
    assert.equal(cadenceRelations.status, 200)
    assert.equal(cadenceRelations.body.items.length, 2)
    await api(
      `/api/collections/tasks/records/${withFollowUp.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'open', resolution: '' }) },
      token,
    )
    const secondComplete = await api(
      `/api/collections/tasks/records/${withFollowUp.body.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'done', resolution: 'completed' }) },
      token,
    )
    assert.equal(secondComplete.status, 200, JSON.stringify(secondComplete.body))
    const afterRecomplete = await api(
      `/api/collections/tasks/records?perPage=200&filter=${encodeURIComponent(`workspace = "${workspace.id}" && title = "Kadencja z follow-upem"`)}`,
      {},
      token,
    )
    assert.equal(afterRecomplete.body.items.length, 2)

    const subs = await api(
      '/api/collections/push_subscriptions/records',
      {
        method: 'POST',
        body: JSON.stringify({
          user: user.id,
          workspace: workspace.id,
          endpoint: 'https://push.example/endpoint-1',
          p256dh: 'p256dh-key',
          auth: 'auth-secret',
          disabled: false,
        }),
      },
      token,
    )
    assert.equal(subs.status, 200, JSON.stringify(subs.body))
    const otherUser = await createUser('other@example.com')
    const otherAuth = await api('/api/collections/users/auth-with-password', {
      method: 'POST',
      body: JSON.stringify({ identity: 'other@example.com', password: 'user-pass-1234' }),
    })
    assert.equal(otherAuth.status, 200)
    const foreignSubs = await api('/api/collections/push_subscriptions/records', {}, otherAuth.body.token)
    assert.equal(foreignSubs.status, 200)
    assert.equal(foreignSubs.body.items.length, 0)
    assert.ok(otherUser.id)

    const botCreated = await api(
      '/api/tasks/bots',
      { method: 'POST', body: JSON.stringify({ name: 'Dwaget', permission: 'full', workspace: workspace.id }) },
      token,
    )
    assert.equal(botCreated.status, 201, JSON.stringify(botCreated.body))
    assert.match(String(botCreated.body.token), /^bt_/)
    const botToken = botCreated.body.token
    const botSession = await api('/api/tasks/bot-session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${botToken}` },
    })
    assert.equal(botSession.status, 200, JSON.stringify(botSession.body))
    assert.equal(botSession.body.record.id, user.id)
    const botWho = await api('/api/tasks/bot-whoami', {
      method: 'POST',
      headers: { Authorization: `Bearer ${botToken}` },
    })
    assert.equal(botWho.status, 200, JSON.stringify(botWho.body))
    assert.equal(botWho.body.id, botCreated.body.id)
    assert.equal(botWho.body.permission, 'full')

    const botTask = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        headers: { 'X-Bot-Token': botToken },
        body: JSON.stringify({ workspace: workspace.id, title: 'Zadanie bota' }),
      },
      token,
    )
    assert.equal(botTask.status, 200, JSON.stringify(botTask.body))
    const botEvents = await api(
      `/api/collections/events/records?perPage=50&filter=${encodeURIComponent(`entity_id = "${botTask.body.id}"`)}`,
      {},
      token,
    )
    assert.equal(botEvents.status, 200)
    assert.equal(botEvents.body.items[0].actor_kind, 'bot')
    assert.equal(botEvents.body.items[0].actor_id, botCreated.body.id)
    const botComment = await api(
      '/api/collections/comments/records',
      {
        method: 'POST',
        headers: { 'X-Bot-Token': botToken },
        body: JSON.stringify({ task: botTask.body.id, body: 'Raport bota' }),
      },
      token,
    )
    assert.equal(botComment.status, 200, JSON.stringify(botComment.body))
    assert.equal(botComment.body.author_kind, 'bot')
    assert.equal(botComment.body.author_name, 'Dwaget')

    const readBot = await api(
      '/api/tasks/bots',
      { method: 'POST', body: JSON.stringify({ name: 'Czytnik', permission: 'read', workspace: workspace.id }) },
      token,
    )
    assert.equal(readBot.status, 201, JSON.stringify(readBot.body))
    const readWrite = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        headers: { 'X-Bot-Token': readBot.body.token },
        body: JSON.stringify({ workspace: workspace.id, title: 'Nie wolno' }),
      },
      token,
    )
    assert.equal(readWrite.status, 403, JSON.stringify(readWrite.body))
  } finally {
    server.kill('SIGTERM')
    await wait(500)
    rmSync(dataDir, { recursive: true, force: true })
  }
})
