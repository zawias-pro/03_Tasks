import http from 'node:http'
import PocketBase from 'pocketbase'
import webpush from 'web-push'

const pbUrl = process.env.PB_URL
const adminEmail = process.env.PB_ADMIN_EMAIL
const adminPassword = process.env.PB_ADMIN_PASSWORD
const vapidSubject = process.env.VAPID_SUBJECT
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY
const intervalMs = Number(process.env.PUSH_INTERVAL_MS ?? '30000')
const port = Number(process.env.WORKER_PORT ?? '3001')

if (!pbUrl || !adminEmail || !adminPassword || !vapidSubject || !vapidPublicKey || !vapidPrivateKey) {
  throw new Error('PB_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD, VAPID_SUBJECT, VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are required')
}
if (!Number.isFinite(intervalMs) || intervalMs < 5000) throw new Error('PUSH_INTERVAL_MS must be at least 5000')
if (!Number.isInteger(port) || port <= 0) throw new Error('WORKER_PORT must be a positive integer')

webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

const pb = new PocketBase(pbUrl)
pb.autoCancellation(false)

let lastTickAt = null
let lastError = ''

const parseDate = (value) => {
  if (!value || typeof value !== 'string') return null
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date
}

const ensureAuth = async () => {
  if (pb.authStore.isValid) return
  await pb.collection('_superusers').authWithPassword(adminEmail, adminPassword)
}

const tick = async () => {
  await ensureAuth()
  const now = new Date()
  const tasks = await pb.collection('tasks').getFullList({ requestKey: null, sort: 'reminder_at' })
  for (const task of tasks) {
    if (task.status === 'done' || task.deleted_at || !task.reminder_at) continue
    const reminderAt = parseDate(task.reminder_at)
    if (!reminderAt || reminderAt.getTime() > now.getTime()) continue
    const snoozedUntil = parseDate(task.reminder_snoozed_until)
    if (snoozedUntil && snoozedUntil.getTime() > now.getTime()) continue
    const repeatMinutes = Number(task.reminder_repeat_minutes) > 0 ? Number(task.reminder_repeat_minutes) : 30
    const lastSent = parseDate(task.reminder_last_sent_at)
    if (lastSent && lastSent.getTime() + repeatMinutes * 60000 > now.getTime()) continue

    const subscriptions = await pb.collection('push_subscriptions').getFullList({
      filter: `workspace = "${task.workspace}" && disabled != true`,
      requestKey: null,
    })
    if (subscriptions.length === 0) continue

    let delivered = 0
    for (const subscription of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify({
            title: task.title,
            body: task.description || 'Przypomnienie o zadaniu',
            taskId: task.id,
          }),
          { TTL: 3600, headers: { Urgency: 'high' } },
        )
        delivered += 1
      } catch (error) {
        const status = typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : null
        if (status === 404 || status === 410) {
          console.warn(`push subscription expired: ${subscription.id}`)
          try {
            await pb.collection('push_subscriptions').update(subscription.id, { disabled: true })
          } catch (updateError) {
            console.error('failed to disable push subscription:', updateError)
          }
        } else {
          console.error('push send failed:', status ?? error)
        }
      }
    }
    if (delivered > 0) {
      await pb.collection('tasks').update(task.id, {
        reminder_last_sent_at: now.toISOString(),
        reminder_snoozed_until: '',
      })
    }
  }
}

const loop = async () => {
  try {
    await tick()
    lastTickAt = new Date().toISOString()
    lastError = ''
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
    console.error('push worker tick failed:', lastError)
  } finally {
    setTimeout(loop, intervalMs)
  }
}

const server = http.createServer((request, response) => {
  if (request.url === '/health') {
    const fresh = lastTickAt && Date.now() - new Date(lastTickAt).getTime() < intervalMs * 4
    response.writeHead(fresh ? 200 : 503, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ ok: Boolean(fresh), lastTickAt, lastError }))
    return
  }
  response.writeHead(404, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify({ error: 'Not found' }))
})

server.listen(port, '0.0.0.0', () => {
  console.log(`03_Tasks push worker listening on ${port}`)
  void loop()
})

const shutdown = () => {
  server.close(() => process.exit(0))
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
