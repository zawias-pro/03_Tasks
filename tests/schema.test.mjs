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

    const eventRes = await api(
      '/api/collections/tasks/records',
      {
        method: 'POST',
        body: JSON.stringify({ workspace: workspace.id, title: 'Zawody w skokach', kind: 'event', due_at: '2027-02-14 09:00:00.000Z' }),
      },
      token,
    )
    assert.equal(eventRes.status, 200, JSON.stringify(eventRes.body))
    assert.equal(eventRes.body.kind, 'event')
    assert.match(String(eventRes.body.due_at), /^2027-02-14/)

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
      return next
    }

    const afterCompletion = await createCadence('Wyczyść zmywarkę', {
      recurrence_kind: 'after_completion',
      recurrence_interval: 7,
    })
    assert.equal(afterCompletion.inbox, false)
    assert.equal(afterCompletion.status, 'open')
    assert.match(afterCompletion.available_from, /^\d{4}-\d{2}-\d{2}/)
    assert.equal(String(afterCompletion.available_from).slice(0, 10), (() => {
      const date = new Date()
      date.setUTCDate(date.getUTCDate() + 7)
      return date.toISOString().slice(0, 10)
    })())

    const weekday = await createCadence('Leki poranne', {
      recurrence_kind: 'weekdays',
      recurrence_weekdays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      reminder_at: '2026-12-23 09:00:00.000Z',
      reminder_repeat_minutes: 15,
    })
    assert.match(String(weekday.reminder_at), /09:00:00\.000Z$/)
    assert.equal(weekday.reminder_repeat_minutes, 15)

    const eventCadence = await createCadence('Mecz wyjazdowy', {
      kind: 'event',
      recurrence_kind: 'after_completion',
      recurrence_interval: 7,
    })
    assert.equal(eventCadence.kind, 'event')

    const monthly = await createCadence('Zsynchronizuj MyFund', {
      recurrence_kind: 'day_of_month',
      recurrence_day: 15,
    })
    assert.ok(String(monthly.available_from).slice(0, 10).endsWith('-15'))

    const yearly = await createCadence('Załatw PITy', {
      recurrence_kind: 'yearly',
      recurrence_anchor: '04-30',
    })
    assert.ok(String(yearly.available_from).slice(0, 10).endsWith('-04-30'))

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
