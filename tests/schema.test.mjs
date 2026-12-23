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
      { method: 'POST', body: JSON.stringify({ name: 'Dwaget', permission: 'read', owner: user.id }) },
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
  } finally {
    server.kill('SIGTERM')
    await wait(500)
    rmSync(dataDir, { recursive: true, force: true })
  }
})
